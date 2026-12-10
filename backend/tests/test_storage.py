import pytest

from app.services import storage


def test_resolve_document_path_allows_only_vault():
    resolved = storage.resolve_document_path("example.pdf")
    assert resolved.parent == storage.settings.vault_dir.resolve()

    with pytest.raises(ValueError):
        storage.resolve_document_path("../outside.pdf")
