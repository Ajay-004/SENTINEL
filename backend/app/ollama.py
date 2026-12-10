"""Thin HTTP client for a local Ollama server.

Gemma 3 1B is a chat/generation model and cannot produce embeddings, so
retrieval embeddings use a separate Ollama embedding model (by default
``nomic-embed-text``). Both models are served by the same local Ollama runtime.
"""

import json
import time

import requests

from .config import settings


class OllamaError(RuntimeError):
    pass


def _url(path: str) -> str:
    return f"{settings.ollama_base_url.rstrip('/')}{path}"


def _generation_options() -> dict:
    options = {
        "temperature": 0.1,
        "top_p": 0.85,
        "repeat_penalty": 1.1,
        "num_ctx": settings.ollama_num_ctx,
        "num_predict": settings.ollama_num_predict,
    }
    if settings.ollama_num_thread > 0:
        options["num_thread"] = settings.ollama_num_thread
    return options


def warm() -> bool:
    """Load the generation model into memory and keep it resident.

    Uses the same context size as real requests so Ollama does not reload the
    model on the first user question.
    """
    options = _generation_options()
    options["num_predict"] = 1
    try:
        _post(
            "/api/chat",
            {
                "model": settings.llm_model,
                "stream": False,
                "keep_alive": settings.ollama_keep_alive,
                "messages": [{"role": "user", "content": "ok"}],
                "options": options,
            },
            timeout=180,
        )
        return True
    except Exception:
        return False


def _post(path: str, payload: dict, timeout: int | None = None) -> dict:
    last_error: Exception | None = None
    for attempt in range(2):
        try:
            response = requests.post(_url(path), json=payload, timeout=timeout or settings.ollama_timeout)
            if response.status_code >= 400:
                raise OllamaError(f"Ollama returned HTTP {response.status_code}: {response.text[:300]}")
            return response.json()
        except OllamaError as error:
            last_error = error
            break
        except Exception as error:
            last_error = error
            time.sleep(1.0 * (attempt + 1))
    raise OllamaError(
        f"Could not reach Ollama at {settings.ollama_base_url}. "
        f"Install and start Ollama, then run 'ollama pull {settings.llm_model}' and "
        f"'ollama pull {settings.ollama_embed_model}'. Details: {last_error}"
    )


def embed_texts(texts: list[str], model: str | None = None) -> list[list[float]]:
    embed_model = (model or settings.ollama_embed_model).strip()
    cleaned = [text if text and text.strip() else " " for text in texts]
    if not cleaned:
        return []

    try:
        data = _post("/api/embed", {"model": embed_model, "input": cleaned})
        embeddings = data.get("embeddings")
        if isinstance(embeddings, list) and len(embeddings) == len(cleaned):
            return embeddings
    except OllamaError:
        pass

    vectors: list[list[float]] = []
    for text in cleaned:
        data = _post("/api/embeddings", {"model": embed_model, "prompt": text})
        embedding = data.get("embedding")
        if not embedding:
            raise OllamaError(f"Ollama embedding model '{embed_model}' returned no vector.")
        vectors.append(embedding)
    return vectors


def chat(system: str, prompt: str) -> str:
    data = _post(
        "/api/chat",
        {
            "model": settings.llm_model,
            "stream": False,
            "keep_alive": settings.ollama_keep_alive,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": prompt},
            ],
            "options": _generation_options(),
        },
    )
    content = ((data.get("message") or {}).get("content") or "").strip()
    if not content:
        raise OllamaError("Ollama returned an empty answer.")
    return content


def chat_stream(system: str, prompt: str):
    """Yield generated text chunks from Ollama's streaming chat API."""
    payload = {
        "model": settings.llm_model,
        "stream": True,
        "keep_alive": settings.ollama_keep_alive,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt},
        ],
        "options": _generation_options(),
    }
    try:
        response = requests.post(
            _url("/api/chat"),
            json=payload,
            stream=True,
            timeout=(10, settings.stream_timeout),
        )
        response.raise_for_status()
    except Exception as error:
        raise OllamaError(
            f"Could not start Ollama streaming at {settings.ollama_base_url}. Details: {error}"
        ) from error

    try:
        for raw_line in response.iter_lines(decode_unicode=True):
            if not raw_line:
                continue
            try:
                data = json.loads(raw_line)
            except ValueError:
                continue
            if data.get("error"):
                raise OllamaError(str(data["error"]))
            content = ((data.get("message") or {}).get("content") or "")
            if content:
                yield content
            if data.get("done"):
                break
    except OllamaError:
        raise
    except Exception as error:
        raise OllamaError(f"Ollama streaming failed: {error}") from error
    finally:
        response.close()


def _model_present(models: list[str], wanted: str) -> bool:
    def normalize(name: str) -> str:
        return name.split("@", 1)[0].removesuffix(":latest")

    target = normalize(wanted)
    return any(normalize(name) == target for name in models)


def health() -> dict:
    embedding_backend = (settings.embedding_backend or "").strip().lower()
    embedding_model = (
        settings.ollama_embed_model
        if embedding_backend == "ollama"
        else settings.embedding_model
    )
    details = {
        "baseUrl": settings.ollama_base_url,
        "llmModel": settings.llm_model,
        "embeddingBackend": embedding_backend or "sentence-transformers",
        "embeddingModel": embedding_model,
        "ollamaEmbedModel": settings.ollama_embed_model,
    }
    try:
        response = requests.get(_url("/api/tags"), timeout=5)
        response.raise_for_status()
        models = [item.get("name") for item in (response.json().get("models") or []) if item.get("name")]
        return {
            "available": True,
            "models": models,
            "llmReady": _model_present(models, settings.llm_model),
            "embeddingReady": (
                _model_present(models, settings.ollama_embed_model)
                if embedding_backend == "ollama"
                else True
            ),
            **details,
        }
    except Exception as error:
        return {"available": False, "error": str(error)[:200], **details}
