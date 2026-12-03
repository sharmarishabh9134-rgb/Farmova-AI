from fastapi import APIRouter, Response

from ..database import Db
from ..models import Crop
from ..schemas import CropInput, CropOut
from ..security import CurrentUser
from ..services.records import create, delete, owned, owned_list, replace

router = APIRouter(prefix="/crops", tags=["crops"])


@router.get("", response_model=list[CropOut])
def list_records(db: Db, user: CurrentUser):
    return owned_list(db, Crop, user.id)


@router.post("", response_model=CropOut, status_code=201)
def create_record(body: CropInput, db: Db, user: CurrentUser):
    return create(db, Crop, user.id, body.model_dump())


@router.get("/{record_id}", response_model=CropOut)
def get_record(record_id: int, db: Db, user: CurrentUser):
    return owned(db, Crop, record_id, user.id)


@router.put("/{record_id}", response_model=CropOut)
def replace_record(record_id: int, body: CropInput, db: Db, user: CurrentUser):
    values = body.model_dump(exclude_unset=True)
    values["variety"] = body.variety
    return replace(db, Crop, record_id, user.id, values)


@router.delete("/{record_id}", status_code=204)
def delete_record(record_id: int, db: Db, user: CurrentUser):
    delete(db, Crop, record_id, user.id)
    return Response(status_code=204)
