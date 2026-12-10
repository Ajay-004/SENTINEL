import threading
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool

from . import async_mongo, mongo, ollama
from .config import settings
from .firebase import initialize_firebase
from .routers import admin, auth, chats, conversations, documents, rag, system, unanswered, users
from .services import embedding_service, vector_service

@asynccontextmanager
async def lifespan(_: FastAPI):
    await startup_checks()
    yield
    await shutdown_checks()


app = FastAPI(
    title="Sentinel AI Backend",
    description="Secure retrieval-augmented generation for enterprise knowledge management.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = response.headers.get("Cache-Control", "no-store")
    return response


async def startup_checks() -> None:
    try:
        await run_in_threadpool(initialize_firebase)
        print("[SENTINEL] Firebase Auth initialized.")
    except Exception as error:
        print(f"[SENTINEL] Firebase initialization failed: {error}")
    mongo_ok = await run_in_threadpool(mongo.ping)
    if mongo_ok:
        print(f"[SENTINEL] MongoDB connected at {settings.mongodb_uri}/{settings.mongodb_db}.")
    else:
        print(f"[SENTINEL] MongoDB is not reachable at {settings.mongodb_uri}. Start MongoDB Community.")
    if await async_mongo.ensure_ready():
        print("[SENTINEL] Async MongoDB client ready for chat history and system status.")
    else:
        print("[SENTINEL] Async MongoDB client could not connect.")
    llm = await run_in_threadpool(ollama.health)
    if not llm["available"]:
        print(
            "[SENTINEL] Ollama is not reachable. Install/start Ollama and run "
            f"'ollama pull {settings.llm_model}'."
        )
    elif not llm.get("llmReady"):
        print(f"[SENTINEL] Ollama is running but missing the model. Run 'ollama pull {settings.llm_model}'.")
    else:
        print(f"[SENTINEL] Ollama ready with {settings.llm_model}.")
    embeddings = await run_in_threadpool(embedding_service.status)
    if not embeddings.get("available"):
        print(
            "[SENTINEL] Embedding backend is not ready. Run 'pip install -r requirements.txt' "
            "or set EMBEDDING_BACKEND=ollama."
        )
    else:
        print(f"[SENTINEL] Embeddings ready: {embeddings.get('backend')} / {embeddings.get('model')}.")
    threading.Thread(target=_warm_models, name="model-warmup", daemon=True).start()


def _warm_models() -> None:
    """Preload the embedding, vector, and generation models so the first query is fast."""
    started = time.perf_counter()
    embeddings_ok = embedding_service.warm()
    vector_ok = vector_service.warm()
    llm_ok = ollama.warm()
    elapsed = time.perf_counter() - started
    print(
        f"[SENTINEL] Model warm-up finished in {elapsed:.1f}s "
        f"(embeddings={embeddings_ok}, vector={vector_ok}, llm={llm_ok})."
    )


async def shutdown_checks() -> None:
    await async_mongo.close()
    mongo.close()


app.include_router(auth.router)
app.include_router(documents.router)
app.include_router(rag.router)
app.include_router(rag.query_router)
app.include_router(chats.router)
app.include_router(system.router)
app.include_router(conversations.router)
app.include_router(unanswered.router)
app.include_router(unanswered.admin_router)
app.include_router(users.router)
app.include_router(admin.router)


@app.get("/api/health")
def health():
    firebase_ok = True
    try:
        initialize_firebase()
    except Exception:
        firebase_ok = False
    mongo_ok = mongo.ping()
    llm = ollama.health()
    embeddings = embedding_service.status()
    llm_ok = llm.get("llmReady") is True
    embeddings_ok = embeddings.get("available") is True
    return {
        "status": "ok" if firebase_ok and mongo_ok and llm_ok and embeddings_ok else "degraded",
        "firebase": firebase_ok,
        "mongodb": mongo_ok,
        "ollama": llm,
        "embeddings": embeddings,
        "vectorChunks": vector_service.collection_count(),
        "chromaCollection": vector_service.collection_name(),
        "llmModel": settings.llm_model,
        "embeddingModel": embeddings.get("model"),
    }


@app.get("/health", include_in_schema=False)
@app.get("/healthz", include_in_schema=False)
def health_alias():
    return health()


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(status_code=204)


@app.get("/")
def root():
    return {
        "name": "Sentinel AI",
        "status": "online",
        "docs": "/docs",
        "health": "/api/health",
    }
