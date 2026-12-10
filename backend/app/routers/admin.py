from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from ..firebase import get_db
from ..schemas import SettingsUpdate
from ..security import CurrentUser, require_admin
from ..services import analytics, audit, rag_service

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _serialize(document_id: str, data: dict) -> dict:
    result = {"id": document_id}
    for key, value in data.items():
        result[key] = value.isoformat() if isinstance(value, datetime) else value
    return result


@router.get("/overview")
def overview(user: CurrentUser = Depends(require_admin)):
    return analytics.overview(get_db())


@router.get("/analytics")
def analytics_dashboard(user: CurrentUser = Depends(require_admin)):
    return analytics.dashboard(get_db())


@router.get("/performance")
def performance_dashboard(user: CurrentUser = Depends(require_admin)):
    return analytics.performance(get_db())


@router.get("/audit")
def audit_logs(
    action: Optional[str] = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=1, le=500),
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    items = []
    for snap in db.collection("audit_logs").stream():
        data = snap.to_dict() or {}
        if action and data.get("action") != action:
            continue
        items.append(_serialize(snap.id, data))
    items.sort(key=lambda item: item.get("createdAt") or "", reverse=True)
    return items[:limit]


@router.get("/settings")
def get_settings(user: CurrentUser = Depends(require_admin)):
    db = get_db()
    values = rag_service.runtime_settings(db)
    snap = db.collection("settings").document("security").get()
    if snap.exists:
        data = snap.to_dict() or {}
        updated = data.get("updatedAt")
        values["updatedAt"] = updated.isoformat() if isinstance(updated, datetime) else None
        values["updatedBy"] = data.get("updatedBy")
    return values


@router.put("/settings")
def update_settings(
    payload: SettingsUpdate,
    request: Request,
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    updates = {key: value for key, value in payload.model_dump().items() if value is not None}
    updates["updatedAt"] = _now()
    updates["updatedBy"] = user.email or user.uid
    db.collection("settings").document("security").set(updates, merge=True)
    audit.log_action(
        db,
        user,
        "settings.updated",
        "settings",
        "security",
        updates,
        request.client.host if request.client else None,
    )
    return rag_service.runtime_settings(db)


@router.get("/notifications")
def notifications(
    limit: int = Query(default=50, ge=1, le=200),
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    items = []
    unread = 0
    for snap in db.collection("notifications").stream():
        data = snap.to_dict() or {}
        if data.get("targetRole") not in (None, "admin"):
            continue
        if not data.get("read"):
            unread += 1
        items.append(_serialize(snap.id, data))
    items.sort(key=lambda item: item.get("createdAt") or "", reverse=True)
    return {"items": items[:limit], "unread": unread}


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: str, user: CurrentUser = Depends(require_admin)):
    db = get_db()
    ref = db.collection("notifications").document(notification_id)
    if not ref.get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    ref.update({"read": True, "readAt": _now()})
    return {"status": "ok"}


@router.post("/notifications/read-all")
def mark_all_notifications_read(user: CurrentUser = Depends(require_admin)):
    db = get_db()
    for snap in db.collection("notifications").stream():
        data = snap.to_dict() or {}
        if data.get("targetRole") in (None, "admin") and not data.get("read"):
            snap.reference.update({"read": True, "readAt": _now()})
    return {"status": "ok"}


@router.delete("/notifications")
def clear_notifications(user: CurrentUser = Depends(require_admin)):
    db = get_db()
    deleted = 0
    for snap in db.collection("notifications").stream():
        data = snap.to_dict() or {}
        if data.get("targetRole") not in (None, "admin"):
            continue
        snap.reference.delete()
        deleted += 1
    return {"status": "ok", "deleted": deleted}


@router.delete("/notifications/{notification_id}")
def delete_notification(notification_id: str, user: CurrentUser = Depends(require_admin)):
    db = get_db()
    ref = db.collection("notifications").document(notification_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    data = snap.to_dict() or {}
    if data.get("targetRole") not in (None, "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot delete this notification.",
        )
    ref.delete()
    return {"status": "deleted", "id": notification_id}
