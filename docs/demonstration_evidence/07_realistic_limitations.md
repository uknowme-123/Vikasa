# 7. Realistic Limitations

Based on the code, the purchase record, the leaf-mount review and the tests of 27 Dec 2026.

| Area | Limitation in this project | Practical improvement |
|---|---|---|
| **Sensor accuracy and calibration** | No calibration has been recorded. Soil limits (3000 dry, 1000 wet) are placeholders. DHT22 is typically accurate to about ±0.5 °C and ±2–5 % humidity (datasheet class). Dark values are read from inputs that may have no photodiode. | Calibrate with a white card before each session; measure soil limits in dry and wet soil; read dark values on the same input with LEDs off; compare NDVI with a reference meter if BIT can lend one |
| **Red/NIR separation** | BPW34 detects both colours and both LEDs are on together, so the two channels mix. The mount has only one LED hole. | Light one LED at a time; add a second LED hole at equal distance |
| **External light** | The mount is open at the top, and light filament lets light through. The dark reading removes only steady light, not flicker or moving shadows. | Print in black, add a lid, take readings in shade, and average several dark/light pairs |
| **ML dataset and accuracy** | 357 uncalibrated readings with one plant ID; healthy and unhealthy leaves measured on different days. The model gets 14 of 14 groups right, but LED-off readings alone score 92.4 %, so field accuracy is unknown. NDVI cannot tell drought from disease or nutrient shortage. A model for one crop may fail on another. | Collect about 150 calibrated readings from 15 or more plants of one crop, measuring healthy and unhealthy leaves on the same day; split by plant; report F1 and confusion matrix; claim only the crop that was tested |
| **ESP32 computing** | The firmware already uses 70 % of its program space (916 KB of 1,311 KB) and 13 % of RAM. A large model will not fit easily. | Keep ML on the server, as now; later use a small decision tree on the device, or a larger program partition |
| **Internet** | If Wi-Fi is down, the reading is lost: there is no local storage. If the clock has not synced since start-up, no reading is taken. | Save unsent readings in flash and send them later; add an RTC module; consider LoRa for farms without Wi-Fi |
| **Power** | Wi-Fi stays on and there is no sleep mode. With the 2000 mAh battery, about **10–15 hours** (*estimated*: 7.4 Wh, 85 % converter efficiency, 80–120 mA at 5 V; not measured). | Deep sleep between readings; measure the real current; add a small solar panel |
| **Large-scale use** | One device measures one leaf spot on one plant. The dashboard loads the latest 1,000 readings, about 3.5 days for one device at 5-minute intervals. Device status is kept in server memory, so only one server process can run. No weatherproof case. | Share one handheld device across sample plants; add paging and daily averages; store device status in the database; add an enclosure |

## Defects found during testing

Recorded only. Application code was not changed.

| # | Defect | Effect | Suggested fix |
|---|---|---|---|
| 1 | Firmware gave NDVI = 0 when no light returned (fixed 28 Dec 2026) | A failed LED looked like a stressed plant | Load the fixed firmware on the board |
| 2 | `predict()` in the older ML trainer needs the label column | That code cannot classify new plants; the API and dashboard use newer code and are not affected | Prepare features without the label for prediction |
| 3 | API drops the `test_only` marker | Simulated data could mix with real data | Store the marker or reject such records in production |
| 4 | Firmware built for ESP32-C3, but a 38-pin ESP32 was bought | Program will not run on the purchased board | New board setting and pin map |

## Order of work

1. Correct board, pins, dark reading and LED sequence
2. Modify the mount, calibrate and check repeatability
3. Collect calibrated, labelled readings from more plants, then retrain and test the model
4. Add offline storage and sleep mode
5. Demonstrate to growers and collect feedback
