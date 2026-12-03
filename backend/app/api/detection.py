import logging
from dataclasses import asdict
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Path, Query, Request, Response, UploadFile
from pydantic import BaseModel, Field

from ..database import Db
from ..models import Crop, Farm, Scan
from ..schemas import ScanOut
from ..security import CurrentUser
from ..services.detection import ModelUnavailable
from ..services.leaf_images import InvalidImage, UnsupportedImage, decode_rgb
from ..services.records import owned
from ..services.scans import get_scan, list_scans, record_scan, remove_scan
from .upload_limits import MAX_IMAGE_BYTES

router = APIRouter(prefix="/detection", tags=["detection"])
FORMATS = {"image/jpeg": "JPEG", "image/jpg": "JPEG", "image/png": "PNG"}
SCAN_ACCEPTED = "PlantVillage screening result. Seek expert verification before acting on it."
UNCERTAIN_EXPLANATIONS = {
    "crop_required": "Provide a crop name or select a crop record.",
    "unsupported_crop": "The model does not support the supplied crop.",
    "crop_mismatch": "The image did not match the supplied crop.",
    "low_confidence": "The model score was below the configured threshold.",
    "outside_reference_distribution": "The leaf features were outside the model's reference range.",
}
logger = logging.getLogger(__name__)


class DetectionOut(ScanOut):
    success: bool
    predicted_class: str
    crop: str
    warning: str
    model_status: str


class PredictionOut(BaseModel):
    success: bool
    scan_id: int | None
    predicted_disease: str | None
    confidence_percentage: Annotated[float, Field(ge=0, le=100)] | None
    crop_name: str | None
    uncertain: bool
    explanation: str
    timestamp: datetime
    farm_id: int | None = None
    image_reference: str | None = None


def scan_response(scan: Scan, *, has_image: bool | None = None) -> PredictionOut:
    if has_image is None:
        has_image = scan.has_image
    return PredictionOut(
        success=True, scan_id=scan.id, predicted_disease=scan.label,
        confidence_percentage=round(scan.confidence * 100, 2), crop_name=scan.crop_name,
        uncertain=False, explanation=SCAN_ACCEPTED, timestamp=scan.predicted_at or scan.created_at,
        farm_id=scan.farm_id, image_reference=f"scan-image:{scan.id}" if has_image else None,
    )


def predict_upload(request: Request, image: UploadFile, expected_crop: str | None):
    expected_format = FORMATS.get(image.content_type)
    if expected_format is None:
        raise HTTPException(415, "Only JPEG and PNG uploads are supported")
    payload = image.file.read(MAX_IMAGE_BYTES + 1)
    if len(payload) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Image exceeds the 5 MiB limit")
    try:
        decoded = decode_rgb(payload, expected_format=expected_format, min_dimension=16)
        prediction = request.app.state.classifier.predict_rgb(decoded, expected_crop)
    except UnsupportedImage as exc:
        raise HTTPException(415, str(exc)) from None
    except InvalidImage as exc:
        raise HTTPException(422, str(exc)) from None
    except ModelUnavailable:
        logger.warning("Leaf classifier unavailable for prediction")
        raise HTTPException(503, {"code": "model_not_ready", "message": "Leaf classifier unavailable"}) from None
    return payload, prediction


@router.post("", response_model=DetectionOut, status_code=201)
def detect(
    request: Request, db: Db, user: CurrentUser,
    image: Annotated[UploadFile, File()],
    crop_id: Annotated[int | None, Query(gt=0, le=2147483647)] = None,
    expected_crop: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
):
    farm_id = None
    if crop_id is not None:
        crop = owned(db, Crop, crop_id, user.id)
        farm_id = crop.farm_id
        if expected_crop is None:
            expected_crop = crop.name
    payload, prediction = predict_upload(request, image, expected_crop)
    if not prediction.success:
        raise HTTPException(422, {"code": "uncertain_prediction", **asdict(prediction)})
    scan = record_scan(db, user.id, farm_id, crop_id, payload, prediction)
    return {**ScanOut.model_validate(scan).model_dump(), **asdict(prediction)}


@router.post("/predict", response_model=PredictionOut, status_code=201,
             responses={200: {"model": PredictionOut, "description": "Uncertain screening result"}})
def predict(
    request: Request, response: Response, db: Db, user: CurrentUser,
    image: Annotated[UploadFile, File()],
    crop_name: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    farm_id: Annotated[int | None, Query(gt=0, le=2147483647)] = None,
) -> PredictionOut:
    if farm_id is not None:
        owned(db, Farm, farm_id, user.id)
    payload, prediction = predict_upload(request, image, crop_name)
    if prediction.success:
        return scan_response(record_scan(db, user.id, farm_id, None, payload, prediction), has_image=True)
    response.status_code = 200
    reason = UNCERTAIN_EXPLANATIONS.get(prediction.warning, "The model abstained.")
    return PredictionOut(
        success=False, scan_id=None, predicted_disease=None,
        confidence_percentage=round(prediction.confidence * 100, 2) if prediction.confidence is not None else None,
        crop_name=crop_name, uncertain=True, explanation=f"{reason} Seek expert verification.",
        timestamp=datetime.now(timezone.utc), farm_id=farm_id,
    )


@router.post("/public-predict", response_model=PredictionOut,
             responses={200: {"model": PredictionOut, "description": "Public, non-persisted screening result"}})
def public_predict(
    request: Request, response: Response,
    image: Annotated[UploadFile, File()],
    crop_name: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
) -> PredictionOut:
    client = request.client.host if request.client else "unknown"
    request.app.state.public_scan_limiter.check("public_scan", client, 5, "Too many scans. Try again in a minute.")
    _, prediction = predict_upload(request, image, crop_name)
    timestamp = datetime.now(timezone.utc)
    if prediction.success:
        return PredictionOut(
            success=True, scan_id=None, predicted_disease=prediction.label,
            confidence_percentage=round(prediction.confidence * 100, 2), crop_name=crop_name,
            uncertain=False, explanation=SCAN_ACCEPTED, timestamp=timestamp,
        )
    response.status_code = 200
    reason = UNCERTAIN_EXPLANATIONS.get(prediction.warning, "The model abstained.")
    return PredictionOut(
        success=False, scan_id=None, predicted_disease=None,
        confidence_percentage=round(prediction.confidence * 100, 2) if prediction.confidence is not None else None,
        crop_name=crop_name, uncertain=True, explanation=f"{reason} Seek expert verification.",
        timestamp=timestamp,
    )


@router.get("/history", response_model=list[PredictionOut])
def history(db: Db, user: CurrentUser, limit: Annotated[int, Query(ge=1, le=100)] = 50):
    return [scan_response(scan) for scan in list_scans(db, user.id, limit)]


@router.get("/history/{scan_id}", response_model=PredictionOut)
def history_item(scan_id: Annotated[int, Path(gt=0, le=2147483647)], db: Db, user: CurrentUser):
    return scan_response(get_scan(db, user.id, scan_id))


@router.delete("/history/{scan_id}", status_code=204)
def delete_history_item(scan_id: Annotated[int, Path(gt=0, le=2147483647)], db: Db, user: CurrentUser):
    remove_scan(db, user.id, scan_id)
    return Response(status_code=204)
