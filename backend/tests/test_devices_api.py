"""Device heartbeats, queued commands, CSV export and Telegram alert de-duplication."""

import ast
import csv
import io
from datetime import datetime, timedelta, timezone

import pytest

from backend.app import create_app
from backend.app.routes import devices
from backend.app.services.alert_notifier import diff_alerts, format_message
from backend.tests.test_readings_api import valid_payload


@pytest.fixture
def client():
    app = create_app()
    app.config.update(TESTING=True)
    with app.test_client() as test_client:
        yield test_client


def beat(client, **extra):
    return client.post("/api/devices/heartbeat", json={"plant_id": "PLANT-001", "wifi_rssi": -61,
                                                       "firmware_version": "0.2.0", "secret": "dropped", **extra})


def test_heartbeat_marks_device_online_and_keeps_only_known_fields(client):
    assert beat(client).status_code == 200
    status = client.get("/api/system/status").get_json()["data"]
    assert status["esp32"] == "connected"
    [device] = status["devices"]
    assert device["plant_id"] == "PLANT-001" and device["online"] is True and device["wifi_rssi"] == -61
    assert "secret" not in device
    assert status["last_sync"] == device["last_seen"]


def test_silent_device_goes_offline_and_raises_alert(client):
    beat(client)
    devices._devices["PLANT-001"]["last_seen"] -= timedelta(minutes=5)
    assert client.get("/api/system/status").get_json()["data"]["esp32"] == "disconnected"
    alerts = client.get("/api/alerts").get_json()["data"]["alerts"]
    assert alerts[0]["title"] == "Device offline" and alerts[0]["plantId"] == "PLANT-001"


def test_calibrate_command_is_delivered_once_and_pending_until_result(client):
    def pending():
        return client.get("/api/system/status").get_json()["data"]["devices"][0]["pending_command"]

    beat(client)
    assert client.post("/api/devices/PLANT-001/commands", json={"command": "calibrate"}).status_code == 202
    assert pending() == "calibrate"
    assert beat(client).get_json()["data"]["command"] == "calibrate"
    assert pending() == "calibrate"  # handed over, result not reported yet
    response = beat(client, optical_calibrated=True, red_reference=3800, nir_reference=3950, calibration_error="")
    assert response.get_json()["data"]["command"] is None  # delivered once only
    device = client.get("/api/system/status").get_json()["data"]["devices"][0]
    assert device["pending_command"] is None and device["optical_calibrated"] is True and device["red_reference"] == 3800


def test_device_endpoints_validate_input_and_require_key(client, monkeypatch):
    assert client.post("/api/devices/heartbeat", json={"wifi_rssi": 1}).status_code == 400
    assert client.post("/api/devices/PLANT-001/commands", json={"command": "reboot"}).status_code == 400
    from backend.app.config import config
    monkeypatch.setattr(config, "ingest_api_key", "secret-key")
    assert beat(client).status_code == 401
    assert client.post("/api/devices/PLANT-001/commands", json={"command": "calibrate"}).status_code == 401
    assert client.post("/api/devices/PLANT-001/commands", json={"command": "calibrate"},
                       headers={"X-API-Key": "secret-key"}).status_code == 202


def test_csv_export_has_ml_columns_oldest_first(client):
    # Read the ML column list from source: importing ml/ needs pandas, which the backend does not install.
    tree = ast.parse(open("ml/data_validation/schema.py", encoding="utf-8").read())
    EXPECTED_COLUMNS = next(ast.literal_eval(n.value) for n in tree.body
                            if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "EXPECTED_COLUMNS")
    newer, older = valid_payload("CSV-2"), valid_payload("CSV-1")
    older["timestamp"] = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    older["notes"] = 'has "quotes", commas'
    client.post("/api/readings", json=newer)
    client.post("/api/readings", json=older)
    response = client.get("/api/readings/export.csv")
    assert response.status_code == 200 and response.mimetype == "text/csv"
    rows = list(csv.DictReader(io.StringIO(response.get_data(as_text=True))))
    assert list(rows[0].keys()) == EXPECTED_COLUMNS
    assert [r["reading_id"] for r in rows] == ["CSV-1", "CSV-2"]
    assert rows[0]["notes"] == 'has "quotes", commas' and rows[0]["ndvi"] == "" and rows[0]["red_raw"] == "2100"


def test_alerts_are_sent_once_and_resolved_once():
    active = {}
    offline = {"severity": "warning", "title": "Device offline", "plantId": "PLANT-001", "detail": "<silent>"}
    info = {"severity": "info", "title": "Calibration pending", "plantId": "PLANT-001", "detail": "x"}
    assert diff_alerts(active, [offline, info]) == ([offline], [])
    assert diff_alerts(active, [dict(offline, id="changed")]) == ([], [])
    assert diff_alerts(active, []) == ([], [dict(offline, id="changed")])
    assert "&lt;silent&gt;" in format_message(offline, cleared=False)
    assert format_message(offline, cleared=True).startswith("✅")


def test_notifier_thread_sends_new_and_resolved_alerts(monkeypatch):
    import time
    from backend.app.services import alert_notifier

    monkeypatch.setattr(alert_notifier, "CHECK_EVERY_SECONDS", 0.01)
    sent = []

    class FakeTelegram:
        async def send_alert(self, message):
            sent.append(message)
            return True

    offline = {"severity": "warning", "title": "Device offline", "plantId": "PLANT-001", "detail": "silent"}
    rounds = iter([[offline], [offline], []])
    thread = alert_notifier.start_alert_notifier(lambda now: next(rounds, []), FakeTelegram())
    deadline = time.time() + 2
    while len(sent) < 2 and time.time() < deadline:
        time.sleep(0.01)
    thread.stop.set()
    assert len(sent) == 2 and "Device offline" in sent[0] and sent[1].startswith("✅")
