from datetime import datetime, timezone
from typing import Optional

from ..security import CurrentUser


def log_action(
    db,
    actor: CurrentUser | None,
    action: str,
    target_type: str,
    target_id: str,
    metadata: Optional[dict] = None,
    ip: Optional[str] = None,
    status: str = "success",
) -> None:
    try:
        now = datetime.now(timezone.utc)
        db.collection("audit_logs").add(
            {
                "actorId": actor.uid if actor else None,
                "actorEmail": actor.email if actor else None,
                "actorRole": actor.role if actor else None,
                "user_id": actor.uid if actor else None,
                "action": action,
                "targetType": target_type,
                "targetId": target_id,
                "document_id": target_id if target_type == "document" else None,
                "metadata": metadata or {},
                "ip": ip,
                "status": status,
                "timestamp": now,
                "createdAt": now,
            }
        )
    except Exception:
        pass


def notify_admins(
    db,
    title: str,
    body: str,
    link: str,
    source_id: Optional[str] = None,
    metadata: Optional[dict] = None,
) -> None:
    try:
        db.collection("notifications").add(
            {
                "targetRole": "admin",
                "type": "system",
                "title": title,
                "body": body,
                "link": link,
                "sourceId": source_id,
                "metadata": metadata or {},
                "read": False,
                "createdAt": datetime.now(timezone.utc),
            }
        )
    except Exception:
        pass
