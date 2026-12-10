from datetime import datetime, timezone
from typing import Optional
from uuid import uuid4

from ..config import settings
from ..security import CurrentUser


def _iso(value):
    return value.isoformat() if isinstance(value, datetime) else value


def serialize_chat(chat_id: str, data: dict) -> dict:
    result = {"chat_id": chat_id, "id": chat_id}
    for key, value in (data or {}).items():
        result[key] = _iso(value)
    return result


def record_chat(
    db,
    user: CurrentUser,
    conversation_id: str,
    question: str,
    answer: str,
    sources: Optional[list[dict]] = None,
    answered: bool = False,
    response_time_ms: int = 0,
    message_id: Optional[str] = None,
) -> str:
    """Persist one question/answer exchange in the ``chats`` collection."""
    sources = sources or []
    document_ids = sorted(
        {
            str(source.get("documentId"))
            for source in sources
            if source.get("documentId") and str(source.get("documentId")) != "None"
        }
    )
    pages = set()
    for source in sources:
        if source.get("page") is None:
            continue
        try:
            pages.add(int(source["page"]))
        except (TypeError, ValueError):
            continue
    chat_id = uuid4().hex
    now = datetime.now(timezone.utc)
    db.collection(settings.chat_collection).document(chat_id).set(
        {
            "chat_id": chat_id,
            "user_id": user.uid,
            "conversation_id": conversation_id,
            "question": (question or "").strip(),
            "generated_answer": answer or "",
            "retrieved_document_ids": document_ids,
            "retrieved_page_numbers": sorted(pages),
            "sources": sources,
            "answered": bool(answered),
            "response_time_ms": int(response_time_ms or 0),
            "message_id": message_id,
            "created_at": now,
        }
    )
    return chat_id
