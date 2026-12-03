import argparse
from pathlib import Path

from .data import check_disjoint, file_digest, load_rows, make_dataset, read_json
from .prepare import write_json


def evaluate(options):
    model_path = options.run / "farmova_mobilenetv2.keras"
    config = read_json(options.run / "model_config.json")
    summary_path = options.prepared / "dataset_summary.json"
    if file_digest(summary_path) != config["dataset_summary_sha256"]:
        raise ValueError("Prepared dataset summary differs from the training run")
    summary = read_json(summary_path)
    for split, checksum in summary["manifest_sha256"].items():
        if file_digest(options.prepared / f"{split}.json") != checksum:
            raise ValueError(f"Manifest changed: {split}")
    labels = read_json(options.run / "class_names.json")
    guard = read_json(options.run / "inference_guard.json")
    if labels != summary["training_classes"] or labels != guard["labels"] or file_digest(model_path) != guard["model_sha256"]:
        raise ValueError("Model or ordered labels differ from the exported run")
    rows = {split: load_rows(options.prepared, split, labels) for split in ("train", "validation", "test")}
    check_disjoint(*rows.values())

    import numpy as np
    import tensorflow as tf
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
    from app.services.detection import LeafClassifier

    if options.cpu:
        tf.config.set_visible_devices([], "GPU")
    classifier = LeafClassifier(str(model_path), str(options.run / "class_names.json"))
    classifier._load()
    root = options.images if options.images is not None else options.source / "raw" / "color"
    test = make_dataset(root, rows["test"], labels, options.batch_size)
    actual, predicted, approved = [], [], []
    for images, targets in test:
        probabilities, embeddings = classifier.model_outputs(images)
        actual.extend(targets.numpy().tolist())
        predicted.extend(probabilities.argmax(axis=1).tolist())
        approved.extend(
            classifier.assess(probability, embedding, labels[index].split("___", 1)[0]).success
            for probability, embedding, index in zip(probabilities, embeddings, targets.numpy(), strict=True)
        )
    metrics = classification_report(actual, predicted, labels=list(range(len(labels))),
                                    target_names=labels, output_dict=True, zero_division=0)
    matrix = confusion_matrix(actual, predicted, labels=list(range(len(labels))))
    correct = np.asarray(actual) == np.asarray(predicted)
    mask = np.asarray(approved, dtype=bool)
    report = {
        "dataset": "PlantVillage held-out RGB images",
        "test_images": len(actual), "test_accuracy": accuracy_score(actual, predicted),
        "macro": metrics["macro avg"], "weighted": metrics["weighted avg"],
        "classification_report": metrics,
        "screened_with_known_crop": {
            "coverage": float(mask.mean()), "accepted": int(mask.sum()),
            "accuracy_on_accepted": float(correct[mask].mean()) if mask.any() else None,
        },
    }
    write_json(options.run / "evaluation_report.json", report)
    write_json(options.run / "confusion_matrix.json", {"labels": labels, "rows_actual_columns_predicted": matrix.tolist()})
    print(f"Test accuracy: {report['test_accuracy']:.4f} across {len(actual)} held-out images")


def main():
    parser = argparse.ArgumentParser(description="Evaluate a frozen Farmova run on its held-out test set")
    for option in ("source", "prepared", "run"):
        parser.add_argument(f"--{option}", type=Path, required=True)
    parser.add_argument("--images", type=Path, help="Use the same PlantVillage color folder as preparation")
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--cpu", action="store_true")
    options = parser.parse_args()
    if options.batch_size < 1:
        parser.error("--batch-size must be positive")
    evaluate(options)


if __name__ == "__main__":
    main()
