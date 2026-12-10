import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _path(value: str, default: str) -> Path:
    raw = value or default
    path = Path(raw)
    if not path.is_absolute():
        path = BACKEND_DIR / path
    return path.resolve()


def _bool(value: str, default: bool = False) -> bool:
    if value is None or value == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _int(value: str, default: int) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _float(value: str, default: float) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


class Settings:
    def __init__(self) -> None:
        self.google_api_key = os.getenv("GOOGLE_API_KEY", "").strip()
        self.firebase_credentials = os.getenv("FIREBASE_CREDENTIALS", "firebase_credentials.json").strip()
        self.firebase_project_id = os.getenv("FIREBASE_PROJECT_ID", "").strip()
        self.cors_origins = [
            origin.strip()
            for origin in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
            ).split(",")
            if origin.strip()
        ]
        self.llm_model = os.getenv("OLLAMA_LLM_MODEL", "gemma3:1b").strip()
        self.ollama_embed_model = os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text").strip()
        self.embedding_backend = os.getenv("EMBEDDING_BACKEND", "sentence-transformers").strip().lower()
        self.embedding_model = (
            os.getenv("EMBEDDING_MODEL", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2").strip()
        )
        self.embedding_device = os.getenv("EMBEDDING_DEVICE", "cpu").strip() or "cpu"
        self.embedding_batch_size = max(1, min(64, _int(os.getenv("EMBEDDING_BATCH_SIZE"), 8)))
        self.ollama_base_url = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").strip()
        self.ollama_timeout = _int(os.getenv("OLLAMA_TIMEOUT"), 180)
        self.ollama_keep_alive = os.getenv("OLLAMA_KEEP_ALIVE", "30m").strip() or "30m"
        self.ollama_num_thread = max(0, _int(os.getenv("OLLAMA_NUM_THREAD"), 0))
        self.stream_timeout = _int(os.getenv("STREAM_TIMEOUT"), self.ollama_timeout)
        self.ollama_num_ctx = max(512, _int(os.getenv("OLLAMA_NUM_CTX"), 4096))
        self.ollama_num_predict = max(64, _int(os.getenv("OLLAMA_NUM_PREDICT"), 512))
        self.max_concurrent_generations = max(1, min(4, _int(os.getenv("MAX_CONCURRENT_GENERATIONS"), 1)))
        self.ai_rate_limit_per_minute = max(1, _int(os.getenv("AI_RATE_LIMIT_PER_MINUTE"), 12))
        self.mongodb_uri = os.getenv("MONGODB_URI", "mongodb://127.0.0.1:27017").strip()
        self.mongodb_db = (
            os.getenv("MONGODB_DATABASE") or os.getenv("MONGODB_DB") or "sentinel_ai"
        ).strip()
        self.mongodb_timeout_ms = _int(os.getenv("MONGODB_TIMEOUT_MS"), 5000)
        self.chat_collection = os.getenv("CHAT_COLLECTION", "chats").strip() or "chats"
        self.chroma_collection = os.getenv("CHROMA_COLLECTION", "").strip()
        self.chroma_dir = _path(os.getenv("CHROMA_DIR", ""), "data/chroma")
        self.vault_dir = _path(os.getenv("VAULT_DIR", ""), "storage/documents")
        self.page_cache_dir = _path(os.getenv("PAGE_CACHE_DIR", ""), "data/page_cache")
        self.max_upload_mb = _int(os.getenv("MAX_UPLOAD_MB"), 50)
        self.retrieval_k = max(1, min(12, _int(os.getenv("RETRIEVAL_K"), 4)))
        self.min_relevance = _float(os.getenv("MIN_RELEVANCE"), 0.12)
        self.max_context_chars = max(600, _int(os.getenv("MAX_CONTEXT_CHARS"), 6000))
        self.bootstrap_admin_emails = {
            email.strip().lower()
            for email in os.getenv("BOOTSTRAP_ADMIN_EMAILS", "").split(",")
            if email.strip()
        }
        self.block_pdf_javascript = _bool(os.getenv("BLOCK_PDF_JAVASCRIPT"), True)
        self.ocr_enabled = _bool(os.getenv("OCR_ENABLED"), False)
        self.clamav_host = os.getenv("CLAMAV_HOST", "").strip()
        self.clamav_port = _int(os.getenv("CLAMAV_PORT"), 3310)
        self.retention_days = _int(os.getenv("RETENTION_DAYS"), 365)
        self.collection_name = "sentinel_chunks"
        self.max_file_bytes = self.max_upload_mb * 1024 * 1024

    @property
    def credentials_path(self) -> Path:
        path = Path(self.firebase_credentials)
        if not path.is_absolute():
            path = BACKEND_DIR / path
        return path.resolve()


settings = Settings()
settings.vault_dir.mkdir(parents=True, exist_ok=True)
settings.page_cache_dir.mkdir(parents=True, exist_ok=True)
settings.chroma_dir.mkdir(parents=True, exist_ok=True)
