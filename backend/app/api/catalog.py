from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from sqlalchemy import select

from ..database import Db
from ..models import Disease, Treatment
from ..schemas import DiseaseOut, TreatmentOut

diseases = APIRouter(prefix="/diseases", tags=["diseases"])
treatments = APIRouter(prefix="/treatments", tags=["treatments"])
RecordId = Annotated[int, Path(gt=0, le=2147483647)]


@diseases.get("", response_model=list[DiseaseOut])
def list_diseases(db: Db):
    return list(db.scalars(select(Disease).order_by(Disease.id)))


@diseases.get("/{record_id}", response_model=DiseaseOut)
def get_disease(record_id: RecordId, db: Db):
    record = db.get(Disease, record_id)
    if record is None:
        raise HTTPException(404, "Disease not found")
    return record


@treatments.get("", response_model=list[TreatmentOut])
def list_treatments(db: Db, disease_id: Annotated[int | None, Query(gt=0, le=2147483647)] = None):
    query = select(Treatment).order_by(Treatment.id)
    if disease_id is not None:
        query = query.where(Treatment.disease_id == disease_id)
    return list(db.scalars(query))


@treatments.get("/{record_id}", response_model=TreatmentOut)
def get_treatment(record_id: RecordId, db: Db):
    record = db.get(Treatment, record_id)
    if record is None:
        raise HTTPException(404, "Treatment not found")
    return record
