"""Tests for the USB logger line parser."""

from collections import deque
from io import BytesIO

import pytest

from backend.app import create_app
from backend.app.routes.devices import reset_devices
from backend.app.routes.operations import DRIFT_CORRECTED_FLAG, PLACEHOLDER_REFERENCE_FLAG
from backend.app.services.validation import validate_sensor_reading
from scripts import usb_bridge
from scripts.usb_bridge import correct_drift, parse_line

IDS = {"reading_id": "USB-1", "plant_id": "P", "session_id": "S", "timestamp": "UNSYNCED", "operator_id": "O"}


def test_logger_line_is_accepted_by_the_api_and_flagged():
    reading = parse_line("DATA,296.50,11131.80,257.10,276.10,20000.00,20000.00,0.001996,0.550383,0.992774\r\n")
    stored = validate_sensor_reading({**reading, **IDS})
    assert (stored.nir_raw, stored.red_dark) == (11132, 257)
    assert stored.nir_reflectance == pytest.approx(55.0383)
    assert stored.ndvi == pytest.approx(0.992774, abs=1e-5)
    assert PLACEHOLDER_REFERENCE_FLAG in stored.notes


def test_out_of_range_reflectance_is_capped():
    reading = parse_line("DATA,250,25000,257,276,15000,15100,-0.01,1.27,1.02")
    assert (reading["red_reflectance"], reading["nir_reflectance"], reading["ndvi"]) == (0, 100, 1)
    assert PLACEHOLDER_REFERENCE_FLAG not in reading["notes"]
    assert parse_line("DATA,1,1,1,1,2,2,0,0,0")["ndvi"] is None


def test_drift_correction_uses_the_median_and_keeps_raw_counts(monkeypatch):
    monkeypatch.setattr(usb_bridge, "DRIFT", (225, -110))
    recent = deque(maxlen=5)
    for red in (580, 1518, 585):  # healthy leaf at 11:32 with one spike; dark 260
        reading = correct_drift(parse_line(f"DATA,{red},23850,260,500,20000,20000,0.02,1.17,0.9"), recent)
    assert reading["red_raw"] == 585
    assert reading["red_reflectance"] == pytest.approx((325 - 225) / 19740 * 100)
    assert reading["nir_reflectance"] == 100
    assert DRIFT_CORRECTED_FLAG in reading["notes"] and PLACEHOLDER_REFERENCE_FLAG in reading["notes"]


def test_unmeasured_drift_is_not_claimed(monkeypatch):
    monkeypatch.setattr(usb_bridge, "DRIFT", None)
    reading = correct_drift(parse_line("DATA,1360,12690,290,250,20000,20000,0.05,0.63,0.84"), deque(maxlen=5))
    assert reading["nir_reflectance"] == pytest.approx(12440 / 19750 * 100)
    assert DRIFT_CORRECTED_FLAG not in reading["notes"]  # without the flag the verdict is withheld


def test_extra_sensors_are_forwarded_and_a_failed_dht_read_is_left_out():
    line = "DATA,1360,12690,290,250,20000,20000,0.05,0.63,0.84,"
    stored = validate_sensor_reading({**parse_line(line + "25.6,73.7,1455,980"), **IDS})
    assert (stored.temperature_c, stored.humidity_pct, stored.soil_moisture_raw, stored.ambient_light_raw) == (25.6, 73.7, 1455, 980)
    assert parse_line(line + "nan,nan,1455,980").keys().isdisjoint({"temperature_c", "humidity_pct"})


def test_check_in_shows_the_board_and_answers_a_calibrate_request(monkeypatch):
    client = create_app().test_client()
    reset_devices()
    monkeypatch.setattr(usb_bridge, "urlopen", lambda request, timeout: BytesIO(
        client.post("/api/devices/heartbeat", data=request.data, headers=dict(request.header_items())).data))
    headers = {"Content-Type": "application/json"}
    usb_bridge.check_in("http://api", headers)
    assert client.get("/api/system/status").get_json()["data"]["esp32"] == "connected"
    client.post(f"/api/devices/{usb_bridge.PLANT_ID}/commands", json={"command": "calibrate"})
    usb_bridge.check_in("http://api", headers)
    device = client.get("/api/system/status").get_json()["data"]["devices"][0]
    assert "not available over USB" in device["calibration_error"] and not device["pending_command"]
    reset_devices()


@pytest.mark.parametrize("line", ["", "VIKASA LOGGER READY", "DATA,1,2,3", "DATA,1,2,3,4,5,6,7,8,nan", "DATA,1,2,3,4,5,6,7,8,x"])
def test_other_lines_are_ignored(line):
    assert parse_line(line) is None
