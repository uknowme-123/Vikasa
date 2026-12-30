"""Dashboard summary, system-status, and alert endpoints."""

import asyncio
from datetime import datetime, timezone

from flask import Blueprint, request

from backend.app.routes.devices import device_alerts, device_snapshot
from backend.app.schemas.responses import ResponseEnvelope
from backend.app.schemas.sensor import SensorReadingResponse
from backend.app.services.storage import PaginationParams, StorageService
from backend.app.utils.errors import StorageError, VikasaError
from backend.app.utils.logging import get_correlation_id


STALE_AFTER_MINUTES = 10
UNSYNCED_FLAG = "device clock unsynced"
PLACEHOLDER_REFERENCE_FLAG = "white reference is a placeholder"  # keep in sync with frontend/src/types/sensor.ts

DRIFT_CORRECTED_FLAG = "empty-sensor drift corrected"  # keep in sync with frontend/src/types/sensor.ts


def walk_readings(storage: StorageService):
    """Yield every stored reading page by page, so nothing is cut off at the 1000-row page cap.
    shortcut: reads the whole dataset per call, move to per-plant aggregates when readings reach ~100k"""
    page, seen = 1, 0
    while True:
        batch, total = asyncio.run(storage.list_readings(PaginationParams(page=page, page_size=1000)))
        yield from batch
        seen += len(batch)
        if not batch or seen >= total:
            return
        page += 1


def latest_by_plant(storage: StorageService) -> dict[str, tuple[SensorReadingResponse, int]]:
    """Newest reading and reading count per plant."""
    latest: dict[str, tuple[SensorReadingResponse, int]] = {}
    for reading in walk_readings(storage):
        current = latest.get(reading.plant_id)
        newest = reading if current is None or reading.timestamp > current[0].timestamp else current[0]
        latest[reading.plant_id] = (newest, (current[1] if current else 0) + 1)
    return latest


def data_quality_alerts(latest: dict[str, tuple[SensorReadingResponse, int]], now: datetime) -> list[dict]:
    """Factual alerts about the data itself; no agronomic or health judgements."""
    alerts = []
    for plant_id, (reading, _count) in latest.items():
        stamp = reading.timestamp.isoformat()
        age_min = int((now - reading.timestamp).total_seconds() // 60)
        if age_min >= STALE_AFTER_MINUTES:
            alerts.append({
                "id": f"stale-{plant_id}", "severity": "warning", "plantId": plant_id, "timestamp": stamp,
                "title": "No recent reading",
                "detail": f"Last reading from {plant_id} was {age_min} min ago (threshold {STALE_AFTER_MINUTES} min). Check device power and Wi-Fi.",
            })
        if reading.notes and UNSYNCED_FLAG in reading.notes:
            alerts.append({
                "id": f"unsynced-{reading.reading_id}", "severity": "warning", "plantId": plant_id, "timestamp": stamp,
                "title": "Device clock not synced",
                "detail": "Latest reading was stamped with server receive time because the device had no NTP time.",
            })
        if reading.notes and PLACEHOLDER_REFERENCE_FLAG in reading.notes:
            alerts.append({
                "id": f"reference-{plant_id}", "severity": "warning", "plantId": plant_id, "timestamp": stamp,
                "title": "White reference not measured",
                "detail": f"{plant_id} reflectance uses a placeholder reference. Calibrate with a white card.",
            })
        if (reading.red_raw is not None or reading.nir_raw is not None) and reading.red_reflectance is None:
            alerts.append({
                "id": f"calibration-{plant_id}", "severity": "info", "plantId": plant_id, "timestamp": stamp,
                "title": "Calibration pending",
                "detail": f"{plant_id} has raw optical counts but no calibrated reflectance, so NDVI cannot be validated.",
            })
    severity_rank = {"critical": 0, "warning": 1, "info": 2}
    return sorted(alerts, key=lambda alert: (severity_rank[alert["severity"]], alert["plantId"]))


def register_operations_routes(storage: StorageService) -> Blueprint:
    """Register dashboard-facing endpoints for a storage service."""

    blueprint = Blueprint("operations", __name__, url_prefix="/api")

    @blueprint.route("/plants/summaries", methods=["GET"])
    def get_plant_summaries():
        """Summarize only plants represented by stored readings."""
        correlation_id = get_correlation_id() or request.headers.get("X-Correlation-ID")
        try:
            summaries = [
                {
                    "plant_id": plant_id,
                    "species": latest.species,
                    "latest_timestamp": latest.timestamp,
                    "health_label": latest.health_label,
                    "reading_count": count,
                }
                for plant_id, (latest, count) in latest_by_plant(storage).items()
            ]

            summaries.sort(
                key=lambda summary: summary["latest_timestamp"], reverse=True
            )
            response = ResponseEnvelope.success_response(
                summaries, request_id=correlation_id
            )
            return response.model_dump(mode="json"), 200
        except VikasaError:
            raise
        except Exception as error:
            raise StorageError(
                f"Failed to retrieve plant summaries: {error}"
            ) from error

    @blueprint.route("/system/status", methods=["GET"])
    def get_system_status():
        """Report backend/storage health without claiming device connectivity."""
        correlation_id = get_correlation_id() or request.headers.get("X-Correlation-ID")
        try:
            stats = asyncio.run(storage.health_check())
            devices = device_snapshot(datetime.now(timezone.utc))
            status = {
                "api": "connected" if stats.is_healthy else "disconnected",
                "storage_backend": stats.backend_type,
                "storage_healthy": stats.is_healthy,
                # From device heartbeats; unknown until one has checked in since the API started.
                "esp32": "unknown" if not devices else "connected" if any(d["online"] for d in devices) else "disconnected",
                "last_sync": max((d["last_seen"] for d in devices), default=None),
                "devices": devices,
            }
            response = ResponseEnvelope.success_response(
                status, request_id=correlation_id
            )
            return response.model_dump(mode="json"), 200
        except VikasaError:
            raise
        except Exception as error:
            raise StorageError(
                f"Failed to retrieve system status: {error}"
            ) from error

    @blueprint.route("/alerts", methods=["GET"])
    def get_alerts():
        """Data-quality alerts derived from stored readings."""
        correlation_id = get_correlation_id() or request.headers.get("X-Correlation-ID")
        try:
            now = datetime.now(timezone.utc)
            alerts = device_alerts(now) + data_quality_alerts(latest_by_plant(storage), now)
        except VikasaError:
            raise
        except Exception as error:
            raise StorageError(f"Failed to evaluate alerts: {error}") from error
        response = ResponseEnvelope.success_response(
            {"alerts": alerts, "total": len(alerts), "generated": True},
            request_id=correlation_id,
        )
        return response.model_dump(mode="json"), 200

    return blueprint
