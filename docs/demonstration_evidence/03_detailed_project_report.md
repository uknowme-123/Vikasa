# 3. Detailed Project Report

**CropSense – Low-Cost IoT and ML-Based Plant Health Monitoring and Stress Detection System**
Second-year ECE Community/Societal Project, Bangalore Institute of Technology, 2026-27

## 3.1 Problem statement

Small growers usually notice plant stress only after leaves yellow or wilt, when some yield is already lost. Laboratory tests and commercial NDVI meters are too costly for them. A low-cost device is needed that measures leaf condition objectively and shows the result simply.

## 3.2 Objectives

| Objective | Status |
|---|---|
| Measure red and NIR leaf reflectance and compute NDVI | Code verified; 357 uncalibrated readings recorded; calibration pending |
| Record temperature, humidity, soil moisture and light | Drivers written; hardware test pending |
| Send readings over Wi-Fi to a validated database | Works with simulated data; live cloud check pending |
| Show current and past readings on a dashboard | Achieved |
| Classify plant stress using ML | First model working (healthy / unhealthy); more data needed |

## 3.3 Requirements

**Hardware:** ESP32 board, red (660 nm) and NIR (850 nm) LEDs, 2 BPW34 photodiodes, ADS1115 ADC, DHT22, soil moisture sensor, LDR, battery and charger, 3D-printed leaf mount, white reference card.

**Software:** C++/Arduino with PlatformIO; Python 3.11+, Flask, Pydantic; Supabase (PostgreSQL); React 18, TypeScript, Vite; pandas, scikit-learn and XGBoost.

## 3.4 Architecture and methodology

The system has three layers: **device → Flask API and database → web dashboard**. Diagrams are in [Working Artefact](01_working_artefact.md).

1. Read dark values, then leaf values; use the stored white-card reference.
2. Calculate reflectance and NDVI on the ESP32.
3. Read the environmental sensors and send one JSON record (every 5 minutes).
4. The API checks the key, ranges, time and duplicates, then stores the record.
5. The dashboard fetches new readings every 5 seconds.

## 3.5 NDVI and ML

A healthy leaf absorbs red light and reflects NIR, so NDVI is high. Stress reduces the difference.

> Reflectance = (leaf − dark) ÷ (reference − dark) × 100
> NDVI = (NIR − Red) ÷ (NIR + Red)

**Worked example (calculated):** red 5 %, NIR 40 % → (40 − 5) ÷ (40 + 5) = **0.778**.

**ML model:** inputs are red reflectance, NIR reflectance and NDVI; output is healthy or unhealthy (infected or draught). Logistic Regression, Random Forest and XGBoost were compared on 357 recorded readings in 14 groups of repeats. Each group was tested by a model that had not seen it. **Random Forest** gave the best F1 score and now runs in the API and dashboard.

**Next ML step:** use calibrated readings from at least 15 plants, split **by plant**, so the same plant never appears in both training and testing.

## 3.6 Cost

**Actual cost** (procurement record, invoice 1384, 23 Nov 2026):

| Item | Cost (₹) |
|---|---|
| ESP32 38-pin board | 308 |
| NIR and red LEDs (2 + 2) | 80 |
| BPW34 photodiode (2) | 130 |
| ADS1115 ADC | 136 |
| DHT22 and soil moisture sensor | 248 |
| GL5528 LDR (2) | 12 |
| 0.96" OLED display | 144 |
| Indicator LEDs (9) and buzzer | 85 |
| TP4056, MT3608, switch, JST connector | 133 |
| 3.7 V 2000 mAh battery | 125 |
| Breadboard, jumper wires, USB cable | 219 |
| Resistors, heat-shrink, binder clips | 100 |
| **Total (components only)** | **1,720** |

**Not included:** 3D printing (₹200; ₹1,920 with components), white reference card, field travel. Supabase, Render and Vercel are planned on their free plans.

## 3.7 Results and discussion

| Result | Value | Type |
|---|---|---|
| NDVI calculation against hand-worked answers | 6 of 6 cases correct in firmware (after a fix) and in Python | Calculated |
| Backend and ML automated tests | 104 of 104 passed | Software test |
| Device-format JSON → API → storage → dashboard | Worked; new reading shown after 5.2 s | Simulated data, one local PC |
| Firmware compile | Success; 70 % of program space, 13 % of RAM used | Build result |
| Leaf mount physical checks | 5 of 5 passed, approved "with changes" | Team review, 4 Dec 2026 |
| ML model (Random Forest) | 14 of 14 reading groups correct; F1 score 1.000 | Recorded readings, proof of concept |
| ML control (LED-off readings only) | 92.4 % accuracy | Shows that day conditions affect the result |
| Calibrated field NDVI, field ML accuracy | **Not available** | Pending |

The software and first ML model work on recorded readings. The ML result is not field accuracy: the dataset is small, has one plant ID, and healthy and unhealthy leaves were measured on different days. The main risk is now the optical hardware: the board, dark-reading and LED-separation issues in [section 1.8](01_working_artefact.md#18-fix-before-the-live-demonstration) must be solved before field values can be trusted. **No claim is made yet that CropSense detects stress reliably in the field.**

## 3.8 Community benefits and SDGs

Expected benefits are earlier warning, irrigation based on need, and a written record of plant condition. The project supports SDG 2, 6, 12 and 15. Details and a questionnaire are in [Beneficiary Connection](06_beneficiary_connection.md).

## 3.9 Conclusion

CropSense has a tested software platform and a full component set for ₹1,720. The NDVI method is implemented and checked, and a first ML model separates healthy from unhealthy leaves in the recorded readings. Next steps, in order: correct the firmware for the purchased board and photodiodes, calibrate, collect labelled readings from more plants, retrain and test the model, and take growers' feedback.
