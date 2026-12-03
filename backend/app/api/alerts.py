from fastapi import APIRouter

from ..database import Db, commit
from ..models import RiskAlert
from ..schemas import AlertOut
from ..security import CurrentUser
from ..services.records import owned, owned_list

router = APIRouter(prefix="/field/alerts", tags=["field"])


@router.get("", response_model=list[AlertOut])
def list_alerts(db: Db, user: CurrentUser):
    return owned_list(db, RiskAlert, user.id)


@router.put("/{record_id}/acknowledgement", response_model=AlertOut)
def acknowledge(record_id: int, db: Db, user: CurrentUser):
    alert = owned(db, RiskAlert, record_id, user.id)
    alert.acknowledged = True
    commit(db)
    return alert
