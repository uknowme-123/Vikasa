"""
Demo training: healthy vs unhealthy from optical readings.

DEMO ONLY: the bundled data has one plant ID, healthy and unhealthy leaves were
measured on different days, and the white-card reference is a constant 20000.

Train:    python ml/train_demo.py
Predict:  python ml/train_demo.py --predict RED_REFLECTANCE NIR_REFLECTANCE

Add --sim-env to either command to include temperature, humidity, soil moisture and
light. Those four columns are SIMULATED, not sensor readings; predict then takes
RED NIR TEMPERATURE HUMIDITY SOIL LIGHT.
"""

import argparse
import json
import sys
from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import LeaveOneGroupOut, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # so `python ml/train_demo.py` finds ml
from ml.demo_model import FEATURES, MODELS_DIR, ROOT, optical_features

DATA = ROOT / 'data/raw/demo'
SIM_ENV = ['sim_air_temperature', 'sim_humidity', 'sim_soil_moisture', 'sim_ambient_light']
DARK = ['red_dark', 'nir_dark']

# Simplest first: a tie on F1 keeps the earlier model
MODELS = {
    'Logistic Regression': make_pipeline(StandardScaler(), LogisticRegression(class_weight='balanced')),
    'Random Forest': RandomForestClassifier(n_estimators=100, class_weight='balanced', random_state=42),
    'XGBoost': XGBClassifier(n_estimators=100, max_depth=3, random_state=42),
}


def burst_ids(df: pd.DataFrame) -> pd.Series:
    """Number each run of repeat readings; expects rows sorted by time."""
    gap = pd.to_datetime(df['timestamp']).diff() > pd.Timedelta(seconds=60)
    return (gap | (df['label_evidence'] != df['label_evidence'].shift())).cumsum()


def evaluate(model, X, y, bursts) -> dict:
    # Repeats in a burst are near-identical, so a random split would test on training data
    pred = cross_val_predict(model, X, y, groups=bursts, cv=LeaveOneGroupOut())
    return {
        'accuracy': round(accuracy_score(y, pred), 4),
        'f1_macro': round(f1_score(y, pred, average='macro'), 4),
        'bursts_correct': int(((pred == y).groupby(bursts).mean() > 0.5).sum()),
        'confusion_matrix': confusion_matrix(y, pred).tolist(),
    }


def train(suffix: str, features: list) -> None:
    df = pd.read_csv(DATA / f'vikasa_demo_readings{suffix}.csv').drop_duplicates().sort_values('timestamp').reset_index(drop=True)
    df[FEATURES] = optical_features(df['red_reflectance'], df['nir_reflectance'])
    y = (df['stress_type'] != 'healthy').astype(int)
    bursts = burst_ids(df)
    print(f'{len(df)} readings, {bursts.nunique()} bursts, {(y == 0).sum()} healthy, {(y == 1).sum()} unhealthy')

    results = {name: evaluate(m, df[features], y, bursts) for name, m in MODELS.items()}
    for name, r in results.items():
        print(f"{name:20} accuracy {r['accuracy']:.1%}  F1 {r['f1_macro']:.3f}  "
              f"bursts {r['bursts_correct']}/{bursts.nunique()}  {r['confusion_matrix']}")
    best = max(results, key=lambda name: results[name]['f1_macro'])

    # LED-off readings hold no leaf signal; a high score here means the day is leaking into the result
    control = evaluate(MODELS[best], df[DARK], y, bursts)
    print(f"Control, dark readings only ({best}): accuracy {control['accuracy']:.1%}")

    model_path = MODELS_DIR / f'demo_model{suffix}.joblib'
    joblib.dump(MODELS[best].fit(df[features], y), model_path)
    (MODELS_DIR / f'demo_results{suffix}.json').write_text(json.dumps({
        'warning': 'Demo only: one plant ID, classes measured on different days, uncalibrated white reference',
        'features': features, 'simulated_features': [f for f in features if f in SIM_ENV],
        'training_range': {f: [df[f].min(), df[f].max()] for f in FEATURES[:2]},
        'validation': 'leave one burst out', 'confusion_matrix_order': ['healthy', 'unhealthy'],
        'readings': len(df), 'bursts': int(bursts.nunique()),
        'best_model': best, 'models': results, 'dark_only_control': control,
    }, indent=2))
    print(f'Saved {best} to {model_path}')


def predict(suffix: str, features: list, red: float, nir: float, *env: float) -> None:
    if len(env) != len(features) - len(FEATURES):
        raise SystemExit('Give RED NIR, or with --sim-env: RED NIR TEMPERATURE HUMIDITY SOIL LIGHT')
    if red < 0 or nir < 0 or red + nir == 0:
        raise SystemExit('Reflectance values must be non-negative and not both zero')
    row = optical_features([red], [nir])
    row[features[len(FEATURES):]] = [list(env)] if env else []
    p = joblib.load(MODELS_DIR / f'demo_model{suffix}.joblib').predict_proba(row)[0, 1]
    print(f"{'UNHEALTHY' if p >= 0.5 else 'HEALTHY'} (unhealthy score {p:.1%}, demo model{', simulated environment inputs' if env else ''})")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Train or try the Vikasa demo model')
    parser.add_argument('--sim-env', action='store_true', help='include the simulated environment columns')
    parser.add_argument('--predict', nargs='+', type=float, metavar='VALUE')
    args = parser.parse_args()
    choice = ('_simulated_env', FEATURES + SIM_ENV) if args.sim_env else ('', FEATURES)
    if not args.predict:
        train(*choice)
    elif len(args.predict) < 2:
        parser.error('--predict needs at least RED NIR')
    else:
        predict(*choice, *args.predict)
