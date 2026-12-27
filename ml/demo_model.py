"""Demo model loading and prediction, shared by ml/train_demo.py and the Flask API."""

import json
from functools import lru_cache
from pathlib import Path

import joblib
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
MODELS_DIR = ROOT / 'ml/models'
FEATURES = ['red_reflectance', 'nir_reflectance', 'ndvi']


def optical_features(red, nir) -> pd.DataFrame:
    """Model inputs from reflectance fractions, capped at 1 because the firmware caps at 100%."""
    df = pd.DataFrame({'red_reflectance': red, 'nir_reflectance': nir}, dtype=float).clip(0, 1)
    df['ndvi'] = (df.nir_reflectance - df.red_reflectance) / (df.nir_reflectance + df.red_reflectance)
    return df


@lru_cache(maxsize=1)
def load_demo_model():
    """The optical model and its results; restart the API after retraining."""
    results = json.loads((MODELS_DIR / 'demo_results.json').read_text())
    return joblib.load(MODELS_DIR / 'demo_model.joblib'), results


def predict_percent(red_pct: list, nir_pct: list) -> list[dict]:
    """Verdict per reading, in percent, or none when a reading is unlike the training data."""
    if not red_pct:
        return []
    model, results = load_demo_model()
    rows = optical_features([r / 100 for r in red_pct], [n / 100 for n in nir_pct])
    scores = model.predict_proba(rows[FEATURES])[:, 1]
    predictions = []
    for row, score in zip(rows.to_dict('records'), scores):
        # A forest answers confidently on inputs it never saw, so refuse those instead
        outside = [
            name for name, (low, high) in results['training_range'].items()
            if not low - 1e-6 <= row[name] <= high + 1e-6
        ]
        predictions.append({
            'verdict': None if outside else 'unhealthy' if score >= 0.5 else 'healthy',
            'unhealthy_score': None if outside else round(float(score), 3),
            'outside_training_range': outside,
        })
    return predictions
