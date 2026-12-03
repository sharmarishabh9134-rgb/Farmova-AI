import hashlib
import json
import logging
from dataclasses import dataclass
from pathlib import Path
from threading import Lock
from typing import Literal

import numpy as np

from .leaf_images import IMAGE_SIZE, decode_rgb, normalize_rgb, resize_rgb


class ModelUnavailable(RuntimeError):
    pass


@dataclass(frozen=True)
class Prediction:
    success: bool
    predicted_class: str | None
    confidence: float | None
    crop: str | None = None
    warning: str | None = None
    model_status: Literal["trained"] = "trained"


class LeafClassifier:
    def __init__(self, model_path: str, labels_path: str, confidence_floor: float | None = None):
        self.model_path = Path(model_path) if model_path else None
        self.labels_path = Path(labels_path) if labels_path else None
        self._model = None
        self._labels: list[str] = []
        self._lock = Lock()
        self.confidence_floor = confidence_floor

    def _load(self):
        if self._model is not None:
            return
        if not self.model_path or not self.labels_path or not self.model_path.is_file() or not self.labels_path.is_file():
            raise ModelUnavailable
        try:
            labels = json.loads(self.labels_path.read_text(encoding="utf-8"))
            if (
                not isinstance(labels, list) or len(labels) < 2
                or any(not isinstance(label, str) or len(label) > 100 or label.count("___") != 1
                       or not all(part.strip() for part in label.split("___")) for label in labels)
                or len(set(labels)) != len(labels)
            ):
                raise ValueError("Invalid ordered class mapping")
            guard = json.loads(self.labels_path.with_name("inference_guard.json").read_text(encoding="utf-8"))
            with self.model_path.open("rb") as stream:
                checksum = hashlib.file_digest(stream, "sha256").hexdigest()
            if guard["version"] != 1 or guard["labels"] != labels or guard["model_sha256"] != checksum:
                raise ValueError("Inference metadata does not match the model and labels")
            centroids = np.asarray(guard["centroids"], dtype=np.float64)
            limits = np.asarray(guard["distance_limits"], dtype=np.float64)
            floor = float(guard["confidence_floor"])
            if (
                centroids.ndim != 2 or centroids.shape[0] != len(labels) or not np.isfinite(centroids).all()
                or not np.allclose(np.linalg.norm(centroids, axis=1), 1, atol=0.001)
                or limits.shape != (len(labels),) or not np.isfinite(limits).all()
                or (limits < 0).any() or (limits > 2).any() or not 0 < floor < 1
            ):
                raise ValueError("Invalid inference guard")

            import tensorflow as tf

            model = tf.keras.models.load_model(self.model_path, compile=False, safe_mode=True)
            if (
                tuple(model.input_shape[1:]) != (IMAGE_SIZE, IMAGE_SIZE, 3)
                or tuple(model.output_shape[1:]) != (len(labels),)
            ):
                raise ValueError("Model dimensions do not match the classifier contract")
            embedding = model.get_layer("leaf_embedding").output
            if tuple(embedding.shape[1:]) != (centroids.shape[1],):
                raise ValueError("Model embedding does not match the inference guard")
            probe = tf.keras.Model(model.inputs, [model.output, embedding])
        except Exception as exc:
            logging.getLogger(__name__).error("Leaf classifier load failed (%s)", type(exc).__name__)
            raise ModelUnavailable from exc
        self._labels = labels
        self._centroids, self._distance_limits = centroids, limits
        self._confidence_floor = max(floor, self.confidence_floor or floor)
        self._model = probe

    def model_outputs(self, batch):
        with self._lock:
            self._load()
            try:
                probabilities, embeddings = (np.asarray(value) for value in self._model(batch, training=False))
            except Exception as exc:
                logging.getLogger(__name__).error("Leaf inference failed (%s)", type(exc).__name__)
                raise ModelUnavailable from exc
        if (
            probabilities.shape != (len(batch), len(self._labels))
            or embeddings.shape != (len(batch), self._centroids.shape[1])
            or not np.isfinite(probabilities).all() or not np.isfinite(embeddings).all()
            or (probabilities < 0).any() or (probabilities > 1).any()
            or not np.allclose(probabilities.sum(axis=1), 1.0, atol=0.001)
        ):
            raise ModelUnavailable
        return probabilities, embeddings

    def assess(self, probabilities, embedding, expected_crop: str | None) -> Prediction:
        crops = [label.split("___", 1)[0] for label in self._labels]
        expected = expected_crop.strip().casefold() if expected_crop else ""
        if not expected:
            return Prediction(False, None, None, warning="crop_required")
        if expected not in {crop.casefold() for crop in crops}:
            return Prediction(False, None, None, warning="unsupported_crop")
        index = int(probabilities.argmax())
        confidence = float(probabilities[index])
        crop = crops[index]
        if crop.casefold() != expected:
            return Prediction(False, None, confidence, warning="crop_mismatch")
        if confidence < self._confidence_floor:
            return Prediction(False, None, confidence, warning="low_confidence")
        norm = np.linalg.norm(embedding)
        distance = np.clip(1 - (embedding @ self._centroids[index]) / norm, 0, 2) if norm > 0 else np.inf
        if distance > self._distance_limits[index]:
            return Prediction(False, None, confidence, warning="outside_reference_distribution")
        return Prediction(True, self._labels[index], confidence, crop, "plantvillage_screening_only")

    def predict(self, payload: bytes, expected_crop: str | None = None) -> Prediction:
        with self._lock:
            self._load()
        return self.predict_rgb(decode_rgb(payload), expected_crop)

    def predict_rgb(self, rgb, expected_crop: str | None = None) -> Prediction:
        image = normalize_rgb(resize_rgb(rgb))
        probabilities, embeddings = self.model_outputs(image[None, ...])
        return self.assess(probabilities[0], embeddings[0], expected_crop)
