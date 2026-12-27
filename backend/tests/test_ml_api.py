"""Tests for the demo ML endpoints."""

import pytest

from backend.app import create_app


@pytest.fixture
def client():
    with create_app().test_client() as test_client:
        yield test_client


def predict(client, red, nir):
    return client.get(f"/api/ml/predict?red_reflectance={red}&nir_reflectance={nir}")


@pytest.mark.parametrize("red, verdict", [(0.235, "healthy"), (1.451, "unhealthy")])
def test_percent_inputs_get_the_recorded_class(client, red, verdict):
    assert predict(client, red, 100).get_json()["data"]["verdict"] == verdict


def test_no_verdict_outside_training_range(client):
    data = predict(client, 6.2, 48.5).get_json()["data"]
    assert data["verdict"] is None
    assert data["outside_training_range"] == ["red_reflectance", "nir_reflectance"]


@pytest.mark.parametrize("red, nir", [("", 50), ("nan", 50), (-1, 50), (5, 101), (0, 0)])
def test_bad_inputs_are_rejected(client, red, nir):
    assert predict(client, red, nir).status_code == 400


def test_sessions_use_the_newest_calibrated_reading(client):
    base = {"plant_id": "P01", "session_id": "S1", "operator_id": "OP", "nir_reflectance": 100}
    for i, red in enumerate([1.451, 0.235]):
        body = {**base, "reading_id": f"R-{i}", "timestamp": f"2026-12-26T10:0{i}:00Z", "red_reflectance": red}
        assert client.post("/api/readings", json=body).status_code == 201
    client.post("/api/readings", json={"reading_id": "RAW", "plant_id": "P01", "session_id": "S2",
                                       "operator_id": "OP", "timestamp": "2026-12-26T11:00:00Z", "red_raw": 1})
    sessions = client.get("/api/ml/sessions").get_json()["data"]
    assert [(s["session_id"], s["prediction"]["verdict"]) for s in sessions] == [("S1", "healthy")]


def test_model_info_carries_its_warning(client):
    data = client.get("/api/ml/model").get_json()["data"]
    assert "Demo only" in data["warning"] and data["models"]
