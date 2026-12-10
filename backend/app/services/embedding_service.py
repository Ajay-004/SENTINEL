"""Local embedding backends used by the Chroma vector store.

The default backend is ``sentence-transformers`` with
``paraphrase-multilingual-MiniLM-L12-v2`` because it is CPU friendly, small
enough for an 8 GB machine, and supports English plus Tamil retrieval.

An ``ollama`` backend remains available as a lightweight fallback for machines
that already run Ollama and do not want to install PyTorch.
"""

import importlib.util
import inspect
import os
import threading
from typing import Optional

from ..config import settings

os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")


class EmbeddingError(RuntimeError):
    pass


_lock = threading.RLock()
_model = None
_model_error: Optional[str] = None

_SENTENCE_TRANSFORMERS_ALIASES = {"sentence-transformers", "sentence_transformers", "st"}


def _clean(texts: list[str]) -> list[str]:
    return [text if text and text.strip() else " " for text in texts]


def _backend() -> str:
    return (settings.embedding_backend or "sentence-transformers").strip().lower()


def effective_model() -> str:
    if _backend() == "ollama":
        return settings.ollama_embed_model
    return settings.embedding_model


def _load_sentence_model():
    global _model, _model_error
    if _model is not None:
        return _model
    with _lock:
        if _model is not None:
            return _model
        if importlib.util.find_spec("sentence_transformers") is None:
            _model_error = (
                "sentence-transformers is not installed. Run 'pip install -r requirements.txt' "
                "or set EMBEDDING_BACKEND=ollama."
            )
            raise EmbeddingError(_model_error)
        try:
            from sentence_transformers import SentenceTransformer

            tokenizer_option = "processor_kwargs" if (
                "processor_kwargs" in inspect.signature(SentenceTransformer.__init__).parameters
            ) else "tokenizer_kwargs"
            _model = SentenceTransformer(
                settings.embedding_model,
                device=settings.embedding_device,
                model_kwargs={"low_cpu_mem_usage": True},
                **{tokenizer_option: {"use_fast": False}},
            )
            _model_error = None
        except Exception as error:
            _model_error = f"Could not load embedding model '{settings.embedding_model}': {error}"
            raise EmbeddingError(_model_error) from error
    return _model


def embed_texts(texts: list[str]) -> list[list[float]]:
    cleaned = _clean(texts)
    if not cleaned:
        return []

    backend = _backend()
    if backend == "ollama":
        from .. import ollama

        return ollama.embed_texts(cleaned, model=settings.ollama_embed_model)
    if backend not in _SENTENCE_TRANSFORMERS_ALIASES:
        raise EmbeddingError(
            f"Unsupported EMBEDDING_BACKEND='{settings.embedding_backend}'. "
            "Use 'sentence-transformers' or 'ollama'."
        )

    model = _load_sentence_model()
    try:
        vectors = model.encode(
            cleaned,
            batch_size=settings.embedding_batch_size,
            normalize_embeddings=True,
            show_progress_bar=False,
            convert_to_numpy=True,
        )
    except Exception as error:
        raise EmbeddingError(f"Local embedding generation failed: {error}") from error
    return [[float(value) for value in vector] for vector in vectors]


def embed_query(text: str) -> list[float]:
    vectors = embed_texts([text])
    return vectors[0] if vectors else []


def warm() -> bool:
    """Load the embedding model ahead of the first user question."""
    try:
        if _backend() == "ollama":
            from .. import ollama

            ollama.embed_texts(["warmup"], model=settings.ollama_embed_model)
            return True
        _load_sentence_model()
        _model.encode(
            ["warmup"],
            batch_size=1,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        return True
    except Exception:
        return False


def status() -> dict:
    backend = _backend()
    details = {
        "backend": backend,
        "model": effective_model(),
        "device": settings.embedding_device if backend != "ollama" else "ollama",
        "batchSize": settings.embedding_batch_size,
    }
    if backend == "ollama":
        return {"available": True, "loaded": False, "note": "Embeddings are served by Ollama.", **details}
    if backend not in _SENTENCE_TRANSFORMERS_ALIASES:
        return {"available": False, "loaded": False, "error": "Unsupported embedding backend.", **details}
    return {
        "available": importlib.util.find_spec("sentence_transformers") is not None,
        "loaded": _model is not None,
        "error": _model_error,
        **details,
    }
