import threading

import firebase_admin
from firebase_admin import auth, credentials

from .config import settings
from .mongo import get_database

_lock = threading.Lock()


def initialize_firebase() -> None:
    if firebase_admin._apps:
        return
    with _lock:
        if firebase_admin._apps:
            return
        if settings.credentials_path.exists():
            cred = credentials.Certificate(str(settings.credentials_path))
        else:
            cred = credentials.ApplicationDefault()
        options = {}
        if settings.firebase_project_id:
            options["projectId"] = settings.firebase_project_id
        firebase_admin.initialize_app(cred, options or None)


def get_db():
    """Return the MongoDB database used for all application data."""
    return get_database()


def verify_id_token(token: str) -> dict:
    initialize_firebase()
    return auth.verify_id_token(token, check_revoked=False)


def create_auth_user(email: str, password: str, name: str = None):
    initialize_firebase()
    return auth.create_user(email=email, password=password, display_name=name)


def delete_auth_user(uid: str) -> None:
    initialize_firebase()
    try:
        auth.delete_user(uid)
    except Exception:
        pass
