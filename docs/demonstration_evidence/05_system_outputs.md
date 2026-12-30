# 5. System Outputs

> **Only section 5.2 uses recorded leaf readings** (357, uncalibrated). **All other sensor values are SIMULATED:** they show that the system works, not how any plant is doing. Simulated plants have IDs starting with `SIM-`.

| Output | Available | Type |
|---|---|---|
| Sensor readings | 20 records | Simulated |
| Leaf readings for ML | 357 records | Recorded 25 and 27 Dec 2026, uncalibrated |
| NDVI values | Yes | Calculated from simulated counts |
| ML classification results | Yes | From recorded leaf readings |
| API responses | Yes | Real responses from the local API |
| Database records | 19 exported rows | In-memory storage, simulated |
| Dashboard screenshots | 7 pages + 2 ML results | Real dashboard; simulated and recorded data |
| ML performance metrics | Yes | Proof of concept, small dataset |

## 5.1 Sensor readings and NDVI

Record 1 comes from the firmware's stub values; the others are the latest made-up row for each plant.

| Plant | Temp (°C) | Humidity (%) | Soil (%) | Red refl. (%) | NIR refl. (%) | NDVI | Dashboard rule |
|---|---|---|---|---|---|---|---|
| SIM-FW | 24.5 | 62.3 | 42.1 | 54.73 | 80.76 | 0.192 | Stressed |
| SIM-P01 | 29.6 | 59.8 | 60.7 | 5.99 | 48.89 | 0.782 | Healthy |
| SIM-P02 | 29.7 | 61.5 | 60.3 | 5.83 | 47.79 | 0.783 | Healthy |
| SIM-P03 | 29.7 | 62.0 | 34.2 | 10.66 | 39.66 | 0.577 | Healthy |
| SIM-P04 | 28.8 | 61.5 | 34.0 | 9.33 | 39.61 | 0.619 | Healthy |
| SIM-P05 | 29.2 | 60.5 | 13.5 | 17.62 | 28.01 | 0.228 | Moderate |
| SIM-P06 | 29.5 | 58.4 | 15.7 | 17.29 | 31.05 | 0.285 | Moderate |

## 5.2 ML classification

Three models were trained on 27 Dec 2026 to separate healthy from unhealthy (infected or draught) leaves. The 357 readings form 14 groups of repeats. Each group was tested by a model that had not seen it.

| Model | Accuracy | F1 score | Reading groups correct |
|---|---|---|---|
| Logistic Regression | 99.4 % | 0.994 | 12 of 14 |
| **Random Forest (selected)** | **100 %** | **1.000** | **14 of 14** |
| XGBoost | 99.7 % | 0.997 | 13 of 14 |
| Control: LED-off readings only | 92.4 % | 0.920 | 13 of 14 |

Confusion matrix, Random Forest:

| | Predicted healthy | Predicted unhealthy |
|---|---|---|
| **Actually healthy** | 150 | 0 |
| **Actually unhealthy** | 0 | 207 |

**This is not field accuracy.** LED-off readings hold almost no leaf information but still score 92.4 %, so the conditions on each day affect the result. Details are in the Machine Learning Report.

![Healthy leaf session with ML verdict, recorded data](evidence/screenshots/ml_healthy.png)

![Infected leaf session with ML verdict, recorded data](evidence/screenshots/ml_infected.png)

## 5.3 API responses

| Request | Response | File |
|---|---|---|
| `GET /api/health` | 200, healthy | [01](evidence/api_responses/01_health.json) |
| Device record that was sent | – | [02](evidence/api_responses/02_device_payload.json) |
| `POST /api/sensor-data` | 201 stored | [03](evidence/api_responses/03_post_created.json) |
| Same record again | 409 duplicate | [04](evidence/api_responses/04_post_duplicate.json) |
| NDVI without reflectance | 400 rejected | [05](evidence/api_responses/05_post_invalid.json) |
| `GET /api/sensor-data/latest` | 200 | [06](evidence/api_responses/06_latest_reading.json) |
| `GET /api/plants/summaries` | 200, 7 plants | [07](evidence/api_responses/07_plant_summaries.json) |
| `GET /api/alerts` | 200, 6 "no recent reading" alerts | [08](evidence/api_responses/08_alerts.json) |
| `GET /api/system/status` | 200, ESP32 "unknown" | [09](evidence/api_responses/09_system_status.json) |

## 5.4 Database records

[simulated_database_export.csv](evidence/simulated_database_export.csv) holds the 19 stored rows, exported through the API. Storage was in memory. **A row in the live Supabase table is still to be shown.**

## 5.5 Dashboard screenshots

Taken on 27 Dec 2026 from the project's dashboard connected to the local test API, before the ML Model page was added.

**Overview** – NDVI, status, alerts, trends. "ESP32 not reported" is correct: no device was connected.
![Overview page, simulated data](evidence/screenshots/overview.png)

**History** – all 20 records. The last column is headed "Raw NDVI estimate" although these rows hold calibrated-format NDVI; the heading is a small display error.
![History page, simulated data](evidence/screenshots/history.png)

**Optical Sensing** – raw signal, reflectance and NDVI.
![Optical Sensing page, simulated data](evidence/screenshots/optical.png)

Other pages: [Plants](evidence/screenshots/plants.png) · [Environment](evidence/screenshots/environment.png) · [Alerts](evidence/screenshots/alerts.png) · [System](evidence/screenshots/system.png)

## 5.6 Still to add

- [ ] Photograph of the assembled device with a leaf in the mount
- [ ] Serial monitor output from the ESP32
- [ ] System page showing the device online
- [ ] Supabase table row for a real reading
- [ ] ML metrics from calibrated readings of more plants
