from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from ..firebase import get_db
from ..schemas import ProfileUpdate, RegisterRequest, UserProfile
from ..security import CurrentUser, get_current_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _profile(user: CurrentUser, data: dict) -> UserProfile:
    created = data.get("createdAt")
    return UserProfile(
        uid=user.uid,
        email=data.get("email") or user.email,
        name=data.get("name") or data.get("username") or user.name,
        role=user.role,
        department=data.get("department", user.department),
        empId=data.get("empId", user.empId),
        phone=data.get("phone", user.phone),
        active=user.active,
        permissions=user.permissions,
        createdAt=created.isoformat() if hasattr(created, "isoformat") else None,
    )


def _load(db, uid: str) -> dict:
    snap = db.collection("users").document(uid).get()
    return snap.to_dict() or {}


@router.get("/me", response_model=UserProfile)
def me(user: CurrentUser = Depends(get_current_user)):
    """Return the current profile stored in MongoDB and record the login time."""
    db = get_db()
    data = _load(db, user.uid)
    try:
        db.collection("users").document(user.uid).update(
            {
                "lastLoginAt": _now(),
                "lastLoginEmail": user.email,
                "updatedAt": _now(),
            }
        )
    except Exception:
        pass
    return _profile(user, data)


@router.post("/register", response_model=UserProfile)
def register(payload: RegisterRequest, user: CurrentUser = Depends(get_current_user)):
    """Store sign-up details in MongoDB after Firebase creates the account."""
    db = get_db()
    updates = {key: value for key, value in payload.model_dump().items() if value not in (None, "")}
    updates["updatedAt"] = _now()
    db.collection("users").document(user.uid).set(updates, merge=True)
    return _profile(user, _load(db, user.uid))


@router.put("/profile", response_model=UserProfile)
def update_profile(payload: ProfileUpdate, user: CurrentUser = Depends(get_current_user)):
    """Update the signed-in user's own profile in MongoDB."""
    db = get_db()
    updates = payload.model_dump(exclude_unset=True)
    updates["updatedAt"] = _now()
    db.collection("users").document(user.uid).update(updates)
    return _profile(user, _load(db, user.uid))
