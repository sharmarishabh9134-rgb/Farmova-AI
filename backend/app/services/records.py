from typing import Any, TypeVar

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import commit
from ..models import Crop, Farm, FarmZone, RiskAlert

Owned = TypeVar("Owned", Farm, Crop, FarmZone, RiskAlert)


def owned_query(model: type[Owned], user_id: int):
    query = select(model)
    if model is RiskAlert:
        query = query.join(FarmZone, FarmZone.id == RiskAlert.zone_id)
        return query.join(Farm, Farm.id == FarmZone.farm_id).where(Farm.user_id == user_id)
    if model is Farm:
        return query.where(Farm.user_id == user_id)
    return query.join(Farm, Farm.id == model.farm_id).where(Farm.user_id == user_id)


def owned(db: Session, model: type[Owned], record_id: int, user_id: int) -> Owned:
    if not 0 < record_id <= 2147483647:
        raise HTTPException(404, "Record not found")
    record = db.scalar(owned_query(model, user_id).where(model.id == record_id))
    if record is None:
        raise HTTPException(404, "Record not found")
    return record


def owned_list(db: Session, model: type[Owned], user_id: int) -> list[Owned]:
    return list(db.scalars(owned_query(model, user_id).order_by(model.id)))


def create(db: Session, model: type[Owned], user_id: int, values: dict[str, Any]) -> Owned:
    if "farm_id" in values:
        owned(db, Farm, values["farm_id"], user_id)
    if model is Farm:
        values["user_id"] = user_id
    record = model(**values)
    db.add(record)
    commit(db)
    return record


def replace(db: Session, model: type[Owned], record_id: int, user_id: int, values: dict[str, Any]) -> Owned:
    record = owned(db, model, record_id, user_id)
    if "farm_id" in values:
        owned(db, Farm, values["farm_id"], user_id)
    if isinstance(record, Crop):
        planting = values.get("planting_date", record.planting_date)
        harvest = values.get("expected_harvest_date", record.expected_harvest_date)
        if planting and harvest and harvest < planting:
            raise HTTPException(422, "Expected harvest date must be on or after planting date")
    for field, value in values.items():
        setattr(record, field, value)
    commit(db)
    return record


def delete(db: Session, model: type[Owned], record_id: int, user_id: int) -> None:
    db.delete(owned(db, model, record_id, user_id))
    commit(db)
