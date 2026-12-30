# CropSense – Project Demonstration Evidence

Second-year ECE Community/Societal Project, Bangalore Institute of Technology, 2026-27.
Prepared on 27 Dec 2026 from commit `2b85a07`; ML and test results updated from `67dc92a`. The software platform is named **Vikāsa** in the code.

**In short:** the software path from device-format data to dashboard works with simulated data. A first ML model, trained on 357 recorded but uncalibrated leaf readings, works as a proof of concept. Calibrated field readings, a live test on the purchased board and beneficiary feedback are **not yet available** and are marked pending.

| # | Evidence | Status | Still needed |
|---|---|---|---|
| 1 | [Working Artefact](01_working_artefact.md) | 🟡 Partial | Working device; photographs |
| 2 | [Field Results](02_field_results.md) | 🟡 Partial | Calibrated readings from more plants ([CSV template](field_observation_template.csv) ready) |
| 3 | [Detailed Project Report](03_detailed_project_report.md) | 🟢 Complete | Update results after field work |
| 4 | [Test Cases](04_test_cases.md) | 🟡 Partial | TC01: real leaf. TC02: calibrated data from new plants. TC03: ESP32 and Supabase |
| 5 | [System Outputs](05_system_outputs.md) | 🟡 Partial | Live device outputs; ML metrics from calibrated data |
| 6 | [Beneficiary Connection](06_beneficiary_connection.md) | 🟡 Partial | Survey and feedback (questionnaire ready) |
| 7 | [Realistic Limitations](07_realistic_limitations.md) | 🟢 Complete | – |

## How results are labelled

| Label | Meaning |
|---|---|
| Measured | Read from a real sensor. So far: 357 leaf readings, not calibrated |
| Simulated | Made-up or stub values, used only to test the software |
| Calculated | Worked out from given inputs with a formula |
| Estimated | Approximate, with assumptions stated |

## Before the demonstration

The firmware does not match the purchased board, and the red and NIR readings are not yet separated. See [section 1.8](01_working_artefact.md#18-fix-before-the-live-demonstration) first.

## Repeating the tests

From the repository root, with Python packages from `requirements.txt` plus `pandas`, `scikit-learn` and `xgboost`, and `g++`:

```
python -m pytest backend/tests ml/tests
python docs/demonstration_evidence/evidence/tc01_ndvi.py
python docs/demonstration_evidence/evidence/tc02_ml.py
python docs/demonstration_evidence/evidence/tc02_demo_model.py
python docs/demonstration_evidence/evidence/tc03_pipeline.py
```

TC03 starts its own local API with in-memory storage. It never contacts Supabase, Firebase or Telegram. Raw outputs are in [evidence/](evidence/).
