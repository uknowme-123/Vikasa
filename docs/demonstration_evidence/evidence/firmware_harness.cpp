// Runs the project's real firmware code on a PC (no ESP32). Built by tc01_ndvi.py and tc03_pipeline.py.
//   harness calc     stdin: "red nir red_dark nir_dark red_ref nir_ref" per line -> "valid red% nir% ndvi"
//   harness payload  <reading_id> <plant_id> <iso_time> -> JSON built from the firmware's DEVELOPMENT_MODE stub values
#include "hardware_interfaces.h"
#include "sensor_data.h"

static OpticalReading adc(int raw) {
    OpticalReading r = {};
    r.valid = true;
    r.adc_raw = (uint16_t)raw;
    return r;
}

int main(int argc, char** argv) {
    if (argc == 2 && !strcmp(argv[1], "calc")) {
        int v[6];
        while (scanf("%d %d %d %d %d %d", v, v + 1, v + 2, v + 3, v + 4, v + 5) == 6) {
            OpticalReading r[6];
            for (int i = 0; i < 6; i++) r[i] = adc(v[i]);
            ReflectanceResult c = calculate_reflectance(&r[0], &r[1], &r[2], &r[3], &r[4], &r[5]);
            printf("RESULT %d %.4f %.4f %.4f\n", c.valid, c.red_reflectance_pct, c.nir_reflectance_pct, c.ndvi);
        }
        return 0;
    }
    if (argc != 5 || strcmp(argv[1], "payload")) return 2;
    SensorSuiteReading hw = hardware_dev_read_all();
    SensorReading out;
    init_sensor_reading(&out);
    strncpy(out.reading_id, argv[2], MAX_READING_ID_LEN);
    strncpy(out.plant_id, argv[3], MAX_PLANT_ID_LEN);
    strncpy(out.timestamp, argv[4], sizeof(out.timestamp) - 1);
    strncpy(out.session_id, "SIM-TC03", MAX_SESSION_ID_LEN);
    strncpy(out.operator_id, "TC03-SCRIPT", MAX_OPERATOR_ID_LEN);
    set_notes(&out, "SIMULATED - firmware development-mode stub values");
    set_red_raw(&out, hw.red_raw.adc_raw);
    set_nir_raw(&out, hw.nir_raw.adc_raw);
    set_red_dark(&out, hw.red_dark.adc_raw);
    set_nir_dark(&out, hw.nir_dark.adc_raw);
    set_red_reference(&out, hw.red_reference.adc_raw);
    set_nir_reference(&out, hw.nir_reference.adc_raw);
    set_red_reflectance(&out, hw.reflectance.red_reflectance_pct);
    set_nir_reflectance(&out, hw.reflectance.nir_reflectance_pct);
    set_ndvi(&out, hw.reflectance.ndvi);
    set_temperature_c(&out, hw.dht22.temperature_c);
    set_humidity_pct(&out, hw.dht22.humidity_pct);
    set_soil_moisture_raw(&out, hw.soil.raw_adc);
    set_soil_moisture_pct(&out, hw.soil.moisture_pct);
    set_ambient_light_raw(&out, hw.ambient.raw_adc);
    char json[MAX_JSON_PAYLOAD_SIZE];
    if (!serialize_sensor_reading(&out, json, sizeof(json))) return 1;
    printf("PAYLOAD %s\n", json);
    free_sensor_reading(&out);
    return 0;
}
