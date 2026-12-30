# 2. Field Results

**Status: PARTIAL. 357 leaf readings are recorded, but they are not calibrated. Calibrated field readings from more plants are pending.**

## 2.1 What was searched

| Place | Found |
|---|---|
| `data/raw/demo/vikasa_demo_readings.csv` | **357 recorded leaf readings**, 25 and 27 Dec 2026, one plant ID (P01) |
| `data/raw/hardware/` | One template with headings only, 0 rows |
| `docs/dataset_audit.md` | Written before these readings were added; says 0 rows |
| Firmware development mode | Fixed stub values, simulated |
| Dashboard demo mode | 4 demo rows, labelled as demo |
| `vikasa_sample_data.csv` (outside the repository) | 18 rows, each marked "SAMPLE ROW - NOT REAL DATA" |
| Public dashboard | Demo mode, no live readings |

The live Supabase database could not be checked because no credentials were available (and none were requested). If the team has readings there, export them with **Dataset Inspector → Download all readings**.

## 2.2 Recorded leaf readings

Average of each group of repeat readings, all marked plant P01:

| Group | Start | Condition seen | Readings | Red refl. (%) | NIR refl. (%) | NDVI | ML prediction |
|---|---|---|---|---|---|---|---|
| 1 | 25 Dec, 12:15 | Draught | 1 | 1.13 | 100.0 | 0.978 | Unhealthy |
| 2 | 25 Dec, 12:15 | Infected | 1 | 1.23 | 100.0 | 0.976 | Unhealthy |
| 3 | 25 Dec, 12:17 | Infected | 1 | 3.85 | 100.0 | 0.926 | Unhealthy |
| 4 | 25 Dec, 12:18 | Draught | 1 | 0.76 | 100.0 | 0.985 | Unhealthy |
| 5 | 25 Dec, 12:20 | Draught | 1 | 2.91 | 100.0 | 0.943 | Unhealthy |
| 6 | 25 Dec, 12:21 | Infected | 1 | 1.80 | 100.0 | 0.965 | Unhealthy |
| 7 | 25 Dec, 12:22 | Draught | 1 | 0.85 | 100.0 | 0.983 | Unhealthy |
| 8 | 25 Dec, 13:21 | Draught | 50 | 1.45 | 100.0 | 0.971 | Unhealthy |
| 9 | 25 Dec, 13:26 | Infected | 50 | 1.90 | 100.0 | 0.963 | Unhealthy |
| 10 | 25 Dec, 13:34 | Infected | 50 | 2.16 | 99.8 | 0.958 | Unhealthy |
| 11 | 25 Dec, 13:49 | Infected | 50 | 1.99 | 100.0 | 0.961 | Unhealthy |
| 12 | 27 Dec, 10:26 | Healthy | 50 | 0.35 | 100.0 | 0.993 | Healthy |
| 13 | 27 Dec, 10:32 | Healthy | 50 | 0.24 | 100.0 | 0.995 | Healthy |
| 14 | 27 Dec, 10:38 | Healthy | 50 | 0.44 | 100.0 | 0.991 | Healthy |

Each prediction comes from a Random Forest that was not trained on that group.

**How far these values can be trusted:**

- **Not calibrated.** The white reference is a fixed value of 20,000, not a white-card reading. NIR came out above 100 % in 334 of 357 readings and is capped at 100 %, so NDVI is close to 1 even for unhealthy leaves. Do not quote these as true NDVI values.
- **Different days.** Healthy leaves were measured on 27 Dec and unhealthy leaves on 25 Dec, so the model may partly be recognising the day.
- **Few groups.** Seven of the 14 groups hold a single reading.
- **One uncertain label.** The note for group 14 says "no issues noticed, but maybe infected". It was used as healthy.
- **Not recorded:** temperature, humidity and soil moisture.

## 2.3 Collecting calibrated data

Template: [field_observation_template.csv](field_observation_template.csv). It has the project's 24 columns plus `ml_prediction`.

**Before starting:** resolve items 1–3 in [Working Artefact 1.8](01_working_artefact.md#18-fix-before-the-live-demonstration). Otherwise the NDVI values will not be valid.

1. Calibrate with a white card, then calibrate the soil sensor in dry and fully wet soil.
2. Use at least 15 plants of one crop, about 5 each of healthy, moderate and severe.
3. Take one reading per plant per session, for about 10 sessions (about 150 readings).
4. Measure all three groups in every session, so the model cannot learn the weather instead of the stress.
5. Judge the plant **by eye first**, write `health_label` (`healthy`, `moderate` or `severe`) and the reason in `label_evidence`, and only then look at the NDVI.
6. Read one leaf 10 times in a row once per session, to measure repeatability.
7. Leave a value blank if it was not measured. Never write 0.
8. Write the dashboard's verdict in `ml_prediction`. Leave it blank when the dashboard gives no verdict.

Save finished files in `data/raw/hardware/` without the word "template" in the name, because the ML code skips such files. For photographs, note the plant ID, date and place.
