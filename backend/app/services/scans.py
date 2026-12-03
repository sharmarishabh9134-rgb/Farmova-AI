from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import commit
from ..models import Disease, Scan
from .detection import Prediction


def record_scan(
    db: Session, user_id: int, farm_id: int | None, crop_id: int | None,
    payload: bytes, prediction: Prediction,
) -> Scan:
    disease_id = db.scalar(select(Disease.id).where(Disease.code == prediction.predicted_class))
    scan = Scan(
        user_id=user_id, crop_id=crop_id, farm_id=farm_id, disease_id=disease_id,
        label=prediction.predicted_class, crop_name=prediction.crop, confidence=prediction.confidence,
        image_payload=payload, predicted_at=datetime.now(timezone.utc),
    )
    db.add(scan)
    commit(db)
    return scan


def list_scans(db: Session, user_id: int, limit: int) -> list[Scan]:
    return list(db.scalars(select(Scan).where(Scan.user_id == user_id).order_by(Scan.id.desc()).limit(limit)))


def get_scan(db: Session, user_id: int, scan_id: int) -> Scan:
    scan = db.scalar(select(Scan).where(Scan.id == scan_id, Scan.user_id == user_id))
    if scan is None:
        raise HTTPException(404, "Scan not found")
    return scan


def remove_scan(db: Session, user_id: int, scan_id: int) -> None:
    db.delete(get_scan(db, user_id, scan_id))
    commit(db)
