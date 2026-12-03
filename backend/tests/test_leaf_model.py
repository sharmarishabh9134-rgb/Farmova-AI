import hashlib
import io
import json
from dataclasses import asdict
from pathlib import Path

import numpy as np
import pytest

from app.services.detection import LeafClassifier, ModelUnavailable, Prediction
from app.services.leaf_images import InvalidImage, decode_rgb, normalize_rgb, resize_rgb
from ml_model.data import check_disjoint
from ml_model.prepare import group_rows, published_leaves, split_groups

LABELS = ["Tomato___Early_blight", "Tomato___healthy", "Apple___healthy"]


def test_missing_model_files(tmp_path):
    classifier = LeafClassifier(str(tmp_path / "missing.keras"), str(tmp_path / "class_names.json"))
    with pytest.raises(ModelUnavailable):
        classifier.predict(b"")


def test_invalid_labels_and_guard(tmp_path):
    model = tmp_path / "test.keras"
    model.write_bytes(b"test fixture")
    labels = tmp_path / "class_names.json"
    labels.write_text(json.dumps(["Tomato___healthy"] * 2), encoding="utf-8")
    with pytest.raises(ModelUnavailable):
        LeafClassifier(str(model), str(labels))._load()
    labels.write_text(json.dumps(LABELS), encoding="utf-8")
    (tmp_path / "inference_guard.json").write_text(json.dumps({
        "version": 1, "model_sha256": hashlib.sha256(model.read_bytes()).hexdigest(), "labels": LABELS[::-1],
    }), encoding="utf-8")
    with pytest.raises(ModelUnavailable):
        LeafClassifier(str(model), str(labels))._load()


def test_prediction_structure_and_abstention():
    classifier = LeafClassifier("", "")
    classifier._labels = LABELS
    classifier._centroids = np.eye(3)
    classifier._confidence_floor = 0.8
    classifier._distance_limits = np.full(3, 0.2)
    accepted = classifier.assess(np.array([0.9, 0.06, 0.04]), np.eye(3)[0], "tomato")
    assert asdict(accepted) == {
        "success": True, "predicted_class": LABELS[0], "confidence": 0.9, "crop": "Tomato",
        "model_status": "trained", "warning": "plantvillage_screening_only",
    }
    for probabilities, embedding, crop, warning in (
        ([0.5, 0.4, 0.1], np.eye(3)[0], "Tomato", "low_confidence"),
        ([0.99, 0.01, 0], np.eye(3)[1], "Tomato", "outside_reference_distribution"),
        ([0.99, 0.01, 0], np.eye(3)[0], "Apple", "crop_mismatch"),
        ([0.99, 0.01, 0], np.eye(3)[0], "Wheat", "unsupported_crop"),
        ([0.99, 0.01, 0], np.eye(3)[0], None, "crop_required"),
    ):
        result = classifier.assess(np.asarray(probabilities), embedding, crop)
        assert isinstance(result, Prediction)
        assert not result.success and result.predicted_class is None and result.warning == warning


def test_duplicate_grouping_and_split():
    def row(sha, dhash, leaves=()):
        return {"sha256": sha, "dhash": dhash, "leaves": leaves, "source_name": None}

    rows = [row("a", 0, ["Tomato___healthy:::1"]), row("b", 7), row("c", 2**64 - 1),
            row("a", (2**64 - 1) ^ 15), row("d", 0x5555555555555555, ["Tomato___healthy:::1"]),
            row("e", 0xAAAAAAAAAAAAAAAA)]
    groups = group_rows(rows)
    assert sorted(map(len, groups.values())) == [1, 1, 4]
    assignments = split_groups(list(groups.items()), 42)
    assert set(assignments.values()) == {"train", "validation", "test"}
    assert published_leaves(Path("Tomato___healthy/id___sample copy 2.JPG"), {
        "sample": ["Tomato___healthy:::1", "Apple___healthy:::5"],
    }) == ["Tomato___healthy:::1"]
    with pytest.raises(ValueError, match="leakage"):
        check_disjoint([{"group": 1}], [{"group": 1}])


def test_image_preprocessing_and_validation():
    pytest.importorskip("cv2")
    image_module = pytest.importorskip("PIL.Image")
    image = image_module.new("RGB", (32, 48), (255, 0, 128))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    result = normalize_rgb(resize_rgb(decode_rgb(buffer.getvalue())))
    assert result.shape == (224, 224, 3) and result.dtype == np.float32
    assert result[100, 100].tolist() == pytest.approx([1, -1, 128 / 127.5 - 1])
    with pytest.raises(InvalidImage):
        decode_rgb(b"invalid")
    oversized = io.BytesIO()
    image_module.new("L", (4000, 3100)).save(oversized, format="PNG")
    with pytest.raises(InvalidImage, match="12 megapixels"):
        decode_rgb(oversized.getvalue())


def test_native_keras_artifact_contract(tmp_path):
    tf = pytest.importorskip("tensorflow")
    inputs = tf.keras.Input((224, 224, 3))
    embedding = tf.keras.layers.GlobalAveragePooling2D(name="leaf_embedding")(inputs)
    outputs = tf.keras.layers.Dense(3, activation="softmax", kernel_initializer="zeros",
                                    bias_initializer="zeros")(embedding)
    model = tf.keras.Model(inputs, outputs)
    artifact = tmp_path / "fixture.keras"
    model.save(artifact)
    labels = tmp_path / "class_names.json"
    labels.write_text(json.dumps(LABELS), encoding="utf-8")
    guard = tmp_path / "inference_guard.json"
    guard.write_text(json.dumps({
        "version": 1, "model_sha256": hashlib.sha256(artifact.read_bytes()).hexdigest(), "labels": LABELS,
        "centroids": np.eye(3).tolist(), "distance_limits": [0.2] * 3, "confidence_floor": 0.8,
    }), encoding="utf-8")
    classifier = LeafClassifier(str(artifact), str(labels))
    scores, vectors = classifier.model_outputs(np.ones((1, 224, 224, 3), dtype=np.float32))
    assert scores[0].tolist() == pytest.approx([1 / 3] * 3)
    assert vectors.shape == (1, 3)
    assert classifier.assess(scores[0], vectors[0], "Tomato").warning == "low_confidence"

    artifact.write_bytes(b"corrupt keras")
    with pytest.raises(ModelUnavailable):
        LeafClassifier(str(artifact), str(labels))._load()
