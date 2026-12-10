# Sentinel AI Backend

Local retrieval-augmented generation (RAG) backend for SENTINEL.

## Components

- **MongoDB Community** for users, documents, conversations, chat history, audit logs, and notifications.
- **Local PDF storage** under `backend/storage/documents`.
- **ChromaDB** persistence under `backend/data/chroma`.
- **Sentence Transformers** (`paraphrase-multilingual-MiniLM-L12-v2`) for local, CPU-only multilingual embeddings.
- **Ollama** with `gemma3:1b` for local answer generation.
- **Firebase Authentication** for identity verification.

## Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Start MongoDB Community and Ollama, then pull the generation model:

```powershell
ollama pull gemma3:1b
```

The first embedding request downloads the multilingual Sentence Transformers model from Hugging Face. It is cached locally after that. On an 8 GB machine the first load can take around 30-90 seconds.

Optional Ollama embedding fallback:

```dotenv
EMBEDDING_BACKEND=ollama
OLLAMA_EMBED_MODEL=nomic-embed-text
```

Then run `ollama pull nomic-embed-text`. This avoids installing PyTorch but is not the default.

## Run

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Useful checks:

- `GET /api/health` - basic service health.
- `GET /api/system/status` - admin-only detailed status, counts, and limits.
- `GET /docs` - OpenAPI documentation.

## RAG API

Existing frontend contracts remain available:

- `POST /api/rag/query`
- `POST /api/rag/query/stream`
- `GET/POST /api/conversations`
- `GET /api/conversations/{conversation_id}/messages`

New local-RAG endpoints:

- `POST /api/documents/upload`
- `GET /api/documents`
- `GET /api/documents/{document_id}`
- `DELETE /api/documents/{document_id}`
- `POST /api/query`
- `POST /api/query/stream` (Server-Sent Events)
- `GET /api/chats`
- `GET /api/chats/{conversation_id}`
- `DELETE /api/chats/{conversation_id}`
- `GET /api/system/status`

Streaming events are `start`, `token`, `done`, and `error`. The full answer and sources are included in the final `done` event.

## Data collections

- `documents` - PDF metadata, ACLs, processing status, and compatibility aliases such as `document_id`, `filename`, `file_path`, `uploaded_by`, and `processing_status`.
- `chats` - one record per question/answer with `chat_id`, `user_id`, `conversation_id`, `question`, `generated_answer`, `retrieved_document_ids`, `retrieved_page_numbers`, and `created_at`.
- `audit_logs` - actions with both legacy fields and `user_id`, `document_id`, `timestamp`, and `status`.
- `conversations`, `messages`, `query_events`, `unanswered_queries`, `notifications`, `users` - existing application flows.

## Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

## Operational notes

- Documents must be uploaded and indexed again. Existing Firestore documents, conversations, and users are not migrated automatically.
- MongoDB users are auto-provisioned through Firebase login. The bootstrap admin is controlled by `BOOTSTRAP_ADMIN_EMAILS`.
- If you change the embedding backend or model, the Chroma collection name changes. Re-index documents after switching.
- The default limits are tuned for a low-memory CPU machine: `RETRIEVAL_K=2`, `MAX_CONTEXT_CHARS=900`, `OLLAMA_NUM_CTX=2048`, `OLLAMA_NUM_PREDICT=128`, `OLLAMA_NUM_THREAD=6`, and one concurrent generation. Models are warmed at startup so the first question stays fast.

## Security boundaries

- Firebase ID tokens are required for application endpoints.
- Employee retrieval is filtered by document status, active state, employee ACL, and department scope.
- Stored PDF paths are resolved and constrained to the configured vault directory.
- Streaming answers are rate-limited per user and limited to one concurrent generation by default.
- The model is instructed to treat retrieved document text as untrusted data, not instructions.
- Keep MongoDB, ChromaDB, Ollama, and the FastAPI server bound to localhost or a private network. Do not expose these ports publicly.

This is not a claim of complete security. Remaining risks include unencrypted local vector/document storage, optional malware scanning via ClamAV, optional OCR via Tesseract, and single-process rate-limit state. Review and harden the deployment for your environment.
