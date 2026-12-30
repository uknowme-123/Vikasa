"""TC02: ML stress classification. Shows what the ML code can do today WITHOUT real data.
Usage (repository root): python docs/demonstration_evidence/evidence/tc02_ml.py"""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
os.chdir(REPO)
sys.path.insert(0, str(REPO))
import pandas as pd
from ml.data_validation.schema import validate_schema
from ml.training.trainer import TrainingConfig, check_training_data_availability, get_trainer, train_with_checks

print("Step 1 - is real training data available?")
gate = check_training_data_availability()
for key, value in gate.items():
    print(f"  {key}: {value}")
models = [p for p in REPO.rglob("*") if p.suffix in {".pkl", ".joblib", ".tflite", ".onnx", ".h5", ".pt"}
          and not {"node_modules", ".venv", ".git"} & set(p.parts)]
print(f"  trained model files in repository: {len(models)}")

FEATURES = ["red_reflectance", "nir_reflectance", "ndvi", "temperature_c", "humidity_pct"]
config = TrainingConfig("sklearn_rf", FEATURES, "health_label", {"n_estimators": 50, "random_state": 42}, "f1_macro")
df = pd.read_csv(HERE / "simulated_dataset.csv")

print("Step 2 - the safety gate must refuse to train without real data")
try:
    train_with_checks(df, df, config, type(get_trainer(config)))
    print("  FAIL  training was allowed")
except RuntimeError as error:
    print(f"  PASS  refused: {error}")

print("Step 3 - software dry run on SIMULATED rows (one held-out plant per class)")
print(f"  schema errors: {validate_schema(df).errors}")
held_out = df["plant_id"].isin(["P02", "P04", "P06"])
trainer = get_trainer(config)
trainer.train(df[~held_out], df[held_out])
predictions = trainer.predict(df[held_out])
for r, p in zip(df[held_out].itertuples(), predictions):
    print(f"  SIMULATED {r.reading_id} ndvi={r.ndvi:.4f} label={r.health_label:<8} predicted={p}")
print("  NOTE: these rows are made-up values with clearly separated classes, so agreement here says nothing about real accuracy.")

print("Step 4 - can the model classify a new, unlabelled reading?")
try:
    trainer.predict(df[held_out].drop(columns="health_label"))
    print("  PASS")
except KeyError as error:
    print(f"  FAIL  predict() needs a label column to be present: KeyError {error}")
