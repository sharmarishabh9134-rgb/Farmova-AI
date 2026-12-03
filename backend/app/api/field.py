from fastapi import APIRouter, Response

from ..database import Db
from ..models import FarmZone
from ..schemas import ZoneInput, ZoneOut
from ..security import CurrentUser
from ..services.records import create, delete, owned, owned_list, replace

router = APIRouter(prefix="/field/zones", tags=["field"])


@router.get("", response_model=list[ZoneOut])
def list_records(db: Db, user: CurrentUser):
    return owned_list(db, FarmZone, user.id)


@router.post("", response_model=ZoneOut, status_code=201)
def create_record(body: ZoneInput, db: Db, user: CurrentUser):
    return create(db, FarmZone, user.id, body.model_dump())


@router.get("/{record_id}", response_model=ZoneOut)
def get_record(record_id: int, db: Db, user: CurrentUser):
    return owned(db, FarmZone, record_id, user.id)


@router.put("/{record_id}", response_model=ZoneOut)
def replace_record(record_id: int, body: ZoneInput, db: Db, user: CurrentUser):
    return replace(db, FarmZone, record_id, user.id, body.model_dump())


@router.delete("/{record_id}", status_code=204)
def delete_record(record_id: int, db: Db, user: CurrentUser):
    delete(db, FarmZone, record_id, user.id)
    return Response(status_code=204)
