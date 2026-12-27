import pandas as pd
import pytest

pytest.importorskip('xgboost')
from ml.train_demo import burst_ids


def test_burst_splits_on_time_gap_and_on_new_evidence():
    df = pd.DataFrame({
        'timestamp': ['2026-12-25T10:00:00+05:30', '2026-12-25T10:00:05+05:30',
                      '2026-12-25T10:05:00+05:30', '2026-12-25T10:05:05+05:30'],
        'label_evidence': ['dry', 'dry', 'dry', 'green'],
    })
    assert burst_ids(df).tolist() == [1, 1, 2, 3]
