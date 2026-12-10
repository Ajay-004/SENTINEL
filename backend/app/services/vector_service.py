import hashlib
import re
import threading
from typing import Any, Optional

import chromadb

from ..config import settings
from . import embedding_service

_lock = threading.RLock()
_client: Optional[chromadb.api.ClientAPI] = None
_collection = None


def _embedding_model_name() -> str:
    if settings.embedding_backend == "ollama":
        return settings.ollama_embed_model
    return settings.embedding_model


def _collection_name() -> str:
    if settings.chroma_collection:
        return settings.chroma_collection
    model = _embedding_model_name()
    suffix = re.sub(r"[^A-Za-z0-9]+", "_", model).strip("_").lower() or "default"
    digest = hashlib.sha1(
        f"{settings.embedding_backend}:{model}".encode("utf-8")
    ).hexdigest()[:8]
    name = f"{settings.collection_name}_{suffix[:40]}_{digest}"
    return name[:63].strip("._-")


def collection_name() -> str:
    return _collection_name()


def _get_collection():
    global _client, _collection
    if _collection is not None:
        return _collection
    with _lock:
        if _collection is not None:
            return _collection
        _client = chromadb.PersistentClient(path=str(settings.chroma_dir))
        _collection = _client.get_or_create_collection(
            name=_collection_name(),
            metadata={"hnsw:space": "cosine"},
        )
    return _collection


def _embed(texts: list[str]) -> list[list[float]]:
    return embedding_service.embed_texts(texts)


def embed_documents(texts: list[str]) -> list[list[float]]:
    return _embed(texts)


def embed_query(text: str) -> list[float]:
    vectors = _embed([text])
    return vectors[0] if vectors else []


def add_chunks(document: dict, chunks: list[dict]) -> None:
    if not chunks:
        return
    collection = _get_collection()
    acl = document.get("acl") or {}
    departments = acl.get("departments") or ["ALL"]
    dept_scope = "ALL" if "ALL" in departments else (departments[0] if departments else "ALL")
    category = document.get("category") or "General"
    version = int(document.get("version") or 1)
    batch_size = max(1, settings.embedding_batch_size)
    for start in range(0, len(chunks), batch_size):
        batch = chunks[start : start + batch_size]
        ids = [chunk["id"] for chunk in batch]
        texts = [chunk["text"] for chunk in batch]
        embeddings = embed_documents(texts)
        metadatas = []
        for chunk in batch:
            metadatas.append(
                {
                    "document_id": document["id"],
                    "document_name": document.get("name") or document.get("filename") or "Document",
                    "page": int(chunk["page"]),
                    "chunk_id": chunk["id"],
                    "chunk_index": int(chunk.get("index", 0)),
                    "category": category,
                    "version": version,
                    "acl_employee": bool(acl.get("employee")),
                    "acl_admin": bool(acl.get("admin", True)),
                    "dept_scope": dept_scope,
                    "status": "indexed",
                    "active": bool(document.get("active", True)),
                    "embedding_backend": settings.embedding_backend,
                    "embedding_model": _embedding_model_name(),
                    "document_sha256": document.get("sha256") or "",
                }
            )
        collection.add(ids=ids, documents=texts, embeddings=embeddings, metadatas=metadatas)


def _tokenize(text: str) -> set[str]:
    cleaned = "".join(ch.lower() if ch.isalnum() else " " for ch in text)
    return {token for token in cleaned.split() if len(token) > 2}


def query_chunks(embedding: list[float], where: dict[str, Any], k: int) -> list[dict]:
    collection = _get_collection()
    try:
        if collection.count() == 0:
            return []
    except Exception:
        return []
    store = collection.query(
        query_embeddings=[embedding],
        n_results=max(1, k),
        where=where,
        include=["documents", "metadatas", "distances"],
    )
    documents = (store.get("documents") or [[]])[0]
    metadatas = (store.get("metadatas") or [[]])[0]
    distances = (store.get("distances") or [[]])[0]
    ids = (store.get("ids") or [[]])[0]
    results: list[dict] = []
    for index, text in enumerate(documents):
        metadata = metadatas[index] if index < len(metadatas) else {}
        distance = distances[index] if index < len(distances) else 1.0
        results.append(
            {
                "id": ids[index] if index < len(ids) else metadata.get("chunk_id"),
                "text": text or "",
                "metadata": metadata,
                "score": float(max(0.0, min(1.0, 1.0 - distance))),
            }
        )
    return results


def rerank(question: str, results: list[dict], limit: int) -> list[dict]:
    tokens = _tokenize(question)
    if not tokens:
        return results[:limit]
    for item in results:
        overlap = len(tokens & _tokenize(item["text"])) / max(1, len(tokens))
        item["combined"] = (item["score"] * 0.75) + (overlap * 0.25)
    ranked = sorted(results, key=lambda value: value.get("combined", value["score"]), reverse=True)
    return ranked[:limit]


def delete_document(document_id: str) -> None:
    collection = _get_collection()
    try:
        collection.delete(where={"document_id": document_id})
    except Exception:
        pass


def collection_count() -> int:
    try:
        return _get_collection().count()
    except Exception:
        return 0


def warm() -> bool:
    """Open the persistent index and run a throwaway query.

    Keeps the first real retrieval from paying Chroma's one-time index load.
    """
    try:
        collection = _get_collection()
        if collection.count() == 0:
            return True
        vector = embed_query("warmup")
        if not vector:
            return False
        collection.query(
            query_embeddings=[vector],
            n_results=1,
            where={"active": True},
            include=["metadatas"],
        )
        return True
    except Exception:
        return False
