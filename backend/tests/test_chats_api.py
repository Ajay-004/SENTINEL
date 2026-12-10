import copy

from fastapi.testclient import TestClient

from app.main import app
from app.routers import chats
from app.security import CurrentUser, get_current_user

USER = CurrentUser(uid="u1", email="employee@example.com", role="employee")


class _Cursor:
    def __init__(self, documents: list[dict]):
        self.documents = documents

    def sort(self, field, direction):
        reverse = direction == -1
        self.documents = sorted(self.documents, key=lambda item: item.get(field), reverse=reverse)
        return self

    def limit(self, value):
        self.documents = self.documents[:value]
        return self

    async def to_list(self, length):
        return self.documents[:length]


class _Collection:
    def __init__(self, documents: list[dict]):
        self.documents = documents

    def find(self, query):
        matches = []
        for document in self.documents:
            if all(document.get(key) == value for key, value in query.items()):
                matches.append(copy.deepcopy(document))
        return _Cursor(matches)

    async def delete_many(self, query):
        matches = [
            document
            for document in self.documents
            if all(document.get(key) == value for key, value in query.items())
        ]
        self.documents[:] = [document for document in self.documents if document not in matches]

        class Result:
            deleted_count = len(matches)

        return Result()


class _Db:
    def __init__(self, documents: list[dict]):
        self.collection = _Collection(documents)

    def __getitem__(self, name):
        return self.collection


def _client(monkeypatch, documents):
    async def fake_database():
        return _Db(documents)

    async def fake_user():
        return USER

    monkeypatch.setattr(chats, "get_database", fake_database)
    app.dependency_overrides[get_current_user] = fake_user
    return TestClient(app)


def test_list_chats_filters_to_current_user(monkeypatch):
    documents = [
        {"_id": "a", "user_id": "u1", "conversation_id": "c1", "created_at": 1},
        {"_id": "b", "user_id": "u2", "conversation_id": "c1", "created_at": 2},
    ]
    client = _client(monkeypatch, documents)
    try:
        response = client.get("/api/chats")
        assert response.status_code == 200
        body = response.json()
        assert len(body) == 1
        assert body[0]["chat_id"] == "a"
        assert "_id" not in body[0]
    finally:
        app.dependency_overrides.clear()


def test_delete_conversation_chats_only_deletes_own_records(monkeypatch):
    documents = [
        {"_id": "a", "user_id": "u1", "conversation_id": "c1", "created_at": 1},
        {"_id": "b", "user_id": "u2", "conversation_id": "c1", "created_at": 2},
    ]
    client = _client(monkeypatch, documents)
    try:
        response = client.delete("/api/chats/c1")
        assert response.status_code == 200
        assert response.json()["deleted"] == 1
        assert [document["_id"] for document in documents] == ["b"]
    finally:
        app.dependency_overrides.clear()
