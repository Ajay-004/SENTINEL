"""Async PyMongo client for new backend features.

The existing application routes use the synchronous compatibility shim in
``app.mongo`` so the current frontend API contracts keep working unchanged.
New async endpoints (``/api/chats`` and ``/api/system/status``) use this
``AsyncMongoClient`` directly. Both clients point at the same local MongoDB
Community database and collections.
"""

import asyncio
from typing import Optional

from pymongo import ASCENDING, DESCENDING, AsyncMongoClient

from .config import settings

_lock = asyncio.Lock()
_client: Optional[AsyncMongoClient] = None
_database = None
_indexes_ready = False


async def get_client() -> AsyncMongoClient:
    global _client
    if _client is not None:
        return _client
    async with _lock:
        if _client is None:
            _client = AsyncMongoClient(
                settings.mongodb_uri,
                tz_aware=True,
                serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
            )
    return _client


async def _ensure_indexes(db) -> None:
    await db[settings.chat_collection].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    await db[settings.chat_collection].create_index(
        [("conversation_id", ASCENDING), ("created_at", ASCENDING)]
    )
    await db[settings.chat_collection].create_index([("message_id", ASCENDING)])
    await db["documents"].create_index([("uploaded_by", ASCENDING)])
    await db["documents"].create_index([("document_id", ASCENDING)])
    await db["audit_logs"].create_index([("user_id", ASCENDING), ("timestamp", DESCENDING)])
    await db["audit_logs"].create_index([("document_id", ASCENDING)])
    await db["audit_logs"].create_index([("timestamp", DESCENDING)])


async def get_database():
    global _database, _indexes_ready
    if _database is not None:
        if not _indexes_ready:
            await _ensure_indexes(_database)
            _indexes_ready = True
        return _database
    client = await get_client()
    async with _lock:
        if _database is None:
            _database = client[settings.mongodb_db]
            await _ensure_indexes(_database)
            _indexes_ready = True
    return _database


async def ensure_ready() -> bool:
    try:
        await get_database()
        return True
    except Exception:
        return False


async def ping() -> bool:
    try:
        client = await get_client()
        await client.admin.command("ping")
        return True
    except Exception:
        return False


async def close() -> None:
    global _client, _database, _indexes_ready
    if _client is not None:
        await _client.close()
    _client = None
    _database = None
    _indexes_ready = False
