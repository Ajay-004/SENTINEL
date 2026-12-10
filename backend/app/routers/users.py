from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status

from ..firebase import create_auth_user, delete_auth_user, get_db
from ..schemas import AdminUserCreate, RoleUpdate
from ..security import CurrentUser, normalize_role, require_admin
from ..services import audit

router = APIRouter(prefix="/api/admin/users", tags=["users"])


def _serialize(uid: str, data: dict) -> dict:
    created = data.get("createdAt")
    login = data.get("lastLoginAt")
    return {
        "uid": uid,
        "email": data.get("email"),
        "name": data.get("name") or data.get("username") or (data.get("email") or "Employee").split("@")[0],
        "role": normalize_role(data.get("role")),
        "department": data.get("department"),
        "empId": data.get("empId"),
        "phone": data.get("phone"),
        "active": data.get("active", True) is not False,
        "createdAt": created.isoformat() if isinstance(created, datetime) else None,
        "lastLoginAt": login.isoformat() if isinstance(login, datetime) else None,
        "lastLoginEmail": data.get("lastLoginEmail"),
    }


@router.get("")
def list_users(user: CurrentUser = Depends(require_admin)):
    db = get_db()
    users = []
    for snap in db.collection("users").stream():
        users.append(_serialize(snap.id, snap.to_dict() or {}))
    users.sort(key=lambda item: (item["role"] != "admin", item["name"] or ""))
    return users


@router.post("", status_code=status.HTTP_201_CREATED)
def create_user(payload: AdminUserCreate, request: Request, user: CurrentUser = Depends(require_admin)):
    db = get_db()
    email = payload.email.strip().lower()
    if "@" not in email or email.startswith("@") or email.endswith("@"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid email address.")
    existing = list(db.collection("users").where("email", "==", email).limit(1).stream())
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")
    name = payload.name or email.split("@")[0]
    try:
        record = create_auth_user(email, payload.password, name)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not create the Firebase account. The email may already be in use.",
        )
    now = datetime.utcnow()
    data = {
        "uid": record.uid,
        "email": email,
        "name": name,
        "role": payload.role,
        "department": payload.department,
        "empId": payload.empId,
        "phone": None,
        "active": True,
        "createdAt": now,
        "updatedAt": now,
        "createdBy": user.uid,
    }
    db.collection("users").document(record.uid).set(data)
    audit.log_action(
        db,
        user,
        "user.created",
        "user",
        record.uid,
        {"email": email, "role": payload.role},
        request.client.host if request.client else None,
    )
    return _serialize(record.uid, data)


@router.patch("/{uid}")
def update_user(uid: str, payload: RoleUpdate, request: Request, user: CurrentUser = Depends(require_admin)):
    db = get_db()
    ref = db.collection("users").document(uid)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if uid == user.uid and payload.role != "admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot remove your own admin role.")
    if uid == user.uid and payload.active is False:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot deactivate your own account.")
    data = snap.to_dict() or {}
    if normalize_role(data.get("role")) == "admin" and payload.role != "admin":
        admins = [
            item.id
            for item in db.collection("users").stream()
            if normalize_role((item.to_dict() or {}).get("role")) == "admin"
            and (item.to_dict() or {}).get("active", True)
        ]
        if len(admins) <= 1:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least one active admin is required.")
    updates = {"role": payload.role, "updatedAt": datetime.utcnow()}
    if payload.active is not None:
        updates["active"] = payload.active
    ref.update(updates)
    audit.log_action(
        db,
        user,
        "user.role_updated",
        "user",
        uid,
        {"role": payload.role, "active": payload.active},
        request.client.host if request.client else None,
    )
    return _serialize(uid, {**data, **updates})


@router.delete("/{uid}")
def delete_user(uid: str, request: Request, user: CurrentUser = Depends(require_admin)):
    if uid == user.uid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot delete your own account.")
    db = get_db()
    ref = db.collection("users").document(uid)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    data = snap.to_dict() or {}
    if normalize_role(data.get("role")) == "admin":
        admins = [
            item.id
            for item in db.collection("users").stream()
            if normalize_role((item.to_dict() or {}).get("role")) == "admin"
            and (item.to_dict() or {}).get("active", True)
        ]
        if len(admins) <= 1:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least one active admin is required.")
    ref.delete()
    delete_auth_user(uid)
    audit.log_action(
        db,
        user,
        "user.deleted",
        "user",
        uid,
        {"email": data.get("email")},
        request.client.host if request.client else None,
    )
    return {"status": "deleted", "uid": uid}
