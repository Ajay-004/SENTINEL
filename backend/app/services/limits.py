import threading
import time
from collections import defaultdict, deque

from ..config import settings


class RateLimitExceeded(RuntimeError):
    pass


class GenerationBusy(RuntimeError):
    pass


_generation_slots = threading.BoundedSemaphore(settings.max_concurrent_generations)
_rate_lock = threading.Lock()
_requests: dict[str, deque[float]] = defaultdict(deque)


def check_rate(user_id: str) -> None:
    now = time.monotonic()
    window = 60.0
    limit = settings.ai_rate_limit_per_minute
    with _rate_lock:
        bucket = _requests[user_id]
        while bucket and now - bucket[0] > window:
            bucket.popleft()
        if len(bucket) >= limit:
            raise RateLimitExceeded(
                f"AI rate limit reached ({limit} requests per minute). Please wait and try again."
            )
        bucket.append(now)


def acquire_generation() -> None:
    if not _generation_slots.acquire(blocking=False):
        raise GenerationBusy(
            "The local AI model is busy with another answer. Please wait for it to finish."
        )


def release_generation() -> None:
    try:
        _generation_slots.release()
    except ValueError:
        pass
