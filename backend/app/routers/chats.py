from typing import Optional

from fastapi import APIRouter, Depends, Query

from ..async_mongo import get_database
from ..config import settings
from ..security import CurrentUser, get_current_user
from ..services.chat_history import serialize_chat

router = APIRouter(prefix="/api/chats", tags=["chats"])


def _serialize_many(documents: list[dict]) -> list[dict]:
    return [serialize_chat(str(item.pop("_id")), item) for item in documents]


@router.get("")
async def list_chats(
    limit: int = Query(50, ge=1, le=200),
    conversation_id: Optional[str] = Query(None, alias="conversationId"),
    conversation_id_snake: Optional[str] = Query(None, alias="conversation_id"),
    user: CurrentUser = Depends(get_current_user),
):
    db = await get_database()
    query = {"user_id": user.uid}
    selected_conversation = conversation_id or conversation_id_snake
    if selected_conversation:
        query["conversation_id"] = selected_conversation
    cursor = (
        db[settings.chat_collection]
        .find(query)
        .sort("created_at", -1)
        .limit(limit)
    )
    documents = await cursor.to_list(length=limit)
    return _serialize_many(documents)


@router.get("/{conversation_id}")
async def list_conversation_chats(
    conversation_id: str,
    limit: int = Query(200, ge=1, le=500),
    user: CurrentUser = Depends(get_current_user),
):
    db = await get_database()
    cursor = (
        db[settings.chat_collection]
        .find({"user_id": user.uid, "conversation_id": conversation_id})
        .sort("created_at", 1)
        .limit(limit)
    )
    documents = await cursor.to_list(length=limit)
    return _serialize_many(documents)


@router.delete("/{conversation_id}")
async def delete_conversation_chats(
    conversation_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    db = await get_database()
    result = await db[settings.chat_collection].delete_many(
        {"user_id": user.uid, "conversation_id": conversation_id}
    )
    return {"conversationId": conversation_id, "deleted": int(result.deleted_count)}
