from fastapi import APIRouter, Depends
from starlette.concurrency import run_in_threadpool

from .. import async_mongo, ollama
from ..config import settings
from ..security import CurrentUser, require_admin
from ..services import embedding_service, vector_service

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/status")
async def system_status(_: CurrentUser = Depends(require_admin)):
    mongo_ok = await async_mongo.ping()
    embeddings = await run_in_threadpool(embedding_service.status)
    llm = await run_in_threadpool(ollama.health)
    chroma_chunks = await run_in_threadpool(vector_service.collection_count)

    documents = chats = audit_logs = 0
    if mongo_ok:
        try:
            db = await async_mongo.get_database()
            documents = await db["documents"].count_documents({})
            chats = await db[settings.chat_collection].count_documents({})
            audit_logs = await db["audit_logs"].count_documents({})
        except Exception:
            mongo_ok = False

    llm_ok = bool(llm.get("llmReady"))
    embeddings_ok = bool(embeddings.get("available"))
    status = "ok" if (mongo_ok and llm_ok and embeddings_ok) else "degraded"
    return {
        "status": status,
        "services": {
            "mongodb": {
                "available": mongo_ok,
                "database": settings.mongodb_db,
            },
            "chromadb": {
                "available": chroma_chunks > 0,
                "collection": vector_service.collection_name(),
                "chunks": chroma_chunks,
            },
            "ollama": {
                "available": bool(llm.get("available")),
                "ready": llm_ok,
                "model": settings.llm_model,
            },
            "embeddings": embeddings,
        },
        "counts": {
            "documents": documents,
            "chats": chats,
            "auditLogs": audit_logs,
            "chunks": chroma_chunks,
        },
        "limits": {
            "retrievalK": settings.retrieval_k,
            "maxContextChars": settings.max_context_chars,
            "maxConcurrentGenerations": settings.max_concurrent_generations,
            "aiRateLimitPerMinute": settings.ai_rate_limit_per_minute,
        },
        "storage": {
            "vault": str(settings.vault_dir),
            "vaultExists": settings.vault_dir.exists(),
            "chroma": str(settings.chroma_dir),
        },
    }
