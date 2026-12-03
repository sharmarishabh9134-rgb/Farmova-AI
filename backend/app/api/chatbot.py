from fastapi import APIRouter, HTTPException, Request, Response
from sqlalchemy import delete, select

from ..database import Db, commit
from ..models import ChatHistory
from ..schemas import ChatInput, ChatOut
from ..security import CurrentUser
from ..services.ai_assistant import AIProviderError, generate_answer
from .history import Limit, RecordId

router = APIRouter(prefix="/chatbot", tags=["chatbot"])


@router.post("/messages", response_model=ChatOut, status_code=201)
async def ask(body: ChatInput, request: Request, db: Db, user: CurrentUser):
    previous = list(db.scalars(
        select(ChatHistory).where(ChatHistory.user_id == user.id, ChatHistory.answer.is_not(None))
        .order_by(ChatHistory.id.desc()).limit(8)
    ))
    messages = [
        {"role": role, "content": content[:1800]}
        for item in reversed(previous)
        for role, content in (("user", item.question), ("assistant", item.answer or ""))
    ]
    messages.append({"role": "user", "content": body.question})
    instructions = (
        "You are Farmova, a careful agricultural assistant. Give practical farming guidance in simple language. "
        "Answer in the same language as the farmer's latest message. Ask one concise follow-up question when important details are missing. "
        "A text description alone cannot confirm a plant disease; say when the cause is uncertain and suggest a clear leaf photo "
        "or local agricultural extension specialist when identification matters. Never invent farm records, weather, treatments, "
        "pesticide products, or dosages. For chemical treatments, advise following the product label and local agricultural guidance."
    )
    try:
        answer = await generate_answer(request.app.state.settings, instructions, messages)
    except AIProviderError as exc:
        if exc.kind == "not_configured":
            raise HTTPException(503, {"code": "ai_not_configured", "message": "The Farmer AI is not configured yet. Please contact your administrator."}) from None
        if exc.kind == "rate_limited":
            headers = {"Retry-After": exc.retry_after} if exc.retry_after and exc.retry_after.isdecimal() else None
            raise HTTPException(429, "The Farmer AI is busy. Please try again shortly.", headers=headers) from None
        if exc.kind == "timeout":
            raise HTTPException(504, "The Farmer AI took too long to respond. Please try again.") from None
        if exc.kind == "request_rejected":
            raise HTTPException(502, "The AI provider could not process this question. Please try again.") from None
        raise HTTPException(503, "The Farmer AI is temporarily unavailable. Please try again shortly.") from None
    message = ChatHistory(user_id=user.id, question=body.question, answer=answer)
    db.add(message)
    commit(db)
    return message


@router.get("/messages", response_model=list[ChatOut])
def list_messages(db: Db, user: CurrentUser, limit: Limit = 50):
    query = select(ChatHistory).where(ChatHistory.user_id == user.id)
    return list(db.scalars(query.order_by(ChatHistory.id.desc()).limit(limit)))


@router.delete("/messages", status_code=204)
def clear_messages(db: Db, user: CurrentUser):
    db.execute(delete(ChatHistory).where(ChatHistory.user_id == user.id))
    commit(db)
    return Response(status_code=204)


@router.delete("/messages/{record_id}", status_code=204)
def delete_message(record_id: RecordId, db: Db, user: CurrentUser):
    message = db.scalar(select(ChatHistory).where(ChatHistory.id == record_id, ChatHistory.user_id == user.id))
    if message is None:
        raise HTTPException(404, "Message not found")
    db.delete(message)
    commit(db)
    return Response(status_code=204)
