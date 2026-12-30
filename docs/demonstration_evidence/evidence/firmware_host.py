"""Compile the unmodified firmware sources for this PC, with empty stand-ins for the Arduino libraries."""
import os
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]

STUBS = {
    "Arduino.h": r"""#pragma once
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
static inline uint32_t millis() { return 0; }
static inline void delay(int) {}
static inline void pinMode(int, int) {}
static inline void digitalWrite(int, int) {}
static inline int analogRead(int) { return 0; }
struct SerialStub {
    template <class... A> void printf(const char*, A...) {}
    void println(const char*) {}
};
static SerialStub Serial;
""",
    "secrets.h": "#pragma once\n",  # found before config/secrets.h, so the board's own settings are not used
    "HardwareSerial.h": "#pragma once\n",
    "Wire.h": """#pragma once
struct WireStub {
    bool begin(int, int) { return true; }
    void beginTransmission(int) {}
    int endTransmission() { return 0; }
    void end() {}
};
static WireStub Wire;
""",
    "DHT.h": """#pragma once
#define DHT22 22
struct DHT { DHT(int, int) {} void begin() {} float readHumidity() { return NAN; } float readTemperature() { return NAN; } };
""",
    "Adafruit_ADS1X15.h": """#pragma once
enum adsGain_t { GAIN_TWOTHIRDS, GAIN_ONE, GAIN_TWO, GAIN_FOUR, GAIN_EIGHT, GAIN_SIXTEEN };
enum { RATE_ADS1115_8SPS, RATE_ADS1115_16SPS, RATE_ADS1115_32SPS, RATE_ADS1115_64SPS,
       RATE_ADS1115_128SPS, RATE_ADS1115_250SPS, RATE_ADS1115_475SPS, RATE_ADS1115_860SPS };
struct Adafruit_ADS1115 {
    bool begin(int, void*) { return true; }
    void setGain(adsGain_t) {}
    void setDataRate(int) {}
    int16_t readADC_SingleEnded(int) { return 0; }
    float computeVolts(int16_t raw) { return raw * 4.096f / 32768; }
};
""",
}


def build() -> str:
    out = Path(tempfile.mkdtemp(prefix="cropsense_fw_"))
    for name, text in STUBS.items():
        (out / name).write_text(text)
    fw = REPO / "hardware" / "firmware"
    exe = out / ("harness.exe" if os.name == "nt" else "harness")
    subprocess.run(["g++", "-std=gnu++1z", "-DDEVELOPMENT_MODE=1", "-DUNIT_TEST=1", f"-I{out}", f"-I{fw / 'include'}",
                    str(HERE / "firmware_harness.cpp"), str(fw / "src" / "hardware_interfaces.cpp"),
                    str(fw / "src" / "sensor_data.cpp"), "-o", str(exe)], check=True)
    return str(exe)
