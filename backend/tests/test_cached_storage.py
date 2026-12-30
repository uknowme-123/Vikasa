"""CachedStorage: rows survive a restart, reads never touch the store, failed writes are not shown."""

import asyncio
from unittest.mock import AsyncMock

import pytest

from backend.app.services.cached_storage import CachedStorage
from backend.app.services.storage import PaginationParams
from backend.app.services.supabase_storage import SupabaseStorage
from backend.app.utils.errors import DuplicateError, StorageError
from backend.tests.test_supabase_storage import FakeSupabaseClient


def started(client):
    storage = CachedStorage(SupabaseStorage(client=client))
    asyncio.run(storage.initialize())
    return storage


def test_rows_survive_restart_across_pages(sample_reading_create):
    client = FakeSupabaseClient()
    storage = started(client)
    for i in range(1001):  # one more than a page
        asyncio.run(storage.create_reading(sample_reading_create.model_copy(update={"reading_id": f"R-{i}"})))
    assert asyncio.run(started(client).count_readings()) == 1001


def test_reads_do_not_reach_the_store(sample_reading_create):
    storage = started(FakeSupabaseClient())
    asyncio.run(storage.create_reading(sample_reading_create))
    storage._store.list_readings = storage._store.get_latest_reading = AsyncMock(side_effect=AssertionError)
    assert asyncio.run(storage.list_readings(PaginationParams()))[1] == 1
    assert asyncio.run(storage.get_latest_reading()).reading_id == sample_reading_create.reading_id


def test_failed_and_duplicate_writes_are_not_cached(sample_reading_create):
    storage = started(FakeSupabaseClient())
    asyncio.run(storage.create_reading(sample_reading_create))
    with pytest.raises(DuplicateError):
        asyncio.run(storage.create_reading(sample_reading_create))
    storage._store.create_reading = AsyncMock(side_effect=StorageError("down"))
    with pytest.raises(StorageError):
        asyncio.run(storage.create_reading(sample_reading_create.model_copy(update={"reading_id": "R-2"})))
    assert asyncio.run(storage.count_readings()) == 1
