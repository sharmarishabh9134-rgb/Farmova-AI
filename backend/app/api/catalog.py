from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from sqlalchemy import select

from ..database import Db
from ..models import Disease, Treatment
from ..schemas import DiseaseOut, TreatmentOut
from ..services.treatment_advisor import catalog as treatment_catalog, get_advisor, get_comparison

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


@treatments.get("/sources")
def list_treatment_sources():
    return treatment_catalog()["sources"]


@treatments.get("/by-code/{code}")
def treatment_advice_by_code(code: str):
    record = get_advisor(code)
    if record is None:
        raise HTTPException(404, "No source-verified treatment guidance is available for this disease")
    return record


@treatments.get("/{disease_id}/compare")
def compare_treatment_options(disease_id: RecordId, db: Db):
    disease = db.get(Disease, disease_id)
    if disease is None:
        raise HTTPException(404, "Disease not found")
    record = get_comparison(disease.code)
    if record is None:
        raise HTTPException(404, "No source-verified treatment guidance is available for this disease")
    return record


@treatments.get("/{disease_id}")
def treatment_advice_by_id(disease_id: RecordId, db: Db):
    """Return source-backed options for a catalog disease ID."""
    disease = db.get(Disease, disease_id)
    if disease is None:
        raise HTTPException(404, "Disease not found")
    record = get_advisor(disease.code)
    if record is None:
        raise HTTPException(404, "No source-verified treatment guidance is available for this disease")
    return record


@treatments.get("/entry/{record_id}", response_model=TreatmentOut)
def get_treatment_entry(record_id: RecordId, db: Db):
    record = db.get(Treatment, record_id)
    if record is None:
        raise HTTPException(404, "Treatment not found")
    return record
