import hashlib
import json
from pathlib import Path

from app.services.leaf_images import IMAGE_SIZE, decode_rgb, normalize_rgb, resize_rgb


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def file_digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def load_rows(prepared, split, labels):
    rows = read_json(prepared / f"{split}.json")
    if not rows or {row["label"] for row in rows} != set(labels):
        raise ValueError(f"Invalid class coverage in {split}")
    return rows


def check_disjoint(*splits):
    for field in ("group", "sha256", "path"):
        seen = set()
        for rows in splits:
            values = {row[field] for row in rows}
            if seen & values:
                raise ValueError(f"Split leakage detected by {field}")
            seen.update(values)


def make_dataset(root, rows, labels, batch_size, *, shuffle=False, seed=42):
    import tensorflow as tf

    class_index = {name: index for index, name in enumerate(labels)}
    paths = [str((root / row["path"]).resolve()) for row in rows]
    if any(not Path(path).is_relative_to(root.resolve()) for path in paths):
        raise ValueError("Manifest contains an image outside the dataset root")
    items = tf.data.Dataset.from_tensor_slices((
        paths, [row["sha256"] for row in rows], [class_index[row["label"]] for row in rows]
    ))
    if shuffle:
        items = items.shuffle(len(rows), seed=seed, reshuffle_each_iteration=True)

    def load(path, checksum):
        payload = Path(path.decode()).read_bytes()
        if hashlib.sha256(payload).hexdigest() != checksum.decode():
            raise ValueError(f"Dataset content changed: {path.decode()}")
        return normalize_rgb(resize_rgb(decode_rgb(payload)))

    def decode(path, checksum, label):
        image = tf.numpy_function(load, [path, checksum], Tout=tf.float32)
        image.set_shape((IMAGE_SIZE, IMAGE_SIZE, 3))
        return image, label

    return items.map(decode, num_parallel_calls=tf.data.AUTOTUNE).batch(batch_size).prefetch(tf.data.AUTOTUNE)
