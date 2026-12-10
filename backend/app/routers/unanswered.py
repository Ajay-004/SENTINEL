from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from ..firebase import get_db
from ..schemas import UnansweredCreate, UnansweredUpdate
from ..security import CurrentUser, get_current_user, require_admin
from ..services import audit

router = APIRouter(prefix="/api/unanswered", tags=["unanswered"])
admin_router = APIRouter(prefix="/api/admin/unanswered", tags=["unanswered-admin"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _serialize(document_id: str, data: dict) -> dict:
    result = {"id": document_id}
    for key, value in data.items():
        result[key] = value.isoformat() if isinstance(value, datetime) else value
    return result


@router.post("")
def notify_unanswered(
    payload: UnansweredCreate,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
):
    db = get_db()
    if payload.messageId:
        message_snap = db.collection("messages").document(payload.messageId).get()
        if message_snap.exists:
            message_data = message_snap.to_dict() or {}
            if message_data.get("ownerId") != user.uid:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot report this message.")
    document_id = payload.messageId or db.collection("unanswered_queries").document().id
    ref = db.collection("unanswered_queries").document(document_id)
    snap = ref.get()
    if snap.exists:
        data = snap.to_dict() or {}
        already_notified = bool(data.get("notified"))
        ref.update(
            {
                "notified": True,
                "notifiedAt": _now(),
                "status": data.get("status") or "open",
            }
        )
        if not already_notified:
            audit.notify_admins(
                db,
                "Unanswered employee question",
                payload.question.strip()[:200],
                "/admin/unanswered",
                document_id,
                {"userId": user.uid, "department": user.department},
            )
        return {"status": "recorded", "id": document_id, "duplicate": True}
    ref.set(
        {
            "question": payload.question.strip(),
            "userId": user.uid,
            "userEmail": user.email,
            "userName": user.name,
            "department": user.department,
            "conversationId": payload.conversationId,
            "messageId": payload.messageId,
            "sources": [source.model_dump() for source in payload.sources],
            "status": "open",
            "notified": True,
            "notifiedAt": _now(),
            "createdAt": _now(),
        }
    )
    audit.notify_admins(
        db,
        "Unanswered employee question",
        payload.question.strip()[:200],
        "/admin/unanswered",
        document_id,
        {"userId": user.uid, "department": user.department},
    )
    audit.log_action(
        db,
        user,
        "unanswered.reported",
        "unanswered_query",
        document_id,
        {"question": payload.question[:200]},
        request.client.host if request.client else None,
    )
    return {"status": "recorded", "id": document_id, "duplicate": False}


@admin_router.get("")
def list_unanswered(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    items = []
    for snap in db.collection("unanswered_queries").stream():
        data = snap.to_dict() or {}
        if status_filter and data.get("status") != status_filter:
            continue
        items.append(_serialize(snap.id, data))
    items.sort(key=lambda item: item.get("createdAt") or "", reverse=True)
    return items


@admin_router.patch("/{document_id}")
def update_unanswered(
    document_id: str,
    payload: UnansweredUpdate,
    request: Request,
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    ref = db.collection("unanswered_queries").document(document_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unanswered query not found.")
    updates = {
        "status": payload.status,
        "updatedAt": _now(),
        "resolvedBy": user.uid if payload.status == "resolved" else None,
        "resolvedAt": _now() if payload.status == "resolved" else None,
    }
    if payload.notes is not None:
        updates["notes"] = payload.notes.strip()[:2000]
    ref.update(updates)
    audit.log_action(
        db,
        user,
        "unanswered.updated",
        "unanswered_query",
        document_id,
        {"status": payload.status},
        request.client.host if request.client else None,
    )
    data = snap.to_dict() or {}
    return _serialize(document_id, {**data, **updates})


@admin_router.delete("/{document_id}")
def delete_unanswered(
    document_id: str,
    request: Request,
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    ref = db.collection("unanswered_queries").document(document_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unanswered query not found.")
    data = snap.to_dict() or {}
    ref.delete()
    audit.log_action(
        db,
        user,
        "unanswered.deleted",
        "unanswered_query",
        document_id,
        {"question": str(data.get("question") or "")[:200], "status": data.get("status")},
        request.client.host if request.client else None,
    )
    return {"status": "deleted", "id": document_id}
