from datetime import datetime, timezone
from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from .config import settings
from .firebase import get_db, verify_id_token

ROLE_ADMIN = "admin"
ROLE_EMPLOYEE = "employee"
ADMIN_PERMISSIONS = [
    "documents:manage",
    "employees:manage",
    "analytics:view",
    "unanswered:manage",
    "audit:view",
    "settings:manage",
]
EMPLOYEE_PERMISSIONS = [
    "documents:read",
    "assistant:use",
    "conversations:manage",
    "handbook:read",
]

bearer_scheme = HTTPBearer(auto_error=False)


class CurrentUser(BaseModel):
    uid: str
    email: Optional[str] = None
    name: str = "Employee"
    role: str = ROLE_EMPLOYEE
    department: Optional[str] = None
    empId: Optional[str] = None
    phone: Optional[str] = None
    active: bool = True
    permissions: list[str] = []

    @property
    def is_admin(self) -> bool:
        return self.role == ROLE_ADMIN


def _now() -> datetime:
    return datetime.now(timezone.utc)


ADMIN_ROLE_ALIASES = {
    "admin",
    "administrator",
    "hr manager",
    "hr_manager",
    "hr-manager",
    "hr",
    "owner",
}


def normalize_role(value: object) -> str:
    if isinstance(value, str) and value.strip().lower() in ADMIN_ROLE_ALIASES:
        return ROLE_ADMIN
    return ROLE_EMPLOYEE


def _permissions_for(role: str) -> list[str]:
    return ADMIN_PERMISSIONS if role == ROLE_ADMIN else EMPLOYEE_PERMISSIONS


def _profile_from(uid: str, data: dict) -> CurrentUser:
    role = normalize_role(data.get("role"))
    return CurrentUser(
        uid=uid,
        email=data.get("email"),
        name=data.get("name") or data.get("username") or (data.get("email") or "Employee").split("@")[0],
        role=role,
        department=data.get("department"),
        empId=data.get("empId"),
        phone=data.get("phone"),
        active=data.get("active", True) is not False,
        permissions=_permissions_for(role),
    )


def _load_user(uid: str, email: Optional[str], name: Optional[str]) -> CurrentUser:
    """Read (or provision) the user profile stored in MongoDB.

    Authentication is still handled by Firebase Auth, but employee/admin
    profiles, roles and departments live in the local MongoDB ``users``
    collection. A missing profile is created on first authenticated request.
    """
    db = get_db()
    try:
        snap = db.collection("users").document(uid).get()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "The API cannot reach MongoDB. Make sure the MongoDB Community server is running "
                f"and MONGODB_URI ({settings.mongodb_uri}) is reachable."
            ),
        )
    bootstrap = bool(email and email.lower() in settings.bootstrap_admin_emails)

    if not snap.exists:
        role = ROLE_ADMIN if bootstrap else ROLE_EMPLOYEE
        data = {
            "uid": uid,
            "email": email,
            "name": name or (email.split("@")[0] if email else "Employee"),
            "role": role,
            "active": True,
            "permissions": _permissions_for(role),
            "createdAt": _now(),
            "updatedAt": _now(),
            "lastLoginAt": _now(),
            "lastLoginEmail": email,
        }
        try:
            db.collection("users").document(uid).set(data)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="The API could not create your profile in MongoDB.",
            )
        return _profile_from(uid, data)

    data = snap.to_dict() or {}
    changed = False
    if bootstrap and normalize_role(data.get("role")) != ROLE_ADMIN:
        data["role"] = ROLE_ADMIN
        changed = True
    elif normalize_role(data.get("role")) != data.get("role"):
        data["role"] = normalize_role(data.get("role"))
        changed = True
    if email and not data.get("email"):
        data["email"] = email
        changed = True
    if name and not (data.get("name") or data.get("username")):
        data["name"] = name
        changed = True
    if changed:
        data["updatedAt"] = _now()
        try:
            db.collection("users").document(uid).update(
                {
                    "role": data.get("role"),
                    "email": data.get("email"),
                    "name": data.get("name"),
                    "updatedAt": data["updatedAt"],
                }
            )
        except Exception:
            pass

    user = _profile_from(uid, data)
    if not user.active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account has been deactivated.")
    return user


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> CurrentUser:
    if credentials is None or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    try:
        decoded = verify_id_token(credentials.credentials)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired authentication token.")
    uid = decoded.get("uid") or decoded.get("user_id") or decoded.get("sub")
    if not uid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication token is missing a user id.")
    email = decoded.get("email")
    name = decoded.get("name")
    return _load_user(uid, email, name)


async def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if not user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator privileges required.")
    return user


def can_access_document(document: dict, user: CurrentUser) -> bool:
    if user.is_admin:
        return True
    if not document.get("active", True):
        return False
    acl = document.get("acl") or {}
    if not acl.get("employee"):
        return False
    departments = acl.get("departments") or ["ALL"]
    if "ALL" in departments:
        return True
    return bool(user.department and user.department in departments)
