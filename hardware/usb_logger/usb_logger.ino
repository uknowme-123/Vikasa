// USB logger for the 38-pin ESP32: prints one DATA line about every 2 s for scripts/usb_bridge.py.
// DATA,<red on>,<NIR on>,<red off>,<NIR off>,<red ref>,<NIR ref>,<red refl>,<NIR refl>,<NDVI>,
//      <temperature C>,<humidity %>,<soil raw>,<light raw>        a failed DHT22 read prints nan
// ML,<P(unhealthy)>,<microseconds>     result of the Random Forest running on this board, nan = no verdict
// Accepts: DRIFT,<red>,<NIR>   shift of the empty sensor in counts; no live verdict until the bridge sends it
//          TEST,<red refl>,<NIR refl>   answers with an ML line, to compare the board with scikit-learn
#include <Wire.h>
#include <Adafruit_ADS1X15.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>
#include <algorithm>
#include "model.h"

const int SDA_PIN = 21, SCL_PIN = 22;
const int NIR_LED = 32, RED_LED = 33;
const int DHT_PIN = 4, SOIL_PIN = 34, LDR_PIN = 35;
const float REFERENCE = 20000;  // placeholder, not a measured white card

Adafruit_ADS1115 ads;
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
DHT dht(DHT_PIN, DHT22);
float driftRed = NAN, driftNir = NAN;
float recentRed[5], recentNir[5];  // same smoothing as scripts/usb_bridge.py
int readings = 0;

// Both LEDs together, like the sketch the ML data was recorded with. NIR light leaks into the red sensor
// this way: light them one at a time only together with new training data.
void setLeds(bool on) {
  digitalWrite(NIR_LED, on);
  digitalWrite(RED_LED, on);
}

float readAds(int channel) {
  long sum = 0;
  for (int i = 0; i < 10; i++) {
    sum += ads.readADC_SingleEnded(channel);
    delay(5);
  }
  return sum / 10.0;
}

int readAnalog(int pin) {
  long sum = 0;
  for (int i = 0; i < 16; i++) sum += analogRead(pin);
  return sum / 16;
}

float recentMedian(const float* values) {
  int n = min(readings, 5);
  float sorted[5];
  std::copy(values, values + n, sorted);
  std::sort(sorted, sorted + n);
  return n % 2 ? sorted[n / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

double classify(double red, double nir) {
  unsigned long start = micros();
  double score = unhealthyScore(red, nir);
  unsigned long took = micros() - start;
  Serial.printf("ML,%.6f,%lu\n", score, took);
  return score;
}

void answerCommands(unsigned long ms) {
  for (unsigned long start = millis(); millis() - start < ms; delay(1)) {
    while (Serial.available()) {
      String line = Serial.readStringUntil('\n');
      double red, nir;
      if (sscanf(line.c_str(), "TEST,%lf,%lf", &red, &nir) == 2) classify(red, nir);
      else if (sscanf(line.c_str(), "DRIFT,%lf,%lf", &red, &nir) == 2) driftRed = red, driftNir = nir;
    }
  }
}

void show(float red, float nir, float ndvi, float t, float h, double score) {
  oled.clearDisplay();
  oled.setCursor(0, 0);
  oled.println("CROP SENSOR");
  oled.println("---------------------");
  oled.printf("RED %.4f\nNIR %.4f\nNDVI %.3f\n", red, nir, ndvi);
  if (isnan(driftRed)) oled.println("ML set empty level");
  else if (isnan(score)) oled.println("ML no verdict");
  else oled.printf("ML %s %.0f%%\n", score >= 0.5 ? "UNHEALTHY" : "HEALTHY", 100 * (score >= 0.5 ? score : 1 - score));
  if (isnan(t) || isnan(h)) oled.print("Temp --");
  else oled.printf("%.1f C  %.0f %%", t, h);
  oled.display();
}

void setup() {
  Serial.begin(115200);
  pinMode(NIR_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);
  setLeds(false);
  Wire.begin(SDA_PIN, SCL_PIN);
  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  oled.setTextColor(SSD1306_WHITE);
  dht.begin();
  while (!ads.begin(0x48)) {
    Serial.println("ERROR: ADS1115 not detected!");
    delay(1000);
  }
  ads.setGain(GAIN_ONE);
  Serial.println("LOGGER READY");
}

void loop() {
  setLeds(false);
  delay(150);
  float redOff = readAds(0), nirOff = readAds(1);
  setLeds(true);
  delay(150);
  float redOn = readAds(0), nirOn = readAds(1);
  setLeds(false);

  float red = (redOn - redOff) / (REFERENCE - redOff);
  float nir = (nirOn - nirOff) / (REFERENCE - nirOff);
  float ndvi = red >= 0 && nir >= 0 && red + nir > 0 ? (nir - red) / (nir + red) : 0;
  float t = dht.readTemperature(), h = dht.readHumidity();

  Serial.printf("DATA,%.2f,%.2f,%.2f,%.2f,%.2f,%.2f,%.6f,%.6f,%.6f,%.1f,%.1f,%d,%d\n", redOn, nirOn, redOff, nirOff,
                REFERENCE, REFERENCE, red, nir, ndvi, t, h, readAnalog(SOIL_PIN), readAnalog(LDR_PIN));

  recentRed[readings % 5] = redOn - redOff;
  recentNir[readings % 5] = nirOn - nirOff;
  readings++;
  double score = NAN;
  if (!isnan(driftRed))
    score = classify((recentMedian(recentRed) - driftRed) / (REFERENCE - redOff),
                     (recentMedian(recentNir) - driftNir) / (REFERENCE - nirOff));
  show(red, nir, ndvi, t, h, score);
  answerCommands(1000);
}
