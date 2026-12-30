# Deploying Vikāsa

Three free services: **Supabase** stores readings, **Render** runs the Flask API, **Vercel** serves
the dashboard. The ESP32 talks to the API over HTTPS. Do the steps in order; each one needs a
value from the one before.

## 1. Supabase (database)

1. Create a project at supabase.com.
2. SQL Editor → paste `backend/database/migrations/001_create_readings.sql` → Run.
3. Project Settings → API Keys: copy the **Project URL** and a **secret** key (`sb_secret_...`, or the
   older **service_role** key). It bypasses row security: it goes only into Render or your local
   `.env`, never into the dashboard, the firmware or a chat.
4. To use it from this PC: fill `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env`, run
   `.venv\Scripts\python scripts\check_supabase.py`, then set `STORAGE_BACKEND=supabase`.

## 2. Render (API)

1. Make a long random ingest key and keep it for steps 2, 4 and 6:
   `python -c "import secrets; print(secrets.token_urlsafe(32))"`
2. render.com → New → **Blueprint** → pick this repository. Render reads `render.yaml`.
3. Fill in the asked values:
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`: from step 1
   - `INGEST_API_KEY`: the key from 2.1
   - `CORS_ORIGIN`: leave as `http://localhost:5173` for now; set it after step 3
   - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`: leave empty unless you do step 5 now
4. When it is live, open `https://<your-service>.onrender.com/api/health`: it should say
   `"status": "healthy"` and `"storage_backend": "supabase"`.

Free plan: the service sleeps after 15 minutes with no requests and takes about a minute to wake.
The ESP32 checks in every minute, so it stays awake while the device runs.

## 3. Vercel (dashboard)

1. vercel.com → Add New → Project → this repository, **Root Directory `frontend`**.
   `frontend/vercel.json` already sets the build and page routing.
2. Environment variable `VITE_API_BASE_URL` = `https://<your-service>.onrender.com` (no `/api`).
3. Deploy, then back in Render set `CORS_ORIGIN` to the Vercel URL
   (e.g. `https://vikasa.vercel.app`, no trailing slash; comma-separate several) and redeploy.

## 4. ESP32 firmware

In `hardware/firmware/config/secrets.h` (copy of `secrets.example.h`, never committed):

```c
#define API_BASE_URL "https://<your-service>.onrender.com/api"
#define API_KEY "<the key from 2.1>"
#define API_ROOT_CA "-----BEGIN CERTIFICATE-----\n" ... "-----END CERTIFICATE-----\n"
```

For `API_ROOT_CA`, open the health URL in Chrome → padlock → Connection is secure → Certificate
details, select the **top** certificate in the chain, Export as Base-64 PEM, and paste it as one
quoted string per line ending in `\n`. Without it the firmware refuses HTTPS instead of sending
the key to an unverified server. If Render ever changes certificate authority, the device's
requests fail with `Heartbeat HTTP -1`; export the new root and reflash.

Flash with `pio run -e glyph_c3 -t upload` (38-pin ESP32: set the `PIN_` values in `secrets.h`, then use `-e esp32dev`). Within a minute the device appears under
**System Status → Devices** as online.

## 5. Telegram alerts (optional)

1. In Telegram, message **@BotFather** → `/newbot` → copy the token.
2. Send your new bot any message, then open
   `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `"chat":{"id": ...}`.
3. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Render and redeploy.

You get one message when a warning starts (device offline, no reading for 10 min, clock not
synced) and one when it clears. Calibration reminders are not sent.

## 6. Calibrate the optical sensor

System Status → Devices → follow the four steps on the card (white card under the sensor,
enter the ingest key, press Calibrate). The result shows within about a minute. The reference
is saved on the device and survives reboots; repeat it if you move the LEDs or photodiodes.

## Check it works

- [ ] `/api/health` healthy with `supabase`
- [ ] Dashboard opens on Vercel in API mode with no CORS error
- [ ] Device shows online with a Wi-Fi signal under System Status
- [ ] A new reading appears on the Overview within 5 minutes
- [ ] After calibration, new readings show a calibrated NDVI
- [ ] Unplug the device: Telegram says "Device offline" within ~4 minutes, and "Resolved" after
      you plug it back in
- [ ] Dataset Inspector → Download all readings (CSV) opens in the inspector without errors
