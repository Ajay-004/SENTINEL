from datetime import datetime, timezone

from app.security import CurrentUser
from app.services import chat_history


class _Document:
    def __init__(self, store: dict, document_id: str):
        self.store = store
        self.document_id = document_id

    def set(self, data: dict) -> None:
        self.store[self.document_id] = data


class _Collection:
    def __init__(self, store: dict):
        self.store = store

    def document(self, document_id: str) -> _Document:
        return _Document(self.store, document_id)


class _Db:
    def __init__(self):
        self.store: dict = {}

    def collection(self, name: str) -> _Collection:
        return _Collection(self.store)


def _user() -> CurrentUser:
    return CurrentUser(uid="u1", email="employee@example.com", name="Employee", role="employee")


def test_record_chat_has_required_local_rag_fields():
    db = _Db()
    chat_id = chat_history.record_chat(
        db,
        _user(),
        "conv-1",
        "  What is the leave policy?  ",
        "Twenty days.",
        [
            {"documentId": "doc-b", "page": 2},
            {"documentId": "doc-a", "page": 1},
            {"documentId": "doc-b", "page": 2},
        ],
        answered=True,
        response_time_ms=123,
        message_id="msg-1",
    )

    record = db.store[chat_id]
    assert record["chat_id"] == chat_id
    assert record["user_id"] == "u1"
    assert record["conversation_id"] == "conv-1"
    assert record["question"] == "What is the leave policy?"
    assert record["generated_answer"] == "Twenty days."
    assert record["retrieved_document_ids"] == ["doc-a", "doc-b"]
    assert record["retrieved_page_numbers"] == [1, 2]
    assert record["answered"] is True
    assert record["message_id"] == "msg-1"
    assert isinstance(record["created_at"], datetime)


def test_serialize_chat_returns_iso_datetimes():
    now = datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc)
    data = chat_history.serialize_chat("chat-1", {"created_at": now, "question": "Hi"})
    assert data["chat_id"] == "chat-1"
    assert data["id"] == "chat-1"
    assert data["created_at"] == now.isoformat()
