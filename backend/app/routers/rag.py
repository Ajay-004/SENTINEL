import json
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse

from .. import ollama
from ..firebase import get_db
from ..schemas import QueryRequest, QueryResponse
from ..security import CurrentUser, get_current_user
from ..services import audit, chat_history, limits, rag_service
from ..services.rag_service import SYSTEM_INSTRUCTION, RAGResult, UNAVAILABLE_MESSAGE

router = APIRouter(prefix="/api/rag", tags=["rag"])
query_router = APIRouter(prefix="/api", tags=["rag"])

_SSE_HEADERS = {
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _check_limits(user: CurrentUser) -> None:
    try:
        limits.check_rate(user.uid)
    except limits.RateLimitExceeded as error:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(error),
            headers={"Retry-After": "60"},
        )


def _conversation(db, payload: QueryRequest, user: CurrentUser):
    if payload.conversationId:
        ref = db.collection("conversations").document(payload.conversationId)
        snap = ref.get()
        if not snap.exists:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
        data = snap.to_dict() or {}
        if data.get("ownerId") != user.uid:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You cannot access this conversation.",
            )
        return ref, ref.id

    ref = db.collection("conversations").document()
    ref.set(
        {
            "ownerId": user.uid,
            "ownerName": user.name,
            "title": payload.question.strip()[:80],
            "createdAt": _now(),
            "updatedAt": _now(),
            "messageCount": 0,
            "lastMessage": "",
        }
    )
    return ref, ref.id


def _persist_exchange(
    db,
    user: CurrentUser,
    conversation_id: str,
    conversation_ref,
    question: str,
    result: RAGResult,
) -> str:
    db.collection("messages").add(
        {
            "conversationId": conversation_id,
            "ownerId": user.uid,
            "role": "user",
            "text": question.strip(),
            "createdAt": _now(),
        }
    )
    message_ref = db.collection("messages").document()
    message_ref.set(
        {
            "conversationId": conversation_id,
            "ownerId": user.uid,
            "role": "assistant",
            "text": result.answer,
            "sources": result.sources,
            "answered": result.answered,
            "topScore": result.top_score,
            "responseTimeMs": result.response_time_ms,
            "createdAt": _now(),
        }
    )
    message_id = message_ref.id

    conversation_snap = conversation_ref.get()
    conversation_data = (conversation_snap.to_dict() or {}) if conversation_snap.exists else {}
    conversation_ref.update(
        {
            "updatedAt": _now(),
            "lastMessage": result.answer[:160],
            "messageCount": int(conversation_data.get("messageCount") or 0) + 2,
        }
    )

    rag_service.create_query_event(db, user, question, result, conversation_id)
    chat_history.record_chat(
        db,
        user,
        conversation_id,
        question,
        result.answer,
        result.sources,
        result.answered,
        result.response_time_ms,
        message_id,
    )

    if not result.answered:
        unanswered_ref = db.collection("unanswered_queries").document(message_id)
        unanswered_ref.set(
            {
                "question": question.strip(),
                "userId": user.uid,
                "userEmail": user.email,
                "userName": user.name,
                "department": user.department,
                "conversationId": conversation_id,
                "messageId": message_id,
                "sources": result.sources,
                "topScore": result.top_score,
                "responseTimeMs": result.response_time_ms,
                "status": "open",
                "notified": True,
                "notifiedAt": _now(),
                "createdAt": _now(),
            }
        )
        audit.notify_admins(
            db,
            "Unanswered employee question",
            f"{user.name or user.email}: {question.strip()[:180]}",
            "/admin/insights",
            message_id,
            {"userId": user.uid, "department": user.department},
        )
    return message_id


def _answer(payload: QueryRequest, user: CurrentUser) -> QueryResponse:
    _check_limits(user)
    try:
        limits.acquire_generation()
    except limits.GenerationBusy as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error))

    db = get_db()
    try:
        conversation_ref, conversation_id = _conversation(db, payload, user)
        started = time.perf_counter()
        try:
            result = rag_service.answer_question(db, user, payload.question, payload.documentId)
        except Exception:
            elapsed = int((time.perf_counter() - started) * 1000)
            result = RAGResult(UNAVAILABLE_MESSAGE, False, [], 0.0, 0, elapsed)
        message_id = _persist_exchange(
            db, user, conversation_id, conversation_ref, payload.question, result
        )
    finally:
        limits.release_generation()

    return QueryResponse(
        answer=result.answer,
        answered=result.answered,
        sources=result.sources,
        conversationId=conversation_id,
        messageId=message_id,
        responseTimeMs=result.response_time_ms,
    )


@router.post("/query", response_model=QueryResponse)
def query_knowledge(payload: QueryRequest, user: CurrentUser = Depends(get_current_user)):
    return _answer(payload, user)


@query_router.post("/query", response_model=QueryResponse)
def query_knowledge_alias(payload: QueryRequest, user: CurrentUser = Depends(get_current_user)):
    return _answer(payload, user)


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _stream_answer(
    db,
    user: CurrentUser,
    payload: QueryRequest,
    conversation_ref,
    conversation_id: str,
):
    started = time.perf_counter()
    slot_acquired = False
    try:
        try:
            limits.acquire_generation()
            slot_acquired = True
        except limits.GenerationBusy as error:
            yield _sse("error", {"message": str(error), "conversationId": conversation_id})
            return

        retrieval = rag_service.retrieve_context(db, user, payload.question, payload.documentId)
        if not retrieval.usable:
            elapsed = int((time.perf_counter() - started) * 1000)
            result = RAGResult(
                UNAVAILABLE_MESSAGE,
                False,
                [],
                retrieval.top_score,
                retrieval.retrieval_count,
                elapsed,
            )
            message_id = _persist_exchange(
                db, user, conversation_id, conversation_ref, payload.question, result
            )
            yield _sse("token", {"content": UNAVAILABLE_MESSAGE})
            yield _sse(
                "done",
                {
                    "answer": UNAVAILABLE_MESSAGE,
                    "answered": False,
                    "sources": [],
                    "conversationId": conversation_id,
                    "messageId": message_id,
                    "responseTimeMs": elapsed,
                },
            )
            return

        yield _sse(
            "start",
            {
                "conversationId": conversation_id,
                "sources": retrieval.sources,
            },
        )

        marker = "INSUFFICIENT_CONTEXT"
        parts: list[str] = []
        buffer = ""
        emitted = False
        insufficient = False

        try:
            for token in ollama.chat_stream(SYSTEM_INSTRUCTION, retrieval.prompt):
                parts.append(token)
                if emitted:
                    yield _sse("token", {"content": token})
                    continue
                buffer += token
                upper = buffer.strip().upper()
                if upper and marker.startswith(upper) and len(upper) < len(marker):
                    continue
                if marker in upper:
                    insufficient = True
                    break
                emitted = True
                yield _sse("token", {"content": buffer})
                buffer = ""
        except Exception as error:
            yield _sse("error", {"message": f"AI streaming failed: {error}", "conversationId": conversation_id})
            return

        if not emitted and buffer:
            upper = buffer.strip().upper()
            if marker in upper or (upper and marker.startswith(upper)):
                insufficient = True
            else:
                emitted = True
                yield _sse("token", {"content": buffer})

        elapsed = int((time.perf_counter() - started) * 1000)
        answer = "".join(parts).strip()
        if insufficient or not answer:
            result = RAGResult(
                UNAVAILABLE_MESSAGE,
                False,
                [],
                retrieval.top_score,
                retrieval.retrieval_count,
                elapsed,
            )
            if not insufficient:
                yield _sse("token", {"content": UNAVAILABLE_MESSAGE})
        else:
            result = RAGResult(
                answer,
                True,
                retrieval.sources,
                retrieval.top_score,
                retrieval.retrieval_count,
                elapsed,
            )

        message_id = _persist_exchange(
            db, user, conversation_id, conversation_ref, payload.question, result
        )
        yield _sse(
            "done",
            {
                "answer": result.answer,
                "answered": result.answered,
                "sources": result.sources,
                "conversationId": conversation_id,
                "messageId": message_id,
                "responseTimeMs": result.response_time_ms,
            },
        )
    finally:
        if slot_acquired:
            limits.release_generation()


def _stream(payload: QueryRequest, user: CurrentUser) -> StreamingResponse:
    _check_limits(user)
    db = get_db()
    conversation_ref, conversation_id = _conversation(db, payload, user)
    return StreamingResponse(
        _stream_answer(db, user, payload, conversation_ref, conversation_id),
        media_type="text/event-stream",
        headers=_SSE_HEADERS,
    )


@router.post("/query/stream")
def query_stream(payload: QueryRequest, user: CurrentUser = Depends(get_current_user)):
    return _stream(payload, user)


@query_router.post("/query/stream")
def query_stream_alias(payload: QueryRequest, user: CurrentUser = Depends(get_current_user)):
    return _stream(payload, user)
