"""Demo ML model endpoints. The same model also runs on the ESP32 (hardware/usb_logger/model.h)."""

import math

from flask import Blueprint, request

from backend.app.routes.operations import DRIFT_CORRECTED_FLAG, PLACEHOLDER_REFERENCE_FLAG, walk_readings
from backend.app.schemas.responses import ResponseEnvelope
from backend.app.services.storage import StorageService
from backend.app.utils.errors import ValidationError
from backend.app.utils.logging import get_correlation_id


def _percent(name: str) -> float:
    try:
        value = float(request.args.get(name, ""))
    except ValueError:
        value = math.nan
    if not 0 <= value <= 100:  # also rejects NaN
        raise ValidationError(f"{name} must be a number from 0 to 100")
    return value


def verdict_withheld(reading) -> bool:
    """A made-up white reference gives a meaningless verdict, except on the recorded demo set the
    model was trained on and live readings shifted back to that set's baseline.
    Keep in sync with verdictWithheld in frontend/src/types/sensor.ts."""
    notes = reading.notes or ""
    return (PLACEHOLDER_REFERENCE_FLAG in notes and DRIFT_CORRECTED_FLAG not in notes
            and reading.operator_id != "CSV-IMPORT")


def register_ml_routes(storage: StorageService) -> Blueprint:
    """Register the model endpoints."""
    # Imported on first use: pandas and scikit-learn would slow every API start
    blueprint = Blueprint("ml", __name__, url_prefix="/api/ml")

    def reply(data):
        request_id = get_correlation_id() or request.headers.get("X-Correlation-ID")
        return ResponseEnvelope.success_response(data, request_id=request_id).model_dump(mode="json"), 200

    @blueprint.route("/model", methods=["GET"])
    def get_model():
        """Held-out scores and known limits of the demo model."""
        from ml.demo_model import load_demo_model
        return reply(load_demo_model()[1])

    @blueprint.route("/predict", methods=["GET"])
    def predict():
        """Verdict for one reflectance pair, in percent."""
        from ml.demo_model import predict_percent
        red, nir = _percent("red_reflectance"), _percent("nir_reflectance")
        if red + nir == 0:
            raise ValidationError("red_reflectance and nir_reflectance must not both be 0")
        return reply(predict_percent([red], [nir])[0])

    @blueprint.route("/sessions", methods=["GET"])
    def get_sessions():
        """Verdict for the newest calibrated reading of each session, newest session first."""
        from ml.demo_model import predict_percent
        newest = {}
        for reading in walk_readings(storage):
            if not reading.red_reflectance and not reading.nir_reflectance:
                continue
            key = (reading.plant_id, reading.session_id)
            if key not in newest or reading.timestamp > newest[key].timestamp:
                newest[key] = reading
        rows = sorted(newest.values(), key=lambda r: r.timestamp, reverse=True)
        predictions = predict_percent([r.red_reflectance for r in rows], [r.nir_reflectance for r in rows])
        return reply([
            {
                "session_id": r.session_id, "plant_id": r.plant_id,
                "recorded": r.stress_type, "evidence": r.label_evidence,
                "red_reflectance": r.red_reflectance, "nir_reflectance": r.nir_reflectance,
                "prediction": {"verdict": None, "unhealthy_score": None, "outside_training_range": []}
                if verdict_withheld(r) else prediction,
                "not_calibrated": verdict_withheld(r),
            }
            for r, prediction in zip(rows, predictions)
        ])

    return blueprint
