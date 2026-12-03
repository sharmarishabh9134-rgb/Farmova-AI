from typing import Annotated

from fastapi import APIRouter, Path, Query, Response

from ..database import Db
from ..schemas import ScanOut
from ..security import CurrentUser
from ..services.scans import get_scan, list_scans, remove_scan

router = APIRouter(prefix="/history", tags=["history"])
RecordId = Annotated[int, Path(gt=0, le=2147483647)]
Limit = Annotated[int, Query(ge=1, le=100)]


@router.get("", response_model=list[ScanOut])
def scans(db: Db, user: CurrentUser, limit: Limit = 50):
    return list_scans(db, user.id, limit)


@router.get("/{record_id}", response_model=ScanOut)
def scan(record_id: RecordId, db: Db, user: CurrentUser):
    return get_scan(db, user.id, record_id)


@router.delete("/{record_id}", status_code=204)
def delete_scan(record_id: RecordId, db: Db, user: CurrentUser):
    remove_scan(db, user.id, record_id)
    return Response(status_code=204)
