import pandas as pd

from ml.data_validation.schema import validate_schema, validate_training_readiness
from ml.features.environmental import get_all_feature_names


def _df(labels, sessions, stress=None):
    n = len(labels)
    return pd.DataFrame({
        'reading_id': [f'R{i}' for i in range(n)], 'plant_id': [f'P{i}' for i in range(n)],
        'session_id': sessions, 'timestamp': ['2026-12-01T10:00:00+05:30'] * n,
        'operator_id': ['OP1'] * n, 'health_label': labels, 'stress_type': stress or ['none'] * n,
    })


def test_health_label_outside_vocabulary_is_an_error():
    result = validate_schema(_df(['healthy', 'Moderate'], ['S1', 'S1']))
    assert any("['Moderate']" in e for e in result.errors)
    assert not any('health_label' in e for e in validate_schema(_df(['healthy', 'severe'], ['S1', 'S1'])).errors)


def test_stress_type_case_variants_warn():
    result = validate_schema(_df(['healthy', 'severe'], ['S1', 'S1'], stress=['drought', 'Drought ']))
    assert any('stress_type' in w for w in result.warnings)


def test_single_class_session_warns():
    warnings = validate_training_readiness(_df(['healthy', 'severe', 'severe'], ['S1', 'S2', 'S2']))['ml_warnings']
    assert any("['S1', 'S2']" in w for w in warnings)
    mixed = validate_training_readiness(_df(['healthy', 'severe'], ['S1', 'S1']))['ml_warnings']
    assert not any('Sessions' in w for w in mixed)


def test_features_never_include_labels_and_soil_can_be_dropped():
    leaky = {'stress_type', 'health_label', 'label_evidence', 'plant_id', 'session_id', 'reading_id', 'operator_id'}
    assert not leaky & set(get_all_feature_names())
    assert 'soil_moisture_pct' in get_all_feature_names()
    assert not [c for c in get_all_feature_names(include_soil=False) if c.startswith('soil_')]
