# 4. Test Cases

Run on 27 Dec 2026 on a Windows PC. **No physical hardware was available**, so hardware parts are marked pending. No production database was used.

| Test | Software result | Hardware / real-data result | Overall |
|---|---|---|---|
| TC01 NDVI calculation | **Pass**, after 1 defect was fixed | Pending | **Pass** |
| TC02 ML stress classification | **Pass**: model classifies unlabelled readings; 1 defect in the older code | 357 of 357 recorded readings correct; field accuracy pending | **Pass as a demo, with 1 defect** |
| TC03 End-to-end data flow | **Pass**; 1 marker is lost | ESP32 and Supabase pending | **Pass (simulated only)** |

---

## TC01 – NDVI calculation and verification

**Objective:** check that the firmware and the ML code calculate reflectance and NDVI correctly, and give no result when none is possible.

**Method:** the real firmware function `calculate_reflectance()` was compiled for the PC and compared with `ml/features/optical.py` and hand-worked answers (tolerance 0.001).

**Input parameters** (ADC counts; test values, not measurements):

| Case | Red | NIR | Red dark | NIR dark | Red ref | NIR ref |
|---|---|---|---|---|---|---|
| 1 Round numbers | 300 | 1700 | 100 | 100 | 4100 | 4100 |
| 2 Equal bands | 1100 | 1100 | 100 | 100 | 4100 | 4100 |
| 3 Red above NIR | 2100 | 1100 | 100 | 100 | 4100 | 4100 |
| 4 Firmware stub values | 2100 | 3200 | 45 | 52 | 3800 | 3950 |
| 5 Reference below dark | 300 | 1700 | 500 | 500 | 400 | 4100 |
| 6 No light in either band | 100 | 100 | 100 | 100 | 4100 | 4100 |

**Hand check, case 1:** Red = 200 ÷ 4000 = 5 %. NIR = 1600 ÷ 4000 = 40 %. NDVI = 35 ÷ 45 = **0.7778**.

| Case | Expected NDVI | Firmware | Python | Status |
|---|---|---|---|---|
| 1 | 0.7778 | 0.7778 | 0.7778 | Pass |
| 2 | 0.0000 | 0.0000 | 0.0000 | Pass |
| 3 | −0.3333 | −0.3333 | −0.3333 | Pass |
| 4 | 0.1921 | 0.1921 | 0.1921 | Pass |
| 5 | No result | No result | No result | Pass |
| 6 | No result | No result (was 0.0000 before the fix) | No result | Pass |
| 18 simulated rows | Stored NDVI | – | Largest difference 0.00005 | Pass |

**Defect found and fixed (28 Dec 2026):** when no light returned in either band (for example, failed LEDs), the firmware reported NDVI = 0 as valid, so the dashboard would have shown "Stressed" instead of a sensor fault. It now reports an error. Checked on a computer; the fixed firmware has not run on the board yet.

**Status: PASS, after 1 defect was fixed. Measurement on a real leaf: PENDING.**
**Evidence:** [tc01_output.txt](evidence/tc01_output.txt), [tc01_ndvi.py](evidence/tc01_ndvi.py)

---

## TC02 – ML-based plant stress classification

**Objective:** check whether the system can classify a leaf as healthy or unhealthy (infected or draught). Grading into moderate and severe is not covered yet.

**Input parameters:** red reflectance, NIR reflectance and NDVI. Random Forest, 100 trees. Data: 357 recorded, uncalibrated readings in 14 groups of repeats. Each group was tested by a model that had not seen it. Step 3 is an earlier dry run on 18 **made-up** rows.

| Step | Expected result | Actual result | Status |
|---|---|---|---|
| 1. Trained model available | At least 1 model | Random Forest saved and loaded | Pass |
| 2. Refuse training without real data | Clear refusal | Refused with reasons | Pass |
| 3. Dry run on made-up rows | Code runs and gives a class | Ran; 9 predictions produced | Pass (software only) |
| 4. Classify a reading with no label (demo model) | A class | Red 0.34 % → healthy; red 1.91 % → unhealthy (NIR 100 % in both) | Pass |
| 5. Reading unlike the training data | No verdict | No verdict (red 60 %, NIR 30 %) | Pass |
| 6. Accuracy on recorded readings | Accuracy and F1 | 357 of 357 correct, F1 score 1.000, 14 of 14 groups | Pass (proof of concept) |
| 7. Control: LED-off readings only | Near chance if day conditions had no effect | 92.4 % accuracy | **Warning** |
| 8. Same task with older `ml/training/trainer.py` | A class | `KeyError: 'health_label'` | **Fail** |
| 9. Accuracy on calibrated readings of new plants | Accuracy and F1 | Not measured | **Pending** |

**About step 3:** all 9 predictions matched, but the rows were invented with clearly separated groups. **This is not an accuracy result and must not be quoted as one.**

**About steps 6 and 7:** the score is **not field accuracy**. LED-off readings hold almost no leaf information but still score 92.4 %, so the conditions on each day affect the result.

**Defect found (step 8):** `predict()` in `ml/training/trainer.py` needs the answer column to be present. The API and dashboard are not affected, because they use the newer `ml/demo_model.py`.

**NDVI rule:** beside the ML verdict, the dashboard also uses fixed NDVI limits. The limits behave as coded (0.5 → healthy, 0.4999 → moderate, 0.1999 → stressed, uncalibrated → no verdict). On the made-up rows, the rule disagreed with 12 of 18 labels: it called all "moderate" rows healthy and all "severe" rows moderate. Neither side is real data, but it shows that the limits must be set from real plants.

**Status: PASS as a proof of concept, with 1 defect. Field accuracy: PENDING.**
**Evidence:** [tc02_demo_model_output.txt](evidence/tc02_demo_model_output.txt), [tc02_demo_model.py](evidence/tc02_demo_model.py), [tc02_output.txt](evidence/tc02_output.txt), [tc02_ndvi_rule_output.txt](evidence/tc02_ndvi_rule_output.txt), [tc02_ml.py](evidence/tc02_ml.py)

---

## TC03 – End-to-end transmission, storage and dashboard

**Objective:** check that a device reading is accepted, stored, read back unchanged and displayed.

**Input parameters:** one JSON record produced by the real firmware code using its built-in stub values (plant `SIM-FW`, NDVI 0.192, 24.5 °C, 62.3 %, soil 42.1 %), 18 made-up rows (`SIM-P01` to `SIM-P06`), and one more record sent while the dashboard was open. Local API with **in-memory storage**.

| Step | Expected result | Actual result | Status |
|---|---|---|---|
| Send without API key | 401 refused | 401 | Pass |
| Send valid reading | 201 stored | 201 in 8 ms (same PC) | Pass |
| Send the same reading again | 409 refused | 409 | Pass |
| Send NDVI without reflectance | 400 refused | 400 | Pass |
| Read back from storage | Same values | Same values | Pass |
| Store 18 more rows | 19 in history and CSV | 19 rows, 24 columns | Pass |
| Dashboard shows the reading | NDVI 0.192 | 0.192 shown | Pass |
| New reading appears without reload | Within about 5 s refresh | 5.2 s | Pass |
| Simulated marker kept | `test_only` stored | Marker dropped | **Fail** |
| ESP32 sends over Wi-Fi | 201 from device | Not run | **Pending** |
| Reading stored in Supabase | Row in cloud table | Not run | **Pending** |

**Defect found:** the firmware marks development data `test_only: true`, but the API drops the marker. Simulated readings sent to the real database would look like real ones. Until fixed, do not point development firmware at the production API.

**Status: PASS for the software path with simulated data. ESP32 and Supabase: PENDING.**
**Evidence:** [tc03_output.txt](evidence/tc03_output.txt), [API responses](evidence/api_responses/), [stored records](evidence/simulated_database_export.csv), [screenshots](05_system_outputs.md#55-dashboard-screenshots)

---

## Supporting automated tests

| Suite | Result |
|---|---|
| Backend (pytest) | 99 passed, 0 failed |
| ML (pytest) | 5 passed, 0 failed |
| Dashboard build and lint | Passed |
| Firmware compile for ESP32-C3 | Passed (release and development versions) |
| Firmware unit tests on a board | Not run |

Details: [automated_tests.txt](evidence/automated_tests.txt). Older project documents mention 57 backend tests; more have been added since.

## To complete the pending parts

1. Flash the corrected firmware, calibrate with the white card, and photograph the serial monitor and the System page showing the device online.
2. Use a **separate Supabase test project**, send one reading, and screenshot the table row and the dashboard together.
3. After calibration, measure one healthy and one stressed leaf 10 times each on the same day and enter the values in [Field Results](02_field_results.md).
