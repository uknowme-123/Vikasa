"""Prove the Supabase project in .env works: save, read back, reject a duplicate, delete the test row.

Usage: python scripts/check_supabase.py
"""

import asyncio
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.config import config
from backend.app.schemas.sensor import SensorReadingCreate
from backend.app.services.supabase_storage import SupabaseStorage
from backend.app.utils.errors import DuplicateError, StorageError


async def check() -> None:
    storage = SupabaseStorage(url=config.supabase_url, key=config.supabase_service_role_key,
                              timeout=config.supabase_timeout_seconds)
    await storage.initialize()
    now = datetime.now(timezone.utc)
    reading = SensorReadingCreate(
        reading_id=f'CHECK-{now:%Y%m%d%H%M%S%f}', plant_id='CHECK', session_id='CHECK', operator_id='CHECK',
        timestamp=now, notes='Connection check, safe to delete')
    try:
        await storage.create_reading(reading)
        print('OK  saved a test reading')
        if await storage.get_reading(reading.reading_id) is None:
            raise StorageError('the saved reading could not be read back')
        print('OK  read it back')
        try:
            await storage.create_reading(reading)
        except DuplicateError:
            print('OK  duplicate refused')
        else:
            raise StorageError('a duplicate reading was accepted')
    finally:
        storage._client.table('readings').delete().eq('reading_id', reading.reading_id).execute()
    print(f'OK  test row deleted; {await storage.count_readings()} readings stored')


try:
    asyncio.run(check())
except Exception as error:
    cause = error.__cause__ or error
    raise SystemExit(f'FAILED: {error} ({getattr(cause, "message", None) or type(cause).__name__})')
print('Supabase works. Set STORAGE_BACKEND=supabase in .env and restart start.bat.')
