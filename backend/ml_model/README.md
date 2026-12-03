# PlantVillage MobileNetV2 pipeline

Run all commands from the existing `backend` directory. Keep dataset and model artifacts local. Use Python 3.11 or 3.12.

## Download and prepare

Use the official [PlantVillage repository](https://github.com/spMohanty/PlantVillage-Dataset). Cloning checks out the dataset files directly. If using GitHub's Download ZIP option, extract the archive into `ml_data/PlantVillage-Dataset` so that `raw/color` and `leaf-map.json` sit at the expected paths. Use only the color variant because the grayscale and segmented copies depict the same leaves.

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ml_model/requirements.txt
git clone https://github.com/spMohanty/PlantVillage-Dataset.git ml_data/PlantVillage-Dataset
git -C ml_data/PlantVillage-Dataset rev-parse HEAD
.\.venv\Scripts\python.exe -m ml_model.prepare --source ml_data/PlantVillage-Dataset --output ml_data/prepared --seed 42
```

Preparation verifies decodes, hashes the source files, and reports discovered and usable class counts, rejected images, class imbalance, and split sizes. It assigns whole groups to splits using published leaf IDs, same-class source identifiers, SHA-256 equality, and a 64-bit perceptual difference hash with Hamming distance at most three. Groups with mixed class labels are quarantined and listed in the report. The per-class target is 70/15/15, with actual ratios constrained by group sizes. Missing IDs and transformations that evade the perceptual hash can still leave related images undetected. Inspect the summary before training.

Preparation creates `class_names.json`, `dataset_summary.json`, and three split manifests. The split manifests point to immutable source images and are pinned by checksums. Training reads training and validation rows. Evaluation opens the test manifest and checks that group IDs, file hashes and paths do not cross split boundaries.

## Train and evaluate

### Use the Kaggle PlantVillage copy

The [Abdallah Wagih notebook](https://www.kaggle.com/code/abdallahwagih/plant-village-disease-classification-acc-99-6/input) uses the PlantVillage color images. The notebook pull command downloads the notebook. Download the [PlantVillage dataset](https://www.kaggle.com/datasets/abdallahalidev/plantvillage-dataset) separately. The Farmova pipeline uses the official repository's `leaf-map.json` to group related leaf images and creates its own train, validation and test splits.

```powershell
.\.venv\Scripts\python.exe -m pip install kaggle
.\.venv\Scripts\kaggle.exe datasets download -d abdallahalidev/plantvillage-dataset -p ml_data/kaggle --unzip
New-Item -ItemType Directory -Force ml_data/plantvillage-metadata | Out-Null
Invoke-WebRequest 'https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/master/leaf-map.json' -OutFile ml_data/plantvillage-metadata/leaf-map.json
$images = Get-ChildItem ml_data/kaggle -Directory -Recurse |
    Where-Object { $_.Name -eq 'color' -and (Test-Path (Join-Path $_.FullName 'Apple___healthy')) } |
    Select-Object -First 1 -ExpandProperty FullName
if (-not $images) { throw 'PlantVillage color class folders were not found' }
.\.venv\Scripts\python.exe -m ml_model.prepare --source ml_data/plantvillage-metadata --images "$images" --output ml_data/kaggle-prepared
.\.venv\Scripts\python.exe -m ml_model.train --source ml_data/plantvillage-metadata --images "$images" --prepared ml_data/kaggle-prepared --output ml_runs/kaggle-01 --class-weights
.\.venv\Scripts\python.exe -m ml_model.evaluate --source ml_data/plantvillage-metadata --images "$images" --prepared ml_data/kaggle-prepared --run ml_runs/kaggle-01
```

Configure the Kaggle CLI on your machine if it requests authentication. Use only `color`. Published notebook accuracy is specific to its run, and Farmova reports its own held-out metrics.

### Use the upstream repository

```powershell
.\.venv\Scripts\python.exe -m ml_model.train --source ml_data/PlantVillage-Dataset --prepared ml_data/prepared --output ml_runs/run-01 --class-weights
.\.venv\Scripts\python.exe -m ml_model.evaluate --source ml_data/PlantVillage-Dataset --prepared ml_data/prepared --run ml_runs/run-01
.\.venv\Scripts\python.exe -m pytest -ra tests/test_leaf_model.py
```

The first training run needs network access or cached ImageNet MobileNetV2 weights. TensorFlow uses a GPU where available. Use `--cpu` and lower `--batch-size` if needed. For example, use `--cpu --batch-size 8` on a memory-constrained CPU machine.

Defaults are 224 × 224 RGB input, batch size 32, seed 42, up to 15 frozen-backbone epochs at 0.001, and up to 10 fine-tuning epochs at 0.00001 with the upper 30 backbone layers eligible for updates. Batch-normalization layers remain frozen. Training uses Adam, sparse categorical cross-entropy, dropout, and training-only brightness, rotation, horizontal flip, and zoom. Validation loss governs checkpointing, learning-rate reduction, early stopping, and selection between the two stages. Inverse-frequency class weights are optional and use training counts.

| Output in `ml_runs/run-01` | Content |
| --- | --- |
| `farmova_mobilenetv2.keras` | Best validation-loss model |
| `class_names.json` | Exact ordered softmax class mapping |
| `inference_guard.json` | Model fingerprint, crop classes, and abstention thresholds |
| `model_config.json`, `dataset_summary.json` | Training configuration and dataset audit |
| `training_history.json`, `learning_curves.png` | Training and validation accuracy and loss |
| `evaluation_report.json` | Held-out accuracy, macro and weighted precision, recall and F1, plus per-class score and support |
| `confusion_matrix.json` | Counts indexed by the class mapping, with actual classes as rows |

The evaluator reports forced-choice classifier metrics separately from screening coverage and accuracy on accepted examples with known crop context. Keep the held-out scores for final reporting. Use separate validation data when changing thresholds.

## FastAPI integration

Point the backend settings at the locally generated files.

```dotenv
MODEL_PATH=ml_runs/run-01/farmova_mobilenetv2.keras
MODEL_LABELS_PATH=ml_runs/run-01/class_names.json
```

Keep `inference_guard.json` beside the labels. The authenticated `POST /api/v1/detection/predict` accepts the multipart `image` field and optional `crop_name` and `farm_id` query parameters. Use a class label prefix such as `Tomato` as the crop value. The supported set comes from the exported class mapping. Accepted classifications create scan records. Uncertain responses return HTTP 200 with `uncertain: true` and a null predicted class. Missing or invalid artifacts return HTTP 503 with code `model_not_ready`. One model is loaded lazily per process and reused.

## Field-image limitations

PlantVillage depicts leaves in controlled conditions. The service uses declared crop context, top-class agreement, confidence, and cosine distance to training class centroids. The distance thresholds come from in-domain validation data. These checks can still accept unfamiliar or poor-quality images. Softmax scores are model scores and do not establish diagnostic certainty. An accepted result is a screening suggestion. Evaluate on separately collected field images, unsupported crops, non-leaf images, and images with ambiguous or mixed symptoms before field deployment. Use those external validation sets to measure false accepts and tune the abstention policy.
