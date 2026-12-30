"""Load the recorded CSV readings into a running local API, to show the dashboard without hardware.

Usage: python scripts/load_demo_readings.py [http://127.0.0.1:5000]
"""

import json
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pandas as pd

from backend.app.config import config
from backend.app.routes.operations import PLACEHOLDER_REFERENCE_FLAG
from ml.demo_model import optical_features
from ml.train_demo import DATA, burst_ids

api = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5000').rstrip('/')
backend = json.load(urlopen(f'{api}/api/system/status', timeout=10))['data']['storage_backend']
if backend != 'memory':
    raise SystemExit(f"Refusing to write demo readings into '{backend}' storage; use STORAGE_BACKEND=memory")

df = pd.read_csv(DATA / 'vikasa_demo_readings.csv').sort_values('timestamp').reset_index(drop=True)
features = optical_features(df['red_reflectance'], df['nir_reflectance'])
sent = 0
for i, (row, burst) in enumerate(zip(df.to_dict('records'), burst_ids(df))):
    body = {
        'reading_id': f'CSV-{i + 1:04}', 'plant_id': row['plant_id'], 'session_id': f'BURST-{burst:02}',
        'timestamp': row['timestamp'], 'operator_id': 'CSV-IMPORT',
        'stress_type': row['stress_type'], 'label_evidence': row['label_evidence'],
        # No severity was recorded, so unhealthy rows get no health_label
        'health_label': 'healthy' if row['stress_type'] == 'healthy' else None,
        **{c: round(row[c]) for c in ('red_raw', 'nir_raw', 'red_dark', 'nir_dark', 'red_reference', 'nir_reference')},
        'red_reflectance': features.red_reflectance[i] * 100, 'nir_reflectance': features.nir_reflectance[i] * 100,
        'ndvi': features.ndvi[i],
        'notes': f'Imported from CSV; {PLACEHOLDER_REFERENCE_FLAG} (20000)',
    }
    try:
        urlopen(Request(f'{api}/api/readings', json.dumps(body).encode(), {'Content-Type': 'application/json', 'X-API-Key': config.ingest_api_key or ''}), timeout=10)
        sent += 1
    except HTTPError as error:
        if error.code != 409:  # already loaded
            raise SystemExit(f"Row {i + 1} rejected: {error.read().decode()}")
print(f'Loaded {sent} recorded readings ({len(df) - sent} already there)')
