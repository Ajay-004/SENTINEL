from app.config import settings
from app.security import CurrentUser
from app.services import rag_service


def test_authorized_where_limits_employee_scope():
    user = CurrentUser(uid="u1", role="employee", department="HR")
    where = rag_service.authorized_where(user)
    assert {"status": "indexed"} in where["$and"]
    assert {"acl_employee": True} in where["$and"]
    assert {"dept_scope": {"$in": ["ALL", "HR"]}} in where["$and"]


def test_authorized_where_allows_admin_and_document_filter():
    user = CurrentUser(uid="admin", role="admin")
    where = rag_service.authorized_where(user, "doc-1")
    assert {"status": "indexed"} in where["$and"]
    assert {"document_id": "doc-1"} in where["$and"]
    assert not any("acl_employee" in item for item in where["$and"])


def test_build_context_respects_max_chars(monkeypatch):
    monkeypatch.setattr(settings, "max_context_chars", 1500)
    results = [
        {"text": "A" * 1000, "metadata": {"document_name": "doc", "page": 1}},
        {"text": "B" * 1000, "metadata": {"document_name": "doc", "page": 2}},
    ]
    context = rag_service._build_context(results)
    assert "A" * 1000 in context
    assert "B" * 1000 not in context


def test_sources_are_deduplicated_by_document_and_page():
    results = [
        {"id": "c1", "score": 0.9, "metadata": {"document_id": "doc", "document_name": "Doc", "page": 1}},
        {"id": "c2", "score": 0.8, "metadata": {"document_id": "doc", "document_name": "Doc", "page": 1}},
    ]
    sources = rag_service._sources_from(results)
    assert len(sources) == 1
    assert sources[0]["chunkId"] == "c1"
