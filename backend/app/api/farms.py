from fastapi import APIRouter, Response

from ..database import Db
from ..models import Farm
from ..schemas import FarmInput, FarmOut
from ..security import CurrentUser
from ..services.records import create, delete, owned, owned_list, replace

router = APIRouter(prefix="/farms", tags=["farms"])


@router.get("", response_model=list[FarmOut])
def list_records(db: Db, user: CurrentUser):
    return owned_list(db, Farm, user.id)


@router.post("", response_model=FarmOut, status_code=201)
def create_record(body: FarmInput, db: Db, user: CurrentUser):
    return create(db, Farm, user.id, body.model_dump())


@router.get("/{record_id}", response_model=FarmOut)
def get_record(record_id: int, db: Db, user: CurrentUser):
    return owned(db, Farm, record_id, user.id)


@router.put("/{record_id}", response_model=FarmOut)
def replace_record(record_id: int, body: FarmInput, db: Db, user: CurrentUser):
    return replace(db, Farm, record_id, user.id, body.model_dump(exclude_unset=True))


@router.delete("/{record_id}", status_code=204)
def delete_record(record_id: int, db: Db, user: CurrentUser):
    delete(db, Farm, record_id, user.id)
    return Response(status_code=204)
