"""API tests for the Flask reading endpoints."""

from datetime import datetime, timezone

import pytest

from backend.app import create_app


@pytest.fixture
def client():
    app = create_app()
    app.config.update(TESTING=True)
    with app.test_client() as test_client:
        yield test_client


def valid_payload(reading_id: str = "API-READING-001", plant_id: str = "PLANT-API-001"):
    return {
        "reading_id": reading_id,
        "plant_id": plant_id,
        "session_id": "SESSION-API-001",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "operator_id": "OPERATOR-API-001",
        "red_raw": 2100,
        "nir_raw": 3200,
    }


def test_health_and_existing_sensor_data_endpoint(client):
    health = client.get("/api/health")
    readings = client.get("/api/sensor-data")

    assert health.status_code == 200
    assert readings.status_code == 200
    assert readings.get_json()["success"] is True


@pytest.mark.parametrize("body", ["", "{bad", "[]", "null"])
def test_malformed_body_is_a_client_error(client, body):
    assert client.post("/api/readings", data=body, content_type="application/json").status_code == 400


def test_placeholder_white_reference_raises_an_alert(client):
    client.post("/api/readings", json={**valid_payload(), "notes": "white reference is a placeholder (20000)"})
    titles = [alert["title"] for alert in client.get("/api/alerts").get_json()["data"]["alerts"]]
    assert "White reference not measured" in titles


def test_reading_aliases_create_latest_history_and_plant_status(client):
    response = client.post("/api/readings", json=valid_payload())
    assert response.status_code == 201
    created = response.get_json()["data"]
    assert created["reading_id"] == "API-READING-001"
    assert created["ndvi"] is None
    assert created["red_reflectance"] is None
    assert created["nir_reflectance"] is None
    assert created["raw_ndvi_estimate"] == pytest.approx((3200 - 2100) / (3200 + 2100))

    latest = client.get("/api/readings/latest")
    history = client.get("/api/readings?limit=1")
    status = client.get("/api/plants/PLANT-API-001/status")

    assert latest.status_code == 200
    assert latest.get_json()["data"]["reading_id"] == "API-READING-001"
    assert history.status_code == 200
    assert history.get_json()["data"]["items"][0]["reading_id"] == "API-READING-001"
    assert status.status_code == 200
    assert status.get_json()["data"]["status_available"] is False


def test_raw_ndvi_estimate_uses_raw_channels_without_reflectance(client):
    payload = valid_payload("RAW-NDVI-001")
    payload["red_raw"] = 2278
    payload["nir_raw"] = 2656
    payload["soil_moisture_raw"] = 4095
    payload["temperature_c"] = 26.6
    payload["humidity_pct"] = 72.9

    response = client.post("/api/readings", json=payload)
    data = response.get_json()["data"]

    assert response.status_code == 201
    assert data["ndvi"] is None
    assert data["raw_ndvi_estimate"] == pytest.approx(0.0766, abs=0.0001)
    assert data["soil_moisture_raw"] == 4095


def test_invalid_payload_duplicate_and_missing_plant(client):
    invalid = client.post("/api/readings", json={})
    assert invalid.status_code == 400

    client.post("/api/readings", json=valid_payload())
    duplicate = client.post("/api/readings", json=valid_payload())
    missing_plant = client.get("/api/plants/UNKNOWN/status")

    assert duplicate.status_code == 409
    assert missing_plant.status_code == 404


def test_sensor_data_rejects_unix_epoch_timestamp(client):
    payload = valid_payload()
    payload["timestamp"] = "1970-01-01T00:02:51Z"

    response = client.post("/api/sensor-data", json=payload)

    assert response.status_code == 400
    assert response.get_json()["error"]["message"] == (
        "Timestamp is too old (more than 1 year)"
    )


@pytest.mark.parametrize("query", ["?limit=0", "?limit=bad", "?page=bad", "?page_size=0"])
def test_invalid_pagination_returns_bad_request(client, query):
    response = client.get(f"/api/readings{query}")
    assert response.status_code == 400


def test_ndvi_requires_calibrated_reflectance(client):
    payload = valid_payload()
    payload["ndvi"] = 0.2

    response = client.post("/api/readings", json=payload)

    assert response.status_code == 400
    assert response.get_json()["success"] is False


def test_plant_summaries_use_stored_readings_only(client):
    empty = client.get("/api/plants/summaries")
    assert empty.status_code == 200
    assert empty.get_json()["data"] == []

    client.post(
        "/api/readings",
        json=valid_payload("SUMMARY-001", "PLANT-SUMMARY-001"),
    )
    summary = client.get("/api/plants/summaries")

    assert summary.status_code == 200
    assert summary.get_json()["data"] == [
        {
            "plant_id": "PLANT-SUMMARY-001",
            "species": None,
            "latest_timestamp": summary.get_json()["data"][0]["latest_timestamp"],
            "health_label": None,
            "reading_count": 1,
        }
    ]


def test_system_status_does_not_claim_hardware_or_storage_provider(client):
    response = client.get("/api/system/status")
    data = response.get_json()["data"]

    assert response.status_code == 200
    assert data["api"] == "connected"
    assert data["storage_backend"] == "memory"
    assert data["storage_healthy"] is True
    assert data["esp32"] == "unknown"
    assert "firebase" not in data


def test_alerts_empty_when_no_readings(client):
    response = client.get("/api/alerts")
    assert response.status_code == 200
    assert response.get_json()["data"] == {"alerts": [], "total": 0, "generated": True}


def test_alerts_report_stale_unsynced_and_uncalibrated_plants(client):
    from datetime import timedelta
    old = (datetime.now(timezone.utc) - timedelta(minutes=30)).isoformat()
    client.post("/api/readings", json={**valid_payload("ALERT-OLD", "PLANT-STALE"), "timestamp": old})
    client.post("/api/readings", json={**valid_payload("ALERT-UNSYNC", "PLANT-CLOCK"), "timestamp": "UNSYNCED"})
    client.post("/api/readings", json={
        **valid_payload("ALERT-OK", "PLANT-OK"), "red_reflectance": 6.0, "nir_reflectance": 48.0, "ndvi": 0.78,
    })

    alerts = client.get("/api/alerts").get_json()["data"]["alerts"]
    ids = {alert["id"] for alert in alerts}

    assert "stale-PLANT-STALE" in ids
    assert "unsynced-ALERT-UNSYNC" in ids
    assert "calibration-PLANT-STALE" in ids  # raw counts, no reflectance
    assert not any(alert["plantId"] == "PLANT-OK" for alert in alerts)
    assert [a["severity"] for a in alerts] == sorted((a["severity"] for a in alerts), key=["critical", "warning", "info"].index)


def test_operations_endpoint_reports_storage_failure(client, monkeypatch):
    async def failing_health_check():
        raise RuntimeError("storage unavailable")

    monkeypatch.setattr(client.application.storage, "health_check", failing_health_check)
    response = client.get("/api/system/status")

    assert response.status_code == 503
    assert response.get_json()["error"]["code"] == "STORAGE_ERROR"


def test_health_label_is_normalised_and_restricted(client):
    payload = valid_payload("LABEL-OK-001")
    payload["health_label"] = " Moderate "
    response = client.post("/api/readings", json=payload)
    assert response.status_code == 201
    assert response.get_json()["data"]["health_label"] == "moderate"

    payload = valid_payload("LABEL-BAD-001")
    payload["health_label"] = "stresed"
    assert client.post("/api/readings", json=payload).status_code == 400


def test_writes_require_ingest_key_when_configured(client, monkeypatch):
    from backend.app.config import config
    monkeypatch.setattr(config, "ingest_api_key", "secret-key")

    assert client.post("/api/readings", json=valid_payload("KEY-001")).status_code == 401
    assert client.post("/api/readings", json=valid_payload("KEY-002"), headers={"X-API-Key": "wrong"}).status_code == 401
    assert client.post("/api/readings", json=valid_payload("KEY-003"), headers={"X-API-Key": "secret-key"}).status_code == 201


def test_writes_refused_outside_development_without_key(client, monkeypatch):
    from backend.app.config import config
    monkeypatch.setattr(config, "ingest_api_key", None)
    monkeypatch.setattr(config, "flask_env", "production")

    assert client.post("/api/readings", json=valid_payload("KEY-004")).status_code == 401


def test_unsynced_device_timestamp_is_kept_with_server_time(client):
    payload = {**valid_payload("UNSYNC-001"), "timestamp": "UNSYNCED", "notes": "x" * 512}
    response = client.post("/api/readings", json=payload)

    assert response.status_code == 201
    data = response.get_json()["data"]
    assert data["notes"].endswith("timestamp=server receive time (device clock unsynced)")
    assert len(data["notes"]) <= 512


def test_timestamp_without_offset_is_treated_as_utc(client):
    naive = datetime.now(timezone.utc).replace(tzinfo=None).isoformat()
    assert client.post("/api/readings", json={**valid_payload("NAIVE-001"), "timestamp": naive}).status_code == 201
    assert client.post("/api/readings", json=valid_payload("AWARE-001")).status_code == 201

    listed = client.get(f"/api/readings?start_time={naive[:10]}T00:00:00")
    assert listed.status_code == 200
    assert {item["reading_id"] for item in listed.get_json()["data"]["items"]} >= {"NAIVE-001", "AWARE-001"}


def test_memory_storage_duplicate_check_holds_across_threads():
    import asyncio
    from concurrent.futures import ThreadPoolExecutor
    from backend.app.schemas.sensor import SensorReadingCreate
    from backend.app.services.memory_storage import InMemoryStorage
    from backend.app.utils.errors import DuplicateError

    storage = InMemoryStorage()
    asyncio.run(storage.initialize())
    reading = SensorReadingCreate(**valid_payload("RACE-001"))

    def create(_):
        try:
            asyncio.run(storage.create_reading(reading))  # fresh event loop per call, like Flask
            return "ok"
        except DuplicateError:
            return "dup"

    with ThreadPoolExecutor(max_workers=16) as pool:
        results = list(pool.map(create, range(64)))
    assert results.count("ok") == 1 and results.count("dup") == 63


def test_plant_summaries_count_beyond_one_page():
    import asyncio
    from backend.app.schemas.sensor import SensorReadingCreate

    app = create_app()
    with app.test_client() as client:
        client.get("/api/health")  # triggers storage initialization
        for i in range(1005):
            asyncio.run(app.storage.create_reading(SensorReadingCreate(**valid_payload(f"BULK-{i:04d}", "PLANT-BULK"))))
        summaries = client.get("/api/plants/summaries").get_json()["data"]

    assert [s["reading_count"] for s in summaries if s["plant_id"] == "PLANT-BULK"] == [1005]


def test_cors_accepts_each_configured_origin(monkeypatch):
    from backend.app.config import config
    monkeypatch.setattr(config, "cors_origin", "http://localhost:5173, https://vikasa.example.app/")
    client = create_app().test_client()

    allowed = client.get("/api/health", headers={"Origin": "https://vikasa.example.app"})
    blocked = client.get("/api/health", headers={"Origin": "https://evil.example"})

    assert allowed.headers.get("Access-Control-Allow-Origin") == "https://vikasa.example.app"
    assert "Access-Control-Allow-Origin" not in blocked.headers


def test_errors_use_documented_envelope(client):
    missing = client.get("/api/readings/latest?plant_id=NOBODY")
    invalid = client.post("/api/readings", json={"plant_id": "P"})
    unknown = client.get("/api/does-not-exist")

    for response, status, code in ((missing, 404, "NOT_FOUND"), (invalid, 400, "VALIDATION_ERROR"), (unknown, 404, "NOT_FOUND")):
        body = response.get_json()
        assert response.status_code == status
        assert body["success"] is False
        assert body["error"]["code"] == code
        assert "message" in body["error"] and "meta" in body


@pytest.mark.parametrize("override", [
    {"red_raw": 70000},
    {"red_raw": "abc"},
    {"humidity_pct": 120},
    {"red_reflectance": 6.0},
    {"ndvi": 0.5},
    {"reading_id": "lower-case-id"},
])
def test_model_still_rejects_invalid_values(client, override):
    response = client.post("/api/readings", json={**valid_payload("MODEL-001"), **override})
    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_telegram_alert_escapes_html_and_hides_token_in_logs(monkeypatch, caplog):
    import asyncio
    from backend.app.services.telegram import TelegramService

    service = TelegramService()
    service._initialized, service._bot_token, service._chat_id = True, "123:SECRET-TOKEN", "42"
    sent = {}

    async def fake_send(message):
        sent["text"] = message
        return True
    monkeypatch.setattr(service, "send_alert", fake_send)
    asyncio.run(service.send_sensor_alert("P<1>", "R&1", "threshold", "NDVI < 0.2"))
    assert "P&lt;1&gt;" in sent["text"] and "R&amp;1" in sent["text"] and "NDVI &lt; 0.2" in sent["text"]

    class Boom:
        def __init__(self, *a, **k): raise RuntimeError("POST https://api.telegram.org/bot123:SECRET-TOKEN/sendMessage failed")
    import types, sys
    monkeypatch.setitem(sys.modules, "aiohttp", types.SimpleNamespace(ClientSession=Boom))
    with caplog.at_level("ERROR"):
        assert asyncio.run(TelegramService.send_alert(service, "hi")) is False
    assert "SECRET-TOKEN" not in caplog.text


@pytest.mark.parametrize("backend, env, message", [
    ("supabse", "development", "Unknown STORAGE_BACKEND"),
    ("memory", "production", "only allowed with FLASK_ENV=development"),
])
def test_app_refuses_storage_that_would_lose_data(monkeypatch, backend, env, message):
    from backend.app.config import config
    from backend.app.utils.errors import ConfigurationError
    monkeypatch.setattr(config, "storage_backend", backend)
    monkeypatch.setattr(config, "flask_env", env)

    with pytest.raises(ConfigurationError, match=message):
        create_app()
