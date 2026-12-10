import re
import uuid
from datetime import datetime, timezone
from typing import Optional

from ..config import settings
from ..firebase import get_db
from . import audit, pdf_service, storage, vector_service

STATUS_QUEUED = "queued"
STATUS_PROCESSING = "processing"
STATUS_INDEXED = "indexed"
STATUS_FAILED = "failed"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def split_text(text: str, size: int = 900, overlap: int = 150) -> list[str]:
    normalized = re.sub(r"[ \t]+", " ", text or "").strip()
    if not normalized:
        return []
    if len(normalized) <= size:
        return [normalized]
    chunks: list[str] = []
    start = 0
    length = len(normalized)
    while start < length:
        end = min(start + size, length)
        if end < length:
            window_start = start + int(size * 0.6)
            for separator in ("\n\n", ". ", "\n", "; "):
                position = normalized.rfind(separator, window_start, end)
                if position > start:
                    end = position + len(separator)
                    break
        piece = normalized[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= length:
            break
        start = max(end - overlap, start + 1)
    return chunks


def build_chunks(document_id: str, pages: list[dict]) -> list[dict]:
    chunks: list[dict] = []
    for page in pages:
        text = page.get("text") or ""
        if len(text.strip()) < 10:
            continue
        pieces = split_text(text)
        for index, piece in enumerate(pieces):
            chunk_id = f"{document_id}:p{page['page']}:c{index}"
            chunks.append(
                {
                    "id": chunk_id,
                    "text": piece,
                    "page": int(page["page"]),
                    "index": index,
                }
            )
    return chunks


def process_document(document_id: str) -> None:
    db = get_db()
    ref = db.collection("documents").document(document_id)
    snap = ref.get()
    if not snap.exists:
        return
    document = snap.to_dict() or {}
    document["id"] = document_id
    storage_path = document.get("storagePath") or document.get("file_path")
    ref.update(
        {
            "status": STATUS_PROCESSING,
            "processing_status": STATUS_PROCESSING,
            "error": None,
            "processingStartedAt": _now(),
            "updatedAt": _now(),
        }
    )
    try:
        if not storage_path:
            raise RuntimeError("Stored file reference is missing.")
        pages = pdf_service.extract_pages(storage.resolve_document_path(storage_path))
        meaningful = [page for page in pages if len((page.get("text") or "").strip()) >= 10]
        if not meaningful:
            raise RuntimeError(
                "No extractable text was found. This PDF may be scanned; enable OCR or upload a text-based PDF."
            )
        chunks = build_chunks(document_id, pages)
        if not chunks:
            raise RuntimeError("The document produced no indexable text chunks.")
        vector_service.delete_document(document_id)
        storage.delete_page_cache(document_id)
        vector_service.add_chunks(document, chunks)
        ref.update(
            {
                "status": STATUS_INDEXED,
                "processing_status": STATUS_INDEXED,
                "pageCount": len(pages),
                "chunkCount": len(chunks),
                "processedAt": _now(),
                "updatedAt": _now(),
                "error": None,
            }
        )
        previous = document.get("previousStoragePath")
        if previous:
            storage.delete_file(previous)
            ref.update({"previousStoragePath": None})
        refreshed = ref.get()
        if refreshed.exists:
            notify_document_processed(db, {**(refreshed.to_dict() or {}), "id": document_id})
    except Exception as error:
        vector_service.delete_document(document_id)
        ref.update(
            {
                "status": STATUS_FAILED,
                "processing_status": STATUS_FAILED,
                "error": str(error)[:500],
                "failedAt": _now(),
                "updatedAt": _now(),
            }
        )


def retry_document(document_id: str) -> None:
    process_document(document_id)


def delete_document_assets(db, document: dict) -> None:
    document_id = document.get("id")
    if not document_id:
        return
    vector_service.delete_document(document_id)
    storage.delete_file(document.get("storagePath") or document.get("file_path"))
    storage.delete_page_cache(document_id)
    db.collection("documents").document(document_id).delete()


def ensure_compat_fields(db) -> None:
    """Backfill the field names required by the local RAG contract."""
    try:
        for snap in db.collection("documents").stream():
            data = snap.to_dict() or {}
            acl = data.get("acl") or {}
            updates = {}
            aliases = {
                "document_id": snap.id,
                "filename": data.get("filename") or data.get("originalName") or data.get("name"),
                "file_path": data.get("file_path") or data.get("storagePath"),
                "uploaded_by": data.get("uploaded_by") or data.get("uploadedBy"),
                "uploaded_at": data.get("uploaded_at") or data.get("createdAt"),
                "processing_status": data.get("processing_status") or data.get("status"),
                "access_permissions": data.get("access_permissions")
                or {
                    "employee": bool(acl.get("employee")),
                    "admin": bool(acl.get("admin", True)),
                    "departments": acl.get("departments") or ["ALL"],
                },
            }
            for key, value in aliases.items():
                if value is not None and data.get(key) != value:
                    updates[key] = value
            if updates:
                snap.reference.update(updates)
    except Exception:
        pass


def to_public(document: dict, include_internal: bool = False) -> dict:
    data = dict(document)
    data.pop("storagePath", None)
    data.pop("file_path", None)
    data.pop("previousStoragePath", None)
    data.pop("processingStartedAt", None)
    if not include_internal:
        data.pop("errorDetail", None)
    for key in ("createdAt", "updatedAt", "processedAt", "failedAt", "uploaded_at"):
        value = data.get(key)
        if isinstance(value, datetime):
            data[key] = value.isoformat()
    data.setdefault("id", document.get("id"))
    data.setdefault("document_id", document.get("id") or document.get("document_id"))
    data.setdefault("filename", document.get("originalName") or document.get("name"))
    data.setdefault("uploaded_by", document.get("uploadedBy"))
    data.setdefault("uploaded_at", data.get("createdAt"))
    data.setdefault("acl", {"employee": False, "admin": True, "departments": ["ALL"]})
    data.setdefault("access_permissions", data.get("acl"))
    data.setdefault("active", True)
    data.setdefault("version", 1)
    data.setdefault("status", STATUS_QUEUED)
    data.setdefault("processing_status", data.get("status"))
    return data


def find_duplicate(db, sha256: str) -> Optional[dict]:
    if not sha256:
        return None
    try:
        for snap in db.collection("documents").where("sha256", "==", sha256).limit(1).stream():
            data = snap.to_dict() or {}
            data["id"] = snap.id
            return data
    except Exception:
        return None
    return None


def new_document_id() -> str:
    return uuid.uuid4().hex


def record_upload_audit(db, actor, document: dict, ip: Optional[str] = None) -> None:
    audit.log_action(
        db,
        actor,
        "document.uploaded",
        "document",
        document.get("id", ""),
        {"name": document.get("name"), "version": document.get("version")},
        ip,
    )


def notify_document_processed(db, document: dict) -> None:
    audit.notify_admins(
        db,
        "Document processed",
        f"{document.get('name', 'A document')} finished indexing.",
        "/admin/documents",
        document.get("id"),
    )
