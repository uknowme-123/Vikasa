// Vikāsa ESP32 Firmware - Example Secrets Configuration
// COPY THIS FILE TO secrets.h AND FILL IN YOUR VALUES
// NEVER COMMIT secrets.h TO VERSION CONTROL
//
// Add secrets.h to .gitignore

#ifndef SECRETS_H
#define SECRETS_H

// Wi-Fi Credentials
#define WIFI_SSID "YOUR_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"

// Flask API Configuration
#define API_BASE_URL "http://YOUR_API_HOST:5000/api"
// Must match INGEST_API_KEY in the backend .env (required outside development)
#define API_KEY "CHANGE_ME_LONG_RANDOM_STRING"

// Needed only when API_BASE_URL starts with https:// (a hosted backend such as Render).
// Paste the PEM of the root certificate that signs your API host. To get it: open the API URL in
// Chrome, click the padlock > Connection is secure > Certificate details, select the top
// certificate in the chain, Export (Base-64 PEM). Without it the device refuses HTTPS rather
// than sending the API key to an unverified server.
// #define API_ROOT_CA \
//     "-----BEGIN CERTIFICATE-----\n" \
//     "MIIF...one quoted string per PEM line...\n" \
//     "-----END CERTIFICATE-----\n"

// Device Identification
#define DEVICE_PLANT_ID "PLANT-001"
#define DEVICE_SESSION_ID "SESSION-001"
#define DEVICE_OPERATOR_ID "OPERATOR-001"

// Wiring: required for the 38-pin ESP32 (env esp32dev), ignored on the GLYPH C3.
// Soil and light must be on GPIO 32-39; -1 means not wired. The LEDs always switch together.
#define PIN_I2C_SDA 21
#define PIN_I2C_SCL 22
#define PIN_RED_LED 33
#define PIN_NIR_LED 32
#define PIN_DHT22 -1
#define PIN_SOIL_MOISTURE -1
#define PIN_AMBIENT_LIGHT -1

// Time between readings; 2000 for a live demo, 300000 for monitoring
#define MEASUREMENT_INTERVAL_MS 300000

// Network Timeouts (milliseconds)
#define WIFI_CONNECT_TIMEOUT_MS 15000
#define WIFI_RECONNECT_INTERVAL_MS 30000
#define HTTP_REQUEST_TIMEOUT_MS 10000
#define HTTP_MAX_RETRIES 3
#define HTTP_RETRY_DELAY_MS 2000

// NTP Configuration (optional - for timestamp synchronization)
#define NTP_SERVER "pool.ntp.org"
#define NTP_TIMEZONE_OFFSET_SEC 0  // UTC offset in seconds
#define NTP_SYNC_INTERVAL_MS 3600000  // 1 hour

// Development Mode
// Set to 1 to enable development mode (test payloads only, no production data)
#define DEVELOPMENT_MODE 0

#endif // SECRETS_H