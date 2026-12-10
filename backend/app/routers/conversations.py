from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException, status

from ..firebase import get_db
from ..security import CurrentUser, get_current_user

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _serialize(document_id: str, data: dict) -> dict:
    result = {"id": document_id}
    for key, value in data.items():
        if isinstance(value, datetime):
            result[key] = value.isoformat()
        else:
            result[key] = value
    return result


def _owned(db, conversation_id: str, user: CurrentUser):
    ref = db.collection("conversations").document(conversation_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    data = snap.to_dict() or {}
    if data.get("ownerId") != user.uid:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot access this conversation.")
    return ref, data


@router.get("")
def list_conversations(user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    items = []
    for snap in db.collection("conversations").where("ownerId", "==", user.uid).stream():
        items.append(_serialize(snap.id, snap.to_dict() or {}))
    items.sort(key=lambda item: item.get("updatedAt") or item.get("createdAt") or "", reverse=True)
    return items


@router.post("")
def create_conversation(
    title: Optional[str] = Body(default=None, embed=True),
    user: CurrentUser = Depends(get_current_user),
):
    db = get_db()
    ref = db.collection("conversations").document()
    ref.set(
        {
            "ownerId": user.uid,
            "ownerName": user.name,
            "title": (title or "New conversation").strip()[:80],
            "createdAt": _now(),
            "updatedAt": _now(),
            "messageCount": 0,
            "lastMessage": "",
        }
    )
    snap = ref.get()
    return _serialize(ref.id, snap.to_dict() or {})


@router.get("/{conversation_id}")
def get_conversation(conversation_id: str, user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    _, data = _owned(db, conversation_id, user)
    return _serialize(conversation_id, data)


@router.get("/{conversation_id}/messages")
def get_messages(conversation_id: str, user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    _owned(db, conversation_id, user)
    messages = []
    for snap in db.collection("messages").where("conversationId", "==", conversation_id).stream():
        data = snap.to_dict() or {}
        if data.get("ownerId") != user.uid:
            continue
        messages.append(_serialize(snap.id, data))
    messages.sort(key=lambda item: item.get("createdAt") or "")
    return messages


@router.delete("/{conversation_id}")
def delete_conversation(conversation_id: str, user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    ref, _ = _owned(db, conversation_id, user)
    for snap in db.collection("messages").where("conversationId", "==", conversation_id).stream():
        snap.reference.delete()
    ref.delete()
    return {"status": "deleted", "conversationId": conversation_id}
