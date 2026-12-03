import argparse
import shutil
from collections import Counter
from pathlib import Path

from app.services.leaf_images import IMAGE_SIZE
from .data import check_disjoint, file_digest, load_rows, make_dataset, read_json
from .prepare import write_json


def build_model(tf, class_count, seed):
    keras = tf.keras
    inputs = keras.Input((IMAGE_SIZE, IMAGE_SIZE, 3))
    augmentation = keras.Sequential([
        keras.layers.RandomRotation(0.08, seed=seed),
        keras.layers.RandomFlip("horizontal", seed=seed + 1),
        keras.layers.RandomZoom(0.12, seed=seed + 2),
        keras.layers.RandomBrightness(0.12, value_range=(-1.0, 1.0), seed=seed + 3),
    ], name="train_augmentation")
    backbone = keras.applications.MobileNetV2(
        input_shape=(IMAGE_SIZE, IMAGE_SIZE, 3), include_top=False, weights="imagenet"
    )
    backbone.trainable = False
    features = backbone(augmentation(inputs), training=False)
    embedding = keras.layers.GlobalAveragePooling2D(name="leaf_embedding")(features)
    logits = keras.layers.Dropout(0.25, seed=seed + 4)(embedding)
    outputs = keras.layers.Dense(class_count, activation="softmax")(logits)
    return keras.Model(inputs, outputs), backbone.name


def fit_stage(tf, model, train, validation, options, checkpoint, lr, epochs, weights):
    model.compile(
        optimizer=tf.keras.optimizers.Adam(lr),
        loss=tf.keras.losses.SparseCategoricalCrossentropy(),
        metrics=["accuracy"],
    )
    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(checkpoint, monitor="val_loss", save_best_only=True),
        tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=options.patience),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.3,
                                            patience=max(1, options.patience // 2), min_lr=lr / 100),
    ]
    return model.fit(train, validation_data=validation, epochs=epochs, callbacks=callbacks,
                     class_weight=weights).history


def unit_rows(vectors):
    import numpy as np

    return vectors / np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-12)


def calibrate(tf, model, train, validation, labels, confidence, quantile):
    import numpy as np

    probe = tf.keras.Model(model.inputs, [model.output, model.get_layer("leaf_embedding").output])
    sums = np.zeros((len(labels), probe.output_shape[1][-1]), dtype=np.float64)
    for images, targets in train:
        _, embedding = probe(images, training=False)
        np.add.at(sums, targets.numpy(), unit_rows(embedding.numpy()))
    centroids = unit_rows(sums)
    if not np.isfinite(centroids).all() or not np.allclose(np.linalg.norm(centroids, axis=1), 1):
        raise ValueError("Model does not produce valid class centroids")
    distances = [[] for _ in labels]
    for images, targets in validation:
        _, embedding = probe(images, training=False)
        indexes = targets.numpy()
        batch = unit_rows(embedding.numpy())
        for index, distance in zip(indexes, np.clip(1 - (batch * centroids[indexes]).sum(axis=1), 0, 2),
                                   strict=True):
            distances[index].append(float(distance))
    return {
        "version": 1, "confidence_floor": confidence, "labels": labels,
        "centroids": centroids.tolist(), "distance_limits": [float(np.quantile(d, quantile)) for d in distances],
        "distance_quantile": quantile, "calibration_source": "plantvillage_validation_only",
    }


def save_graph(history, output):
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    figure, axes = plt.subplots(1, 2, figsize=(10, 4))
    stages = list(history.values())
    for metric, axis in zip(("accuracy", "loss"), axes, strict=True):
        for key, label in ((metric, "Training"), (f"val_{metric}", "Validation")):
            values = [value for stage in stages for value in stage[key]]
            axis.plot(range(1, len(values) + 1), values, label=label)
        if len(stages) > 1:
            axis.axvline(len(stages[0][metric]) + 0.5, linestyle=":", color="gray")
        axis.set(xlabel="Epoch", title=metric.title())
        axis.legend()
    figure.tight_layout()
    figure.savefig(output, dpi=150)
    plt.close(figure)


def train(options):
    root = options.images if options.images is not None else options.source / "raw" / "color"
    labels = read_json(options.prepared / "class_names.json")
    summary = read_json(options.prepared / "dataset_summary.json")
    if labels != summary["training_classes"]:
        raise ValueError("Class mapping differs from the prepared dataset")
    for split in ("train", "validation"):
        if file_digest(options.prepared / f"{split}.json") != summary["manifest_sha256"][split]:
            raise ValueError(f"Manifest changed: {split}")
    train_rows = load_rows(options.prepared, "train", labels)
    val_rows = load_rows(options.prepared, "validation", labels)
    check_disjoint(train_rows, val_rows)
    import tensorflow as tf

    if options.cpu:
        tf.config.set_visible_devices([], "GPU")
    tf.keras.utils.set_random_seed(options.seed)
    tf.config.experimental.enable_op_determinism()
    options.output.mkdir(parents=True, exist_ok=False)
    train_data = make_dataset(root, train_rows, labels, options.batch_size, shuffle=True, seed=options.seed)
    validation = make_dataset(root, val_rows, labels, options.batch_size)
    counts = Counter(row["label"] for row in train_rows)
    weights = {i: len(train_rows) / (len(labels) * counts[label])
               for i, label in enumerate(labels)} if options.class_weights else None
    model, backbone_name = build_model(tf, len(labels), options.seed)
    head = options.output / "head.keras"
    fine = options.output / "finetuned.keras"
    history = {"head": fit_stage(tf, model, train_data, validation, options, head,
                                 options.learning_rate, options.head_epochs, weights)}
    chosen = head
    if options.fine_epochs:
        model = tf.keras.models.load_model(head, compile=False, safe_mode=True)
        backbone = model.get_layer(backbone_name)
        backbone.trainable = True
        for index, layer in enumerate(backbone.layers):
            layer.trainable = index >= len(backbone.layers) - options.unfreeze_layers and not isinstance(
                layer, tf.keras.layers.BatchNormalization
            )
        history["fine_tuning"] = fit_stage(tf, model, train_data, validation, options, fine,
                                            options.fine_learning_rate, options.fine_epochs, weights)
        if min(history["fine_tuning"]["val_loss"]) < min(history["head"]["val_loss"]):
            chosen = fine
    final = options.output / "farmova_mobilenetv2.keras"
    shutil.copyfile(chosen, final)
    model = tf.keras.models.load_model(final, compile=False, safe_mode=True)
    guard = calibrate(tf, model, make_dataset(root, train_rows, labels, options.batch_size),
                      validation, labels, options.confidence, options.distance_quantile)
    guard["model_sha256"] = file_digest(final)
    write_json(options.output / "inference_guard.json", guard)
    write_json(options.output / "class_names.json", labels)
    write_json(options.output / "training_history.json", history)
    write_json(options.output / "model_config.json", {
        **{key: str(value) if isinstance(value, Path) else value for key, value in vars(options).items()},
        "input_size": IMAGE_SIZE, "classes": len(labels), "weights": "imagenet",
        "selected_checkpoint": chosen.name, "tensorflow_version": tf.__version__,
        "train_manifest_sha256": file_digest(options.prepared / "train.json"),
        "validation_manifest_sha256": file_digest(options.prepared / "validation.json"),
        "dataset_summary_sha256": file_digest(options.prepared / "dataset_summary.json"),
    })
    shutil.copyfile(options.prepared / "dataset_summary.json", options.output / "dataset_summary.json")
    save_graph(history, options.output / "learning_curves.png")


def main():
    parser = argparse.ArgumentParser(description="Train the Farmova MobileNetV2 classifier")
    for option in ("source", "prepared", "output"):
        parser.add_argument(f"--{option}", type=Path, required=True)
    parser.add_argument("--images", type=Path, help="Use the same PlantVillage color folder as preparation")
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--head-epochs", type=int, default=15)
    parser.add_argument("--fine-epochs", type=int, default=10)
    parser.add_argument("--learning-rate", type=float, default=0.001)
    parser.add_argument("--fine-learning-rate", type=float, default=0.00001)
    parser.add_argument("--unfreeze-layers", type=int, default=30)
    parser.add_argument("--patience", type=int, default=5)
    parser.add_argument("--confidence", type=float, default=0.8)
    parser.add_argument("--distance-quantile", type=float, default=0.95)
    parser.add_argument("--class-weights", action="store_true")
    parser.add_argument("--cpu", action="store_true")
    options = parser.parse_args()
    if (
        min(options.batch_size, options.head_epochs, options.unfreeze_layers, options.patience) < 1
        or options.fine_epochs < 0 or not 0 < options.fine_learning_rate < options.learning_rate < 1
        or not 0 < options.confidence < 1 or not 0 < options.distance_quantile < 1
        or not 0 <= options.seed <= 2**32 - 5
    ):
        parser.error("Invalid training parameters")
    train(options)


if __name__ == "__main__":
    main()
