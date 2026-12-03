from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select

from ..database import Db, commit
from ..models import ChatHistory, Disease, Treatment
from ..schemas import ChatInput, ChatOut
from ..security import CurrentUser
from .history import Limit, RecordId

router = APIRouter(prefix="/chatbot", tags=["chatbot"])


@router.post("/messages", response_model=ChatOut, status_code=201)
def ask(body: ChatInput, db: Db, user: CurrentUser):
    disease = db.scalar(select(Disease).where(Disease.code == body.question.casefold()).limit(1))
    answer = None
    if disease:
        treatments = db.scalars(select(Treatment).where(Treatment.disease_id == disease.id).order_by(Treatment.id))
        answer = "\n\n".join([disease.description, *(f"{item.title}\n{item.instructions}" for item in treatments)])
    message = ChatHistory(user_id=user.id, question=body.question, answer=answer)
    db.add(message)
    commit(db)
    return message


@router.get("/messages", response_model=list[ChatOut])
def list_messages(db: Db, user: CurrentUser, limit: Limit = 50):
    query = select(ChatHistory).where(ChatHistory.user_id == user.id)
    return list(db.scalars(query.order_by(ChatHistory.id.desc()).limit(limit)))


@router.delete("/messages/{record_id}", status_code=204)
def delete_message(record_id: RecordId, db: Db, user: CurrentUser):
    message = db.scalar(select(ChatHistory).where(ChatHistory.id == record_id, ChatHistory.user_id == user.id))
    if message is None:
        raise HTTPException(404, "Message not found")
    db.delete(message)
    commit(db)
    return Response(status_code=204)
