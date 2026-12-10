import hashlib
from datetime import datetime, timezone
from typing import Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse, Response

from ..config import settings
from ..firebase import get_db
from ..schemas import DocumentUpdateMeta, EditedDocumentCreate
from ..security import CurrentUser, can_access_document, get_current_user, require_admin
from ..services import audit, document_service, pdf_service, storage
from ..services.pdf_service import PDFValidationError

router = APIRouter(prefix="/api/documents", tags=["documents"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _clean_category(value: str) -> str:
    cleaned = (value or "General").strip()[:80]
    return cleaned or "General"


def _departments(value: str) -> list[str]:
    scope = (value or "ALL").strip()
    if not scope or scope.upper() == "ALL":
        return ["ALL"]
    return [scope[:80]]


def _load_document(db, document_id: str) -> dict:
    snap = db.collection("documents").document(document_id).get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    data = snap.to_dict() or {}
    data["id"] = snap.id
    return data


def _require_access(document: dict, user: CurrentUser) -> None:
    if not can_access_document(document, user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this document.")
    current_status = document.get("status") or document.get("processing_status")
    if not user.is_admin and current_status != document_service.STATUS_INDEXED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This document is not available yet.")


def _authorized_documents(db, user: CurrentUser) -> list[dict]:
    documents = []
    for snap in db.collection("documents").stream():
        data = snap.to_dict() or {}
        data["id"] = snap.id
        if user.is_admin:
            documents.append(data)
        elif can_access_document(data, user) and (
            (data.get("status") or data.get("processing_status")) == document_service.STATUS_INDEXED
        ):
            documents.append(data)
    return documents


def _sorted(documents: list[dict]) -> list[dict]:
    def key(item):
        value = item.get("updatedAt") or item.get("createdAt")
        return value if isinstance(value, datetime) else datetime.min.replace(tzinfo=timezone.utc)

    return sorted(documents, key=key, reverse=True)


@router.post("")
@router.post("/upload")
async def upload_document(
    background_tasks: BackgroundTasks,
    request: Request,
    file: UploadFile = File(...),
    category: str = Form("General"),
    aclEmployee: bool = Form(True),
    aclAdmin: bool = Form(True),
    department: str = Form("ALL"),
    description: str = Form(""),
    allowDuplicate: bool = Form(False),
    user: CurrentUser = Depends(require_admin),
):
    data = await file.read()
    try:
        info = pdf_service.validate_pdf(data, file.filename or "", file.content_type)
    except PDFValidationError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))
    digest = hashlib.sha256(data).hexdigest()
    db = get_db()
    duplicate = document_service.find_duplicate(db, digest)
    if duplicate and not allowDuplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A duplicate document already exists: {duplicate.get('name')}",
        )
    document_id = document_service.new_document_id()
    path, digest, size = storage.save_bytes(document_id, file.filename or "document.pdf", data)
    now = _now()
    acl = {
        "employee": bool(aclEmployee),
        "admin": bool(aclAdmin),
        "departments": _departments(department),
    }
    record = {
        "id": document_id,
        "document_id": document_id,
        "name": file.filename or "Document.pdf",
        "filename": file.filename or "Document.pdf",
        "originalName": file.filename or "Document.pdf",
        "storagePath": str(path),
        "file_path": str(path),
        "mimeType": file.content_type or "application/pdf",
        "sizeBytes": size,
        "sha256": digest,
        "category": _clean_category(category),
        "description": description.strip()[:1000],
        "version": 1,
        "status": document_service.STATUS_QUEUED,
        "processing_status": document_service.STATUS_QUEUED,
        "pageCount": info["pageCount"],
        "chunkCount": 0,
        "acl": acl,
        "access_permissions": acl,
        "active": True,
        "uploadedBy": user.uid,
        "uploaded_by": user.uid,
        "uploadedByName": user.name,
        "uploaded_at": now,
        "createdAt": now,
        "updatedAt": now,
        "processedAt": None,
        "error": None,
    }
    db.collection("documents").document(document_id).set(record)
    audit.log_action(
        db,
        user,
        "document.uploaded",
        "document",
        document_id,
        {"name": record["name"], "version": 1, "category": record["category"]},
        request.client.host if request.client else None,
    )
    background_tasks.add_task(document_service.process_document, document_id)
    return document_service.to_public(record, include_internal=True)


@router.get("")
def list_documents(
    search: Optional[str] = Query(default=None, max_length=200),
    category: Optional[str] = Query(default=None, max_length=80),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    version: Optional[int] = Query(default=None, ge=1),
    user: CurrentUser = Depends(get_current_user),
):
    db = get_db()
    documents = _authorized_documents(db, user)
    if search:
        needle = search.lower().strip()
        documents = [
            document
            for document in documents
            if needle in str(document.get("name") or "").lower()
            or needle in str(document.get("category") or "").lower()
            or needle in str(document.get("description") or "").lower()
        ]
    if category:
        documents = [document for document in documents if document.get("category") == category]
    if status_filter:
        if not user.is_admin:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Status filtering is admin-only.")
        documents = [
            document
            for document in documents
            if (document.get("status") or document.get("processing_status")) == status_filter
        ]
    if version:
        documents = [document for document in documents if int(document.get("version") or 1) == version]
    return [document_service.to_public(document) for document in _sorted(documents)]


@router.get("/categories")
def list_categories(user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    documents = _authorized_documents(db, user)
    counts: dict[str, int] = {}
    for document in documents:
        name = document.get("category") or "General"
        counts[name] = counts.get(name, 0) + 1
    return [{"category": key, "count": value} for key, value in sorted(counts.items())]


@router.get("/{document_id}/text")
def get_document_text(document_id: str, user: CurrentUser = Depends(require_admin)):
    """Admin-only: extract text from a stored PDF for the editor."""
    db = get_db()
    document = _load_document(db, document_id)
    storage_path = document.get("storagePath") or document.get("file_path")
    if not storage_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")
    try:
        stored_file = storage.resolve_document_path(storage_path)
        text = pdf_service.text_from_pdf(stored_file)
    except (ValueError, PDFValidationError) as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))
    max_chars = 20000
    return {
        "id": document_id,
        "name": document.get("name") or document.get("filename"),
        "text": text[:max_chars],
        "truncated": len(text) > max_chars,
        "pageCount": document.get("pageCount") or 0,
    }


@router.post("/editor/publish")
def publish_edited_document(
    payload: EditedDocumentCreate,
    request: Request,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(require_admin),
):
    """Admin-only: create/upload a PDF from edited text and index it for RAG."""
    db = get_db()
    source_text = ""
    source_name = ""
    if payload.sourceDocumentId:
        source = _load_document(db, payload.sourceDocumentId)
        source_name = source.get("name") or source.get("filename") or "source document"
        source_path = source.get("storagePath") or source.get("file_path")
        if source_path:
            try:
                source_text = pdf_service.text_from_pdf(storage.resolve_document_path(source_path))
            except Exception:
                source_text = ""
    try:
        pdf_bytes = pdf_service.build_edited_pdf(
            payload.title,
            payload.content,
            source_text=source_text,
            operation=payload.operation,
        )
    except PDFValidationError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))

    filename = f"{storage.safe_filename(payload.title)}.pdf"
    document_id = document_service.new_document_id()
    path, digest, size = storage.save_bytes(document_id, filename, pdf_bytes)
    acl = {"admin": True, "employee": bool(payload.aclEmployee), "departments": _departments(payload.department or "ALL")}
    now = _now()
    description = (payload.description or "").strip()[:1000]
    if not description and source_name:
        description = f"Edited from {source_name} ({payload.operation})."
    record = {
        "id": document_id,
        "document_id": document_id,
        "name": payload.title.strip() or filename,
        "filename": filename,
        "originalName": filename,
        "storagePath": str(path),
        "file_path": str(path),
        "mimeType": "application/pdf",
        "sizeBytes": size,
        "sha256": digest,
        "category": _clean_category(payload.category or "General"),
        "description": description,
        "version": 1,
        "status": document_service.STATUS_QUEUED,
        "processing_status": document_service.STATUS_QUEUED,
        "pageCount": pdf_service.page_count(path),
        "chunkCount": 0,
        "acl": acl,
        "access_permissions": acl,
        "active": True,
        "uploadedBy": user.uid,
        "uploaded_by": user.uid,
        "uploadedByName": user.name,
        "uploaded_at": now,
        "createdAt": now,
        "updatedAt": now,
        "processedAt": None,
        "error": None,
        "editedFrom": payload.sourceDocumentId,
        "editOperation": payload.operation,
    }
    db.collection("documents").document(document_id).set(record)
    audit.log_action(
        db,
        user,
        "document.edited_published",
        "document",
        document_id,
        {"name": record["name"], "sourceDocumentId": payload.sourceDocumentId, "operation": payload.operation},
        request.client.host if request.client else None,
    )
    if payload.unansweredId:
        qref = db.collection("unanswered_queries").document(payload.unansweredId)
        qsnap = qref.get()
        if qsnap.exists:
            qref.update(
                {
                    "status": "resolved",
                    "resolvedAt": now,
                    "resolvedBy": user.uid,
                    "resolvedDocumentId": document_id,
                    "notes": (qsnap.to_dict() or {}).get("notes") or f"Published edited document: {record['name']}",
                }
            )
    background_tasks.add_task(document_service.process_document, document_id)
    return document_service.to_public(record, include_internal=True)


@router.post("/{document_id}/version")
async def upload_new_version(
    document_id: str,
    background_tasks: BackgroundTasks,
    request: Request,
    file: UploadFile = File(...),
    category: Optional[str] = Form(None),
    aclEmployee: Optional[bool] = Form(None),
    aclAdmin: Optional[bool] = Form(None),
    department: Optional[str] = Form(None),
    description: Optional[str] = Form(None),
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    document = _load_document(db, document_id)
    data = await file.read()
    try:
        info = pdf_service.validate_pdf(data, file.filename or "", file.content_type)
    except PDFValidationError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))
    digest = hashlib.sha256(data).hexdigest()
    path, digest, size = storage.save_bytes(document_id, file.filename or "document.pdf", data)
    previous = document.get("storagePath") or document.get("file_path")
    updates = {
        "storagePath": str(path),
        "file_path": str(path),
        "previousStoragePath": previous,
        "originalName": file.filename or document.get("originalName"),
        "filename": file.filename or document.get("filename") or document.get("name"),
        "mimeType": file.content_type or "application/pdf",
        "sizeBytes": size,
        "sha256": digest,
        "version": int(document.get("version") or 1) + 1,
        "status": document_service.STATUS_QUEUED,
        "processing_status": document_service.STATUS_QUEUED,
        "pageCount": info["pageCount"],
        "chunkCount": 0,
        "error": None,
        "updatedAt": _now(),
    }
    if category:
        updates["category"] = _clean_category(category)
    if description is not None:
        updates["description"] = description.strip()[:1000]
    acl = dict(document.get("acl") or {})
    if aclEmployee is not None:
        acl["employee"] = bool(aclEmployee)
    if aclAdmin is not None:
        acl["admin"] = bool(aclAdmin)
    if department is not None:
        acl["departments"] = _departments(department)
    updates["acl"] = acl
    updates["access_permissions"] = acl
    db.collection("documents").document(document_id).update(updates)
    audit.log_action(
        db,
        user,
        "document.new_version",
        "document",
        document_id,
        {"name": document.get("name"), "version": updates["version"]},
        request.client.host if request.client else None,
    )
    background_tasks.add_task(document_service.process_document, document_id)
    return document_service.to_public({**document, **updates}, include_internal=True)


@router.patch("/{document_id}")
def update_document_metadata(
    document_id: str,
    payload: DocumentUpdateMeta,
    background_tasks: BackgroundTasks,
    request: Request,
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    document = _load_document(db, document_id)
    updates: dict = {"updatedAt": _now()}
    reprocess = False
    if payload.category is not None:
        updates["category"] = _clean_category(payload.category)
        reprocess = True
    if payload.aclEmployee is not None or payload.aclAdmin is not None or payload.departments is not None:
        acl = dict(document.get("acl") or {})
        if payload.aclEmployee is not None:
            acl["employee"] = bool(payload.aclEmployee)
        if payload.aclAdmin is not None:
            acl["admin"] = bool(payload.aclAdmin)
        if payload.departments is not None:
            acl["departments"] = ["ALL"] if "ALL" in payload.departments else payload.departments[:1]
        updates["acl"] = acl
        updates["access_permissions"] = acl
        reprocess = True
    if payload.active is not None:
        updates["active"] = bool(payload.active)
        reprocess = True
    db.collection("documents").document(document_id).update(updates)
    audit.log_action(
        db,
        user,
        "document.updated",
        "document",
        document_id,
        {"fields": list(updates.keys())},
        request.client.host if request.client else None,
    )
    if reprocess:
        db.collection("documents").document(document_id).update(
            {
                "status": document_service.STATUS_QUEUED,
                "processing_status": document_service.STATUS_QUEUED,
            }
        )
        background_tasks.add_task(document_service.process_document, document_id)
    return document_service.to_public({**document, **updates}, include_internal=True)


@router.post("/{document_id}/retry")
def retry_document(
    document_id: str,
    background_tasks: BackgroundTasks,
    request: Request,
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    document = _load_document(db, document_id)
    db.collection("documents").document(document_id).update(
        {
            "status": document_service.STATUS_QUEUED,
            "processing_status": document_service.STATUS_QUEUED,
            "error": None,
            "updatedAt": _now(),
        }
    )
    audit.log_action(
        db,
        user,
        "document.retry",
        "document",
        document_id,
        {"name": document.get("name")},
        request.client.host if request.client else None,
    )
    background_tasks.add_task(document_service.process_document, document_id)
    return {"status": "queued", "documentId": document_id}


@router.delete("/{document_id}")
def delete_document(
    document_id: str,
    request: Request,
    user: CurrentUser = Depends(require_admin),
):
    db = get_db()
    document = _load_document(db, document_id)
    document_service.delete_document_assets(db, document)
    audit.log_action(
        db,
        user,
        "document.deleted",
        "document",
        document_id,
        {"name": document.get("name"), "version": document.get("version")},
        request.client.host if request.client else None,
    )
    return {"status": "deleted", "documentId": document_id}


@router.get("/{document_id}/status")
def document_status(document_id: str, user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    document = _load_document(db, document_id)
    _require_access(document, user)
    return {
        "id": document_id,
        "status": document.get("status") or document.get("processing_status"),
        "processing_status": document.get("processing_status") or document.get("status"),
        "error": document.get("error"),
        "pageCount": document.get("pageCount"),
        "chunkCount": document.get("chunkCount"),
        "version": document.get("version"),
        "processedAt": document_service.to_public(document).get("processedAt"),
    }


@router.get("/{document_id}/pages/{page_number}")
def get_document_page(
    document_id: str,
    page_number: int,
    user: CurrentUser = Depends(get_current_user),
):
    db = get_db()
    document = _load_document(db, document_id)
    _require_access(document, user)
    storage_path = document.get("storagePath") or document.get("file_path")
    if not storage_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")
    try:
        stored_file = storage.resolve_document_path(storage_path)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")
    cache_file = storage.page_cache_path(document_id, page_number)
    try:
        png = pdf_service.render_page_png(stored_file, page_number, cache_file)
    except PDFValidationError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))
    return Response(
        content=png,
        media_type="image/png",
        headers={"Cache-Control": "private, max-age=3600"},
    )


@router.get("/{document_id}/file")
def get_document_file(
    document_id: str,
    request: Request,
    user: CurrentUser = Depends(get_current_user),
):
    db = get_db()
    document = _load_document(db, document_id)
    _require_access(document, user)
    storage_path = document.get("storagePath") or document.get("file_path")
    if not storage_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")
    try:
        stored_file = storage.resolve_document_path(storage_path)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")
    if not stored_file.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")
    audit.log_action(
        db,
        user,
        "document.downloaded",
        "document",
        document_id,
        {"name": document.get("name")},
        request.client.host if request.client else None,
    )
    filename = storage.safe_filename(
        document.get("originalName") or document.get("name") or "document.pdf"
    )
    if not filename.lower().endswith(".pdf"):
        filename = f"{filename}.pdf"
    return FileResponse(
        path=stored_file,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )


@router.get("/{document_id}")
def get_document(document_id: str, user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    document = _load_document(db, document_id)
    _require_access(document, user)
    return document_service.to_public(document)
