# 1. Working Artefact

**CropSense** is the project name; the software in this repository is called **Vikāsa**.
Checked on 27 Dec 2026 against commit `2b85a07`; ML and test results updated against `67dc92a` (branch `feature/device-ops`).

**Summary:** the software chain works end to end with simulated values. A first ML model, trained on 357 recorded leaf readings, runs in the API and dashboard. It is a proof of concept: the readings are uncalibrated, and a live reading from the purchased board is still pending.

## 1.1 System architecture

```mermaid
flowchart LR
    subgraph Device["Sensor device"]
        LED["Red 660 nm + NIR 850 nm LEDs"] --> LEAF["Leaf"] --> PD["2 x BPW34 photodiodes"]
        PD --> ADS["ADS1115 16-bit ADC"]
        ADS -->|I2C 0x48| ESP["ESP32"]
        DHT["DHT22"] --> ESP
        SOIL["Soil moisture sensor"] --> ESP
        LDR["LDR (GL5528)"] --> ESP
    end
    ESP -->|"Wi-Fi, HTTP(S) JSON + API key"| API["Flask API + validation"]
    API --> DB[("Supabase PostgreSQL\n(in-memory for tests)")]
    DB --> API
    API --> WEB["React dashboard"]
    API -.->|optional| TG["Telegram alerts"]
    API --> ML["Random Forest model\n(demo)"]
    ML -->|verdict| WEB
```

## 1.2 Measurement workflow

```mermaid
flowchart TD
    A["Every 5 min"] --> B{"Clock synced by NTP?"}
    B -- No --> A
    B -- Yes --> C["LEDs off: read dark values"]
    C --> D["LEDs on: read leaf values"]
    D --> E{"White-card reference stored?"}
    E -- Yes --> F["Reflectance, then NDVI"]
    E -- No --> G["Raw counts only, no NDVI"]
    F --> H["Read DHT22, soil, LDR"]
    G --> H
    H --> I["Validate, build JSON, send"]
    I --> J{"API checks"}
    J -- "201 stored" --> K["Dashboard updates (polls every 5 s)"]
    J -- "400 / 401 / 409" --> L["Rejected with reason"]
```

## 1.3 Sensor interfacing (as coded in the firmware)

| Sensor | Interface | Firmware pin | Note |
|---|---|---|---|
| BPW34 red / NIR | ADS1115 AIN0 / AIN1 | I²C SDA 4, SCL 5 | ±4.096 V range, 128 samples/s |
| Dark readings | ADS1115 AIN2 / AIN3 | same bus | See issue 2 below |
| Red LED / NIR LED | GPIO | 6 / 7 | Both switched on together |
| DHT22 | One-wire digital | 10 | Temperature, humidity |
| Soil moisture | ESP32 ADC | 2 | Placeholder limits: dry 3000, wet 1000 |
| LDR | ESP32 ADC | 3 | Raw count only |

Source: `hardware/firmware/include/config.h`, `hardware/firmware/src/hardware_interfaces.cpp`.

## 1.4 NDVI calculation

1. Reflectance (%) = (leaf − dark) ÷ (white reference − dark) × 100, for each band
2. NDVI = (NIR − Red) ÷ (NIR + Red)

NDVI is sent only when a white-card reference is stored. The API rejects an NDVI that arrives without both reflectance values. Verified in [TC01](04_test_cases.md).

## 1.5 Stress detection

| Method | State |
|---|---|
| NDVI threshold rule on the dashboard: ≥ 0.5 healthy, 0.2–0.5 moderate, below 0.2 stressed | Works. The limits are assumed, not tuned on real plants. Shows "Needs calibration" when no white card has been measured |
| ML classifier (healthy / unhealthy) | **Works as a demo.** Random Forest, selected from three models, trained on 357 readings and connected to the API and dashboard. Gives no verdict for readings unlike the training data |

## 1.6 Cloud communication and dashboard

- **API:** Flask with Pydantic validation, API-key-protected writes, duplicate detection, CSV export, device check-in and remote calibrate command.
- **Database:** Supabase table `public.readings`, 25 columns. A Render + Supabase + Vercel deployment guide exists (`docs/deployment.md`).
- **Dashboard:** 9 pages: Overview, Plants, Optical Sensing, ML Model, Environment, History, Alerts, Dataset Inspector, System. The public site (vikasa-rosy.vercel.app) loads, but its build has no cloud API address, so it opens with labelled demo data.

## 1.7 Feature status

| Feature | Status | Basis |
|---|---|---|
| Components purchased | Done | Procurement record, 23 Nov 2026 |
| 3D-printed leaf mount | Done, needs changes | Design review, 4 Dec 2026 |
| NDVI code (firmware and Python) | Working | TC01 |
| Validation, API key, duplicate check | Working | TC03, 99 backend tests |
| Dashboard with live refresh | Working | TC03, screenshots |
| Firmware for ESP32-C3 | Compiles, not run on a board here | [automated_tests.txt](evidence/automated_tests.txt) |
| White-card calibration | Coded, not tried on hardware | Firmware and API code |
| Supabase storage | Coded, tested with mocks only | 15 tests; live database not checked |
| Telegram alerts | Coded, not tried with a real bot | Backend code |
| ML classification | Working as a demo: 14 of 14 reading groups correct | Machine Learning Report, 5 ML tests |
| OLED, buzzer, indicator LEDs, battery | Bought, not used by the main firmware | Code search |
| Leaf readings | 357 recorded, uncalibrated, one plant ID | vikasa_demo_readings.csv |
| Live reading on the purchased board, field trial | **Pending** | Not yet done |

## 1.8 Fix before the live demonstration

These come from comparing the firmware with the purchase record. No code was changed.

1. **Board mismatch.** The firmware is built for an **ESP32-C3**; the purchase record lists a **38-pin ESP32**. The C3 program will not run on it. The pins must also change: on a standard ESP32, GPIO 6, 7 and 10 belong to the flash chip, GPIO 3 has no ADC, and GPIO 2 cannot be read as an analogue input while Wi-Fi is on. If the team has a GLYPH C3 board, this does not apply.
2. **Dark readings use the wrong inputs.** Dark values are read from AIN2/AIN3, but only two photodiodes were bought and they sit on AIN0/AIN1. Unless AIN2/AIN3 are wired to the same photodiodes, the dark value is meaningless. Reading AIN0/AIN1 with the LEDs off fixes this.
3. **Red and NIR are not separated.** Both LEDs are on during a reading, and a plain BPW34 responds to both colours. Each channel therefore sees a mixture. Switch on one LED at a time.
4. **Load resistor.** The firmware assumes 100 kΩ, and the team uses 100 kΩ, as listed in the purchase record.
5. **White reference card** is required for calibration but is not in the purchase record.
