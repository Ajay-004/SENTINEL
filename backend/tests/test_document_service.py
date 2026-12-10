from datetime import datetime, timezone

from app.services import document_service


def test_to_public_hides_storage_paths_and_exposes_compat_fields():
    document = {
        "id": "doc-1",
        "name": "Handbook.pdf",
        "originalName": "Handbook.pdf",
        "storagePath": "C:/private/Handbook.pdf",
        "file_path": "C:/private/Handbook.pdf",
        "status": "indexed",
        "createdAt": datetime(2026, 1, 1, tzinfo=timezone.utc),
        "acl": {"employee": True, "admin": True, "departments": ["ALL"]},
    }
    public = document_service.to_public(document)
    assert "storagePath" not in public
    assert "file_path" not in public
    assert public["document_id"] == "doc-1"
    assert public["filename"] == "Handbook.pdf"
    assert public["processing_status"] == "indexed"
    assert public["access_permissions"]["employee"] is True
    assert isinstance(public["uploaded_at"], str)


def test_split_text_and_build_chunks_keep_page_numbers():
    chunks = document_service.build_chunks(
        "doc-1",
        [
            {"page": 1, "text": "Annual leave is twenty days."},
            {"page": 2, "text": "Short"},
        ],
    )
    assert len(chunks) == 1
    assert chunks[0]["page"] == 1
    assert chunks[0]["id"] == "doc-1:p1:c0"
