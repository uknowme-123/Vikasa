"""TC02 re-run with the demo model: held-out results per burst, and readings sent without a label."""
import sys
from pathlib import Path

import pandas as pd
from sklearn.model_selection import LeaveOneGroupOut, cross_val_predict

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from ml.demo_model import FEATURES, load_demo_model, optical_features, predict_percent
from ml.train_demo import DATA, MODELS, burst_ids

df = pd.read_csv(DATA / 'vikasa_demo_readings.csv').drop_duplicates().sort_values('timestamp').reset_index(drop=True)
df[FEATURES] = optical_features(df.red_reflectance, df.nir_reflectance)
y, b = (df.stress_type != 'healthy').astype(int), burst_ids(df)
df['pred'] = cross_val_predict(MODELS['Random Forest'], df[FEATURES], y, groups=b, cv=LeaveOneGroupOut())
print('Saved model:', load_demo_model()[1]['best_model'])
print('Held-out readings correct:', int((df.pred == y).sum()), 'of', len(df))
print('\nburst|start|condition|note|n|red %|NIR % (capped at 100)|NDVI|held-out unhealthy share')
for i, g in df.groupby(b):
    print(i, g.timestamp.iloc[0][:16], g.stress_type.iloc[0], g.label_evidence.iloc[0], len(g),
          f'{g.red_reflectance.mean()*100:.2f}', f'{g.nir_reflectance.mean()*100:.1f}', f'{g.ndvi.mean():.3f}', f'{g.pred.mean():.2f}', sep='|')
print('\nReadings sent without a label (red %, NIR %):')
for r, n in [(df[y == 0].red_reflectance.median()*100, 100), (df[y == 1].red_reflectance.median()*100, 100), (60, 30)]:
    print(f'{r:.2f}, {n}:', predict_percent([r], [n])[0])
