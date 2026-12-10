from app.routers import rag
from app.security import CurrentUser
from app.services.rag_service import RAGResult, Retrieval, UNAVAILABLE_MESSAGE


USER = CurrentUser(uid="u1", email="employee@example.com", role="employee")


class _Conversation:
    def get(self):
        class Snapshot:
            exists = True

            @staticmethod
            def to_dict():
                return {"messageCount": 0}

        return Snapshot()

    def update(self, data):
        return None


def _events(generator):
    return [chunk for chunk in generator]


def test_stream_emits_tokens_and_persists_answer(monkeypatch):
    monkeypatch.setattr(rag.limits, "acquire_generation", lambda: None)
    monkeypatch.setattr(rag.limits, "release_generation", lambda: None)
    monkeypatch.setattr(
        rag.rag_service,
        "retrieve_context",
        lambda *args, **kwargs: Retrieval(
            prompt="prompt",
            sources=[{"documentId": "doc", "documentName": "Doc", "page": 1}],
            usable=True,
        ),
    )
    monkeypatch.setattr(rag.ollama, "chat_stream", lambda *args, **kwargs: iter(["Hello", " world"]))
    captured = {}

    def fake_persist(db, user, conversation_id, conversation_ref, question, result):
        captured["result"] = result
        return "message-1"

    monkeypatch.setattr(rag, "_persist_exchange", fake_persist)
    payload = rag.QueryRequest(question="Question?")
    chunks = _events(rag._stream_answer(None, USER, payload, _Conversation(), "conv-1"))

    assert any("event: start" in chunk for chunk in chunks)
    assert any("Hello" in chunk for chunk in chunks)
    assert any("event: done" in chunk for chunk in chunks)
    assert captured["result"].answered is True
    assert captured["result"].answer == "Hello world"


def test_stream_turns_insufficient_marker_into_fallback(monkeypatch):
    monkeypatch.setattr(rag.limits, "acquire_generation", lambda: None)
    monkeypatch.setattr(rag.limits, "release_generation", lambda: None)
    monkeypatch.setattr(
        rag.rag_service,
        "retrieve_context",
        lambda *args, **kwargs: Retrieval(prompt="prompt", usable=True),
    )
    monkeypatch.setattr(
        rag.ollama,
        "chat_stream",
        lambda *args, **kwargs: iter(["INSUFF", "ICIENT_CONTEXT"]),
    )
    captured = {}

    def fake_persist(db, user, conversation_id, conversation_ref, question, result):
        captured["result"] = result
        return "message-2"

    monkeypatch.setattr(rag, "_persist_exchange", fake_persist)
    payload = rag.QueryRequest(question="Unknown?")
    chunks = _events(rag._stream_answer(None, USER, payload, _Conversation(), "conv-2"))

    assert not any("event: token" in chunk for chunk in chunks)
    assert captured["result"].answered is False
    assert captured["result"].answer == UNAVAILABLE_MESSAGE
    assert 'event: done' in chunks[-1]


def test_stream_reports_busy_model_without_persisting(monkeypatch):
    def busy():
        raise rag.limits.GenerationBusy("busy")

    monkeypatch.setattr(rag.limits, "acquire_generation", busy)
    persisted = {"called": False}

    def fake_persist(*args, **kwargs):
        persisted["called"] = True
        return "message-3"

    monkeypatch.setattr(rag, "_persist_exchange", fake_persist)
    payload = rag.QueryRequest(question="Question?")
    chunks = _events(rag._stream_answer(None, USER, payload, _Conversation(), "conv-3"))

    assert any("event: error" in chunk for chunk in chunks)
    assert persisted["called"] is False
