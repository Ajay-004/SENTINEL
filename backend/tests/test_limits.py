import threading

import pytest

from app.config import settings
from app.services import limits


def setup_function():
    limits._requests.clear()


def test_rate_limit_rejects_after_configured_number(monkeypatch):
    monkeypatch.setattr(settings, "ai_rate_limit_per_minute", 2)
    limits.check_rate("user-1")
    limits.check_rate("user-1")
    with pytest.raises(limits.RateLimitExceeded):
        limits.check_rate("user-1")


def test_rate_limit_is_per_user(monkeypatch):
    monkeypatch.setattr(settings, "ai_rate_limit_per_minute", 1)
    limits.check_rate("user-1")
    limits.check_rate("user-2")
    with pytest.raises(limits.RateLimitExceeded):
        limits.check_rate("user-1")


def test_generation_slot_reports_busy(monkeypatch):
    monkeypatch.setattr(limits, "_generation_slots", threading.BoundedSemaphore(1))
    limits.acquire_generation()
    try:
        with pytest.raises(limits.GenerationBusy):
            limits.acquire_generation()
    finally:
        limits.release_generation()
