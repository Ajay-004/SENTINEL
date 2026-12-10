"""MongoDB Community data layer.

This module exposes a small subset of the Firestore client API that the rest of
the backend already uses (``collection``/``document``/``where``/``stream``).
It lets Sentinel store users, documents metadata, conversations, messages and
analytics in a local MongoDB Community server without rewriting every router.
"""

import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Iterator, Optional

from pymongo import ASCENDING, DESCENDING, MongoClient

from .config import settings

_lock = threading.RLock()
_client: Optional[MongoClient] = None
_database = None

_OP_MAP = {
    "==": "$eq",
    "!=": "$ne",
    ">": "$gt",
    ">=": "$gte",
    "<": "$lt",
    "<=": "$lte",
    "in": "$in",
    "not-in": "$nin",
}

_INDEXES = {
    "users": [[("email", ASCENDING), ("_id", ASCENDING)]],
    "documents": [
        [("sha256", ASCENDING)],
        [("status", ASCENDING)],
        [("document_id", ASCENDING)],
        [("uploaded_by", ASCENDING)],
    ],
    "conversations": [[("ownerId", ASCENDING), ("updatedAt", DESCENDING)]],
    "messages": [[("conversationId", ASCENDING), ("createdAt", ASCENDING)]],
    "chats": [
        [("user_id", ASCENDING), ("created_at", DESCENDING)],
        [("conversation_id", ASCENDING), ("created_at", ASCENDING)],
        [("message_id", ASCENDING)],
    ],
    "query_events": [[("createdAt", DESCENDING)]],
    "unanswered_queries": [[("createdAt", DESCENDING)]],
    "audit_logs": [
        [("createdAt", DESCENDING)],
        [("user_id", ASCENDING), ("timestamp", DESCENDING)],
        [("document_id", ASCENDING)],
    ],
    "notifications": [[("createdAt", DESCENDING)]],
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _clean(data: dict) -> dict:
    return {key: value for key, value in (data or {}).items() if key != "_id"}


def get_client() -> MongoClient:
    global _client
    if _client is not None:
        return _client
    with _lock:
        if _client is None:
            _client = MongoClient(
                settings.mongodb_uri,
                tz_aware=True,
                serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
            )
    return _client


def _ensure_indexes(db) -> None:
    for name, indexes in _INDEXES.items():
        collection = db[name]
        for keys in indexes:
            try:
                if keys == [("email", ASCENDING), ("_id", ASCENDING)]:
                    collection.create_index([("email", ASCENDING)], unique=True, sparse=True)
                else:
                    collection.create_index(keys)
            except Exception:
                pass


def get_database():
    global _database
    if _database is not None:
        return _database
    with _lock:
        if _database is None:
            _ensure_indexes(get_client()[settings.mongodb_db])
            _database = MongoDatabase()
    return _database


def _raw_collection(name: str):
    return get_client()[settings.mongodb_db][name]


def ping() -> bool:
    try:
        get_client().admin.command("ping")
        return True
    except Exception:
        return False


def close() -> None:
    global _client, _database
    if _client is not None:
        _client.close()
    _client = None
    _database = None


class DocumentSnapshot:
    def __init__(self, collection_name: str, document_id: str, data: Optional[dict]):
        self.id = document_id
        self.exists = data is not None
        self._data = data or {}
        self.reference = DocumentReference(collection_name, document_id)

    def to_dict(self) -> dict:
        return dict(self._data)


class DocumentReference:
    def __init__(self, collection_name: str, document_id: Optional[str] = None):
        self.collection_name = collection_name
        self.id = document_id or uuid.uuid4().hex

    def _collection(self):
        return _raw_collection(self.collection_name)

    def get(self) -> DocumentSnapshot:
        data = self._collection().find_one({"_id": self.id})
        if data is not None:
            data = _clean(data)
        return DocumentSnapshot(self.collection_name, self.id, data)

    def set(self, data: dict, merge: bool = False) -> "DocumentReference":
        payload = _clean(data)
        if merge:
            self._collection().update_one({"_id": self.id}, {"$set": payload}, upsert=True)
        else:
            self._collection().replace_one({"_id": self.id}, {**payload, "_id": self.id}, upsert=True)
        return self

    def update(self, data: dict) -> "DocumentReference":
        self._collection().update_one({"_id": self.id}, {"$set": _clean(data)})
        return self

    def delete(self) -> None:
        self._collection().delete_one({"_id": self.id})


class Query:
    def __init__(self, collection_name: str):
        self.collection_name = collection_name
        self._filters: list[tuple[str, str, Any]] = []
        self._limit: Optional[int] = None

    def _clone(self) -> "Query":
        clone = Query(self.collection_name)
        clone._filters = list(self._filters)
        clone._limit = self._limit
        return clone

    def where(self, field: str, op: str, value: Any) -> "Query":
        if op not in _OP_MAP:
            raise ValueError(f"Unsupported Mongo operator: {op}")
        clone = self._clone()
        clone._filters.append((field, op, value))
        return clone

    def limit(self, count: int) -> "Query":
        clone = self._clone()
        clone._limit = max(0, int(count))
        return clone

    def _filter(self) -> dict:
        if not self._filters:
            return {}
        conditions = [{field: {_OP_MAP[op]: value}} for field, op, value in self._filters]
        if len(conditions) == 1:
            return conditions[0]
        return {"$and": conditions}

    def stream(self) -> Iterator[DocumentSnapshot]:
        cursor = _raw_collection(self.collection_name).find(self._filter())
        if self._limit is not None:
            cursor = cursor.limit(self._limit)
        for raw in cursor:
            yield DocumentSnapshot(self.collection_name, str(raw.get("_id")), _clean(raw))


class CollectionReference:
    def __init__(self, name: str):
        self.name = name

    def document(self, document_id: Optional[str] = None) -> DocumentReference:
        return DocumentReference(self.name, document_id)

    def add(self, data: dict) -> DocumentReference:
        reference = DocumentReference(self.name)
        reference.set(data)
        return reference

    def stream(self) -> Iterator[DocumentSnapshot]:
        return Query(self.name).stream()

    def where(self, field: str, op: str, value: Any) -> Query:
        return Query(self.name).where(field, op, value)

    def limit(self, count: int) -> Query:
        return Query(self.name).limit(count)


class MongoDatabase:
    def collection(self, name: str) -> CollectionReference:
        return CollectionReference(name)
