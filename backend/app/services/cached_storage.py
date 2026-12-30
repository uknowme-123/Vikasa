"""Write-through cache: writes go to the wrapped store first, reads come from memory.

The dashboard refetches up to 1000 rows every 2 s, which would exhaust a hosted database's free data
transfer within hours.
shortcut: assumes this process is the only writer (already required, see routes/devices.py), so rows edited
in the database show up after a restart; read through to the store if a second writer appears.
"""

import threading
from typing import Optional

from backend.app.schemas.sensor import SensorReadingCreate, SensorReadingResponse
from backend.app.services.memory_storage import InMemoryStorage
from backend.app.services.storage import PaginationParams, StorageService, StorageStats


class CachedStorage(StorageService):
    """Serves reads for ``store`` from a copy loaded at startup."""

    def __init__(self, store: StorageService):
        self._store = store
        self._cache = InMemoryStorage()
        self._lock = threading.Lock()
        self._initialized = False

    async def initialize(self) -> None:
        with self._lock:  # request threads can race here; loading twice would drop newer rows
            if self._initialized:
                return
            await self._store.initialize()
            await self._cache.initialize()
            page, seen = 1, 0
            while True:
                rows, total = await self._store.list_readings(PaginationParams(page=page, page_size=1000))
                self._cache.add(rows)
                seen += len(rows)
                if not rows or seen >= total:
                    break
                page += 1
            self._initialized = True

    async def close(self) -> None:
        self._initialized = False
        await self._cache.close()
        await self._store.close()

    async def health_check(self) -> StorageStats:
        return await self._store.health_check()

    async def create_reading(self, reading: SensorReadingCreate) -> SensorReadingResponse:
        stored = await self._store.create_reading(reading)
        self._cache.add([stored])
        return stored

    async def get_reading(self, reading_id: str) -> Optional[SensorReadingResponse]:
        return await self._cache.get_reading(reading_id)

    async def get_latest_reading(self, plant_id: Optional[str] = None) -> Optional[SensorReadingResponse]:
        return await self._cache.get_latest_reading(plant_id)

    async def list_readings(self, params: PaginationParams) -> tuple[list[SensorReadingResponse], int]:
        return await self._cache.list_readings(params)

    async def count_readings(self) -> int:
        return await self._cache.count_readings()
