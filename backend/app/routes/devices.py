"""Device heartbeats and commands (ESP32 check-in every HEARTBEAT_SECONDS)."""

import threading
from datetime import datetime, timedelta, timezone

from flask import Blueprint, request

from backend.app.routes.sensor_data import require_ingest_key
from backend.app.schemas.responses import ResponseEnvelope
from backend.app.utils.errors import ValidationError
from backend.app.utils.logging import get_correlation_id

OFFLINE_AFTER = timedelta(minutes=3)  # three missed 60 s heartbeats
COMMANDS = {"calibrate"}
# Fields copied from the firmware status JSON; anything else is dropped.
REPORTED_FIELDS = (
    "firmware_version", "wifi_rssi", "timestamp_synced", "consecutive_failures",
    "hardware_initialized", "development_mode", "optical_calibrated",
    "red_reference", "nir_reference", "calibration_error",
)

# shortcut: device state lives in process memory, so run gunicorn with one worker (-w 1);
# move it to the storage backend if the API ever needs several workers.
_lock = threading.Lock()
_devices: dict[str, dict] = {}
_pending: dict[str, str] = {}
# Handed to the device but not yet answered: its next heartbeat carries the result and clears this.
_delivered: dict[str, str] = {}


def device_snapshot(now: datetime) -> list[dict]:
    with _lock:
        return [
            {**state, "plant_id": plant_id, "online": now - state["last_seen"] < OFFLINE_AFTER,
             "last_seen": state["last_seen"].isoformat(),
             "pending_command": _pending.get(plant_id) or _delivered.get(plant_id)}
            for plant_id, state in sorted(_devices.items())
        ]


def device_alerts(now: datetime) -> list[dict]:
    return [
        {"id": f"offline-{d['plant_id']}", "severity": "warning", "plantId": d["plant_id"],
         "timestamp": d["last_seen"], "title": "Device offline",
         "detail": f"The ESP32 for {d['plant_id']} has not checked in since {d['last_seen']}. Check power and Wi-Fi."}
        for d in device_snapshot(now) if not d["online"]
    ]


def reset_devices() -> None:
    """For tests."""
    with _lock:
        _devices.clear()
        _pending.clear()
        _delivered.clear()


def register_device_routes() -> Blueprint:
    blueprint = Blueprint("devices", __name__, url_prefix="/api/devices")

    @blueprint.route("/heartbeat", methods=["POST"])
    def heartbeat():
        require_ingest_key()
        body = request.get_json(silent=True)
        plant_id = body.get("plant_id") if isinstance(body, dict) else None
        if not isinstance(plant_id, str) or not 0 < len(plant_id) <= 64:
            raise ValidationError("Heartbeat needs a plant_id string")
        state = {key: body[key] for key in REPORTED_FIELDS if key in body}
        state["last_seen"] = datetime.now(timezone.utc)
        with _lock:
            _devices[plant_id] = state
            _delivered.pop(plant_id, None)
            command = _pending.pop(plant_id, None)
            if command:
                _delivered[plant_id] = command
        return ResponseEnvelope.success_response(
            {"command": command}, request_id=get_correlation_id()
        ).model_dump(mode="json"), 200

    @blueprint.route("/<plant_id>/commands", methods=["POST"])
    def queue_command(plant_id: str):
        require_ingest_key()
        body = request.get_json(silent=True)
        command = body.get("command") if isinstance(body, dict) else None
        if command not in COMMANDS:
            raise ValidationError(f"command must be one of: {', '.join(sorted(COMMANDS))}")
        with _lock:
            _pending[plant_id] = command
        return ResponseEnvelope.success_response(
            {"plant_id": plant_id, "command": command, "queued": True}, request_id=get_correlation_id()
        ).model_dump(mode="json"), 202

    return blueprint
