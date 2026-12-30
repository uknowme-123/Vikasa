import shutil
import subprocess

import numpy as np
import pytest

from ml.demo_model import FEATURES, load_demo_model, optical_features
from ml.export.esp32_forest import HEADER, header_text


def test_board_model_is_the_current_model():
    assert HEADER.read_text(encoding='utf-8') == header_text(), 'run: python -m ml.export.esp32_forest'


@pytest.mark.skipif(not shutil.which('g++'), reason='needs g++')
def test_board_code_gives_the_same_scores_as_scikit_learn(tmp_path):
    forest, results = load_demo_model()
    limits = results['training_range']
    rng = np.random.default_rng(0)
    red = rng.uniform(0, limits['red_reflectance'][1] * 1.3, 3000)
    nir = rng.uniform(limits['nir_reflectance'][0] * 0.7, 1.1, 3000)
    source = tmp_path / 'main.cpp'
    source.write_text(f'#include "{HEADER.as_posix()}"\n#include <stdio.h>\n'
                      'int main() { double r, n; while (scanf("%lf,%lf", &r, &n) == 2) printf("%.12f\\n", unhealthyScore(r, n)); }')
    subprocess.run(['g++', '-O1', str(source), '-o', str(tmp_path / 'forest.exe')], check=True)
    out = subprocess.run([str(tmp_path / 'forest.exe')], input='\n'.join(f'{r!r},{n!r}' for r, n in zip(red.tolist(), nir.tolist())),
                         text=True, capture_output=True, check=True).stdout.split()
    rows = optical_features(red, nir)
    want = forest.predict_proba(rows[FEATURES])[:, 1]
    inside = np.all([rows[f].between(limits[f][0] - 1e-6, limits[f][1] + 1e-6) for f in limits], axis=0)
    got = np.array([np.nan if 'nan' in v.lower() else float(v) for v in out])
    assert 100 < inside.sum() < 3000
    np.testing.assert_allclose(got, np.where(inside, want, np.nan), atol=1e-6)
