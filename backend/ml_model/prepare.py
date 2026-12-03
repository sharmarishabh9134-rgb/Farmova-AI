import argparse
import hashlib
import json
import random
from collections import Counter, defaultdict
from pathlib import Path

from app.services.leaf_images import InvalidImage, decode_rgb

SPLITS = ("train", "validation", "test")
RATIOS = (0.70, 0.15, 0.15)


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")


def group_rows(rows):
    """Join identical files, published leaf IDs, and perceptually similar images."""
    parents = list(range(len(rows)))

    def root(index):
        while index != parents[index]:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    def join(left, right):
        first, second = sorted((root(left), root(right)))
        parents[second] = first

    seen = {}
    fingerprints = {}
    bands = defaultdict(list)
    for index, row in enumerate(rows):
        keys = [("leaf", leaf) for leaf in row["leaves"]]
        keys.extend((("sha", row["sha256"]), ("name", row["source_name"])))
        for kind, key in keys:
            if key:
                join(index, seen.setdefault((kind, key), index))
        value = row["dhash"]
        if value in fingerprints:
            join(index, fingerprints[value])
            continue
        fingerprints[value] = index
        keys = [(shift, (value >> shift) & 65535) for shift in (0, 16, 32, 48)]
        candidates = {other for key in keys for other in bands[key]}
        for other in candidates:
            if (value ^ rows[other]["dhash"]).bit_count() <= 3:
                join(index, other)
        for key in keys:
            bands[key].append(index)
    groups = defaultdict(list)
    for index, row in enumerate(rows):
        groups[root(index)].append(row)
    return groups


def split_groups(groups, seed):
    rng = random.Random(seed)
    if len(groups) < len(SPLITS):
        raise ValueError("Every usable class needs at least three independent image groups")
    rng.shuffle(groups)
    groups.sort(key=lambda entry: len(entry[1]), reverse=True)
    total = sum(len(rows) for _, rows in groups)
    assigned = [0, 0, 0]
    result = {}
    for offset, (group_id, rows) in enumerate(groups):
        empty = [index for index, count in enumerate(assigned) if not count]
        choices = empty if len(groups) - offset == len(empty) else range(len(SPLITS))
        index = max(choices, key=lambda choice: RATIOS[choice] * total - assigned[choice])
        assigned[index] += len(rows)
        result[group_id] = SPLITS[index]
    return result


def source_identifier(path):
    return path.stem.rsplit("___", 1)[-1].casefold().split("copy", 1)[0].strip()


def published_leaves(path, leaf_map):
    suggestions = leaf_map.get(source_identifier(path), [])
    return [item for item in suggestions if item.partition(":::")[0] == path.parent.name]


def fingerprint(rgb):
    import cv2

    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    reduced = cv2.resize(gray, (9, 8), interpolation=cv2.INTER_AREA)
    bits = (reduced[:, 1:] > reduced[:, :-1]).ravel()
    return sum(int(bit) << i for i, bit in enumerate(bits))


def prepare(source, output, seed, images=None):
    root = images if images is not None else source / "raw" / "color"
    leaf_map = json.loads((source / "leaf-map.json").read_text(encoding="utf-8"))
    if not root.is_dir() or not isinstance(leaf_map, dict) or not leaf_map:
        raise ValueError("Expected PlantVillage color class folders and an official leaf-map.json")
    rows, rejected = [], []
    discovered = Counter()
    for path in sorted(root.glob("*/*")):
        if not path.is_file() or path.suffix.casefold() not in {".jpg", ".jpeg", ".png"}:
            continue
        label = path.parent.name
        if label.count("___") != 1 or not all(label.split("___")) or len(label) > 100:
            raise ValueError(f"Unexpected class folder: {label}")
        discovered[label] += 1
        payload = path.read_bytes()
        try:
            rgb = decode_rgb(payload)
        except InvalidImage as exc:
            rejected.append({"path": path.relative_to(root).as_posix(), "reason": str(exc)})
            continue
        rows.append({
            "path": path.relative_to(root).as_posix(), "label": label,
            "sha256": hashlib.sha256(payload).hexdigest(), "dhash": fingerprint(rgb),
            "leaves": published_leaves(path, leaf_map),
            "source_name": (label, source_identifier(path)) if source_identifier(path) else None,
        })
    if not rows or not any(row["leaves"] for row in rows):
        raise ValueError("No usable images matched the official leaf mapping")
    groups = group_rows(rows)
    by_class = defaultdict(list)
    conflicts = []
    for index, group in groups.items():
        labels = sorted({row["label"] for row in group})
        if len(labels) != 1:
            conflicts.append({"group": index, "classes": labels, "paths": [row["path"] for row in group]})
            continue
        by_class[labels[0]].append((index, group))
    labels = sorted(by_class)
    if len(labels) < 2:
        raise ValueError("Fewer than two usable classes")
    manifest = {split: [] for split in SPLITS}
    for label in labels:
        try:
            assignments = split_groups(by_class[label], seed)
        except ValueError as exc:
            raise ValueError(f"{label}: {exc}") from exc
        for group_id, group in by_class[label]:
            manifest[assignments[group_id]].extend(
                {key: row[key] for key in ("path", "label", "sha256")} | {"group": group_id}
                for row in group
            )
    counts = {split: Counter(row["label"] for row in split_rows) for split, split_rows in manifest.items()}
    train_sizes = list(counts["train"].values())
    summary = {
        "seed": seed, "target_ratios": dict(zip(SPLITS, RATIOS, strict=True)),
        "candidate_images": sum(discovered.values()), "verified_images": len(rows),
        "verified_class_counts": dict(sorted(Counter(row["label"] for row in rows).items())),
        "discovered_class_counts": dict(sorted(discovered.items())),
        "training_classes": labels, "corrupt_images": rejected, "quarantined_groups": conflicts,
        "images_with_published_leaf_id": sum(bool(row["leaves"]) for row in rows),
        "split_counts": counts, "split_sizes": {split: len(items) for split, items in manifest.items()},
        "train_max_to_min_class_ratio": max(train_sizes) / min(train_sizes),
    }
    output.mkdir(parents=True, exist_ok=False)
    write_json(output / "class_names.json", labels)
    for split, items in manifest.items():
        write_json(output / f"{split}.json", items)
    summary["manifest_sha256"] = {
        split: hashlib.sha256((output / f"{split}.json").read_bytes()).hexdigest() for split in SPLITS
    }
    write_json(output / "dataset_summary.json", summary)
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--images", type=Path, help="Override raw/color with an extracted PlantVillage color folder")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--seed", type=int, default=42)
    options = parser.parse_args()
    summary = prepare(options.source, options.output, options.seed, options.images)
    print(f"Verified {summary['verified_images']} images. Split sizes: {summary['split_sizes']}")


if __name__ == "__main__":
    main()
