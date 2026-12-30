"""TC03: device JSON -> API -> storage -> read back. Starts its own API on 127.0.0.1 with IN-MEMORY storage,
so no cloud database or Telegram chat is touched. All values are SIMULATED.
Usage (repository root): python docs/demonstration_evidence/evidence/tc03_pipeline.py [--hold]
--hold keeps the API running afterwards so capture_dashboard.mjs can photograph the dashboard."""
import csv
import io
import json
import os
import secrets
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

from firmware_host import HERE, REPO, build

PORT = 5055
BASE = f"http://127.0.0.1:{PORT}/api"
KEY = os.environ.get("TC03_KEY") or secrets.token_urlsafe(16)  # throwaway, only for this run
OUT = HERE / "api_responses"
failures = 0


def call(method, path, body=None, key=None):
    headers = {"Content-Type": "application/json", **({"X-API-Key": key} if key else {})}
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, data, headers, method=method), timeout=10) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def check(name, ok, detail=""):
    global failures
    failures += not ok
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{'  -> ' + str(detail) if detail != '' else ''}", flush=True)


def save(name, text):
    OUT.mkdir(exist_ok=True)
    (OUT / name).write_text(json.dumps(json.loads(text), indent=2) + "\n", encoding="utf-8")


env = {**os.environ, "STORAGE_BACKEND": "memory", "FLASK_ENV": "development", "API_HOST": "127.0.0.1",
       "API_PORT": str(PORT), "CORS_ORIGIN": "http://localhost:4173", "INGEST_API_KEY": KEY, "SUPABASE_URL": "",
       "SUPABASE_SERVICE_ROLE_KEY": "", "TELEGRAM_BOT_TOKEN": "", "TELEGRAM_CHAT_ID": ""}
api = subprocess.Popen([sys.executable, "-c", "from backend.app import main; main()"], cwd=REPO, env=env,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):
        try:
            status, body = call("GET", "/health")
            break
        except OSError:
            time.sleep(0.5)
    else:
        sys.exit("API did not start")
    print("TC03 - device JSON -> API -> storage -> read back (SIMULATED values, in-memory storage)")
    check("API healthy on memory storage", status == 200 and json.loads(body)["data"]["storage_backend"] == "memory")
    save("01_health.json", body)

    stamp = datetime.now(timezone.utc)
    out = subprocess.run([build(), "payload", f"VIKASA-SIM-FW-B1-{stamp:%H%M%S}-001", "SIM-FW", f"{stamp:%Y-%m-%dT%H:%M:%SZ}"],
                         text=True, capture_output=True, check=True).stdout
    payload = json.loads(next(l for l in out.splitlines() if l.startswith("PAYLOAD"))[8:])
    save("02_device_payload.json", json.dumps(payload))
    check("firmware code produced valid JSON", True, f"{len(payload)} fields, NDVI {payload['ndvi']}")

    status, body = call("POST", "/sensor-data", payload)
    check("write without API key refused (401)", status == 401, status)
    started = time.perf_counter()
    status, body = call("POST", "/sensor-data", payload, KEY)
    check("reading stored (201)", status == 201, f"{status} in {(time.perf_counter() - started) * 1000:.0f} ms on localhost")
    save("03_post_created.json", body)
    status, body = call("POST", "/sensor-data", payload, KEY)
    check("same reading_id refused (409)", status == 409, status)
    save("04_post_duplicate.json", body)
    bad = {k: v for k, v in payload.items() if "reflectance" not in k} | {"reading_id": "VIKASA-SIM-BAD-001"}
    status, body = call("POST", "/sensor-data", bad, KEY)
    check("NDVI without reflectance refused (400)", status == 400, status)
    save("05_post_invalid.json", body)

    status, body = call("GET", "/sensor-data/latest?plant_id=SIM-FW")
    stored = json.loads(body)["data"]
    sent = {k: v for k, v in payload.items() if k not in ("test_only", "timestamp")}
    check("read-back equals what was sent", status == 200 and all(stored[k] == v for k, v in sent.items()))
    save("06_latest_reading.json", body)
    check("test_only marker kept in storage", "test_only" in stored, "dropped by the API schema" if "test_only" not in stored else "")

    codes = []
    with open(HERE / "simulated_dataset.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            row = {k: v for k, v in row.items() if v != ""}
            row |= {"plant_id": "SIM-" + row["plant_id"], "reading_id": row["reading_id"].replace("VIKASA-", "VIKASA-SIM-")}
            codes.append(call("POST", "/sensor-data", row, KEY)[0])
    check("18 simulated rows stored", codes == [201] * 18)
    status, body = call("GET", "/readings?limit=1000")
    check("history lists all 19 readings", json.loads(body)["data"]["total"] == 19)
    save("07_plant_summaries.json", call("GET", "/plants/summaries")[1])
    save("08_alerts.json", call("GET", "/alerts")[1])
    save("09_system_status.json", call("GET", "/system/status")[1])
    status, body = call("GET", "/readings/export.csv")
    rows = list(csv.DictReader(io.StringIO(body)))
    check("CSV export holds 19 rows x 24 columns", len(rows) == 19 and len(rows[0]) == 24)
    (HERE / "simulated_database_export.csv").write_text(body, encoding="utf-8", newline="")
    print(f"TC03 failed checks: {failures}", flush=True)
    if "--hold" in sys.argv:
        print("API held open; stop with Ctrl+C", flush=True)
        api.wait()
finally:
    api.terminate()
