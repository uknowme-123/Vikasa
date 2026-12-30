"""Forward readings from the USB-connected ESP32 logger to the local API.

Usage: python scripts/usb_bridge.py [http://127.0.0.1:5000]
While this runs it holds the COM port; close it before uploading a sketch.
"""

import json
import math
import sys
import time
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from statistics import median
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import serial
from serial.tools.list_ports import comports

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.config import config
from backend.app.routes.operations import DRIFT_CORRECTED_FLAG, PLACEHOLDER_REFERENCE_FLAG

PLANT_ID = 'PLANT-001'  # shortcut: one plant per board, make it an argument when several plants are measured
WCH_VENDOR_ID = 0x1A86  # CH9102/CH340 USB-serial chip on the ESP32 board
PLACEHOLDER_REFERENCE = 20000  # constant compiled into the logger sketch, not a measured white card
# (red, NIR) shift of the empty-sensor signal since the demo model's data was recorded, or None when it has
# not been measured: readings are then shown without a health verdict. Was (225, -110) on 2026-12-28 until
# the wires were refitted that evening.
# shortcut: assumes that data was taken at the 09:31 baseline; re-measure the empty sensor whenever it,
# the tape or the cover moves, and drop this once a real white reference is measured.
DRIFT = None
CHECK_IN_SECONDS = 60  # the API calls a device offline after 3 minutes
SMOOTH_OVER = 5  # single red readings jump by about 100 counts
COUNTS = ('red_raw', 'nir_raw', 'red_dark', 'nir_dark', 'red_reference', 'nir_reference')
EXTRAS = ('temperature_c', 'humidity_pct', 'soil_moisture_raw', 'ambient_light_raw')


def parse_line(line: str) -> dict | None:
    """Reading fields from 'DATA,<6 ADC counts>,<red refl>,<nir refl>,<ndvi>[,<temperature>,<humidity>,<soil>,<light>]';
    None for boot text or a cut line."""
    tag, *parts = line.strip().split(',')
    if tag != 'DATA' or len(parts) not in (9, 13):
        return None
    try:
        values = [float(part) for part in parts]
    except ValueError:
        return None
    if not all(map(math.isfinite, values[:9])):
        return None
    # Capped to 0-100% like the firmware, and NDVI recomputed from the capped values
    red, nir = (min(max(value, 0), 1) for value in values[6:8])
    reading = {
        **{name: round(value) for name, value in zip(COUNTS, values)},
        'red_reflectance': red * 100, 'nir_reflectance': nir * 100,
        'ndvi': (nir - red) / (nir + red) if nir + red else None,
        # A failed DHT22 read arrives as nan and is left out
        **{name: round(value, 1) if name in EXTRAS[:2] else round(value)
           for name, value in zip(EXTRAS, values[9:]) if math.isfinite(value)},
        'notes': 'Live over USB',
    }
    if PLACEHOLDER_REFERENCE in (reading['red_reference'], reading['nir_reference']):
        reading['notes'] += f'; {PLACEHOLDER_REFERENCE_FLAG} ({PLACEHOLDER_REFERENCE})'
    return reading


def correct_drift(reading: dict, recent: deque) -> dict:
    """Reflectance from the median signal of the last readings, minus DRIFT if measured; raw counts stay as measured."""
    recent.append((reading['red_raw'] - reading['red_dark'], reading['nir_raw'] - reading['nir_dark']))
    red, nir = (
        min(max((median(signal) - drift) / (reading[f'{band}_reference'] - reading[f'{band}_dark']), 0), 1)
        for band, signal, drift in zip(('red', 'nir'), zip(*recent), DRIFT or (0, 0))
    )
    return {
        **reading, 'red_reflectance': red * 100, 'nir_reflectance': nir * 100,
        'ndvi': (nir - red) / (nir + red) if nir + red else None,
        'notes': reading['notes'] + (f'; {DRIFT_CORRECTED_FLAG} (red {DRIFT[0]}, NIR {DRIFT[1]})' if DRIFT else ''),
    }


def check_in(api: str, headers: dict, calibration_error: str = '') -> None:
    """Tell the API the board is alive, so the dashboard shows it as connected."""
    status = {'plant_id': PLANT_ID, 'firmware_version': 'USB logger', 'optical_calibrated': False,
              'calibration_error': calibration_error}
    with urlopen(Request(f'{api}/api/devices/heartbeat', json.dumps(status).encode(), headers), timeout=10) as response:
        command = json.load(response)['data']['command']
    if command == 'calibrate' and not calibration_error:
        # A real reference would change the reflectance scale the demo model was trained on
        check_in(api, headers, 'White-card calibration is not available over USB')


def restart_board(board: serial.Serial) -> None:
    """Reopening the port can leave the ESP32 stuck and silent; pulse its reset line to boot the sketch."""
    board.dtr = False
    board.rts = True
    time.sleep(0.2)
    board.rts = False


def forward(port: str, api: str, session: str) -> None:
    """Send readings until the board is unplugged (raises SerialException)."""
    headers = {'Content-Type': 'application/json', 'X-API-Key': config.ingest_api_key or ''}
    recent = deque(maxlen=SMOOTH_OVER)
    next_check_in = 0.0
    with serial.Serial(port, 115200, timeout=5) as board:
        print(f'Reading {port}. Close this window to stop or to upload a sketch.')
        restart_board(board)
        while True:
            line = board.readline()
            if not line:  # 5 s of silence; readings normally come every 2 s
                print('Board is silent, restarting it...')
                restart_board(board)
                continue
            line = line.decode('ascii', 'replace')
            if line.startswith('LOGGER READY') and DRIFT:  # the model on the board needs the empty level too
                board.write(f'DRIFT,{DRIFT[0]},{DRIFT[1]}\n'.encode())
            reading = parse_line(line)
            if reading is None or min(reading['red_reference'] - reading['red_dark'], reading['nir_reference'] - reading['nir_dark']) <= 0:
                continue
            reading = correct_drift(reading, recent)
            now = datetime.now(timezone.utc)
            reading |= {
                'reading_id': f'USB-{now:%Y%m%d%H%M%S%f}', 'plant_id': PLANT_ID, 'session_id': session,
                'timestamp': now.isoformat(), 'operator_id': 'USB-BRIDGE',
            }
            try:
                urlopen(Request(f'{api}/api/readings', json.dumps(reading).encode(), headers), timeout=10).close()
                print(f"{now.astimezone():%H:%M:%S} sent  red {reading['red_raw']}  NIR {reading['nir_raw']}")
                if time.monotonic() >= next_check_in:
                    check_in(api, headers)
                    next_check_in = time.monotonic() + CHECK_IN_SECONDS
            except HTTPError as error:
                print(f'Rejected by the backend: {error.read().decode()}')
            except OSError as error:
                print(f'Reading lost, backend not reachable: {error}')


def main() -> None:
    api = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5000').rstrip('/')
    session = f'USB-{datetime.now():%Y%m%d-%H%M%S}'
    while True:
        port = next((p.device for p in comports() if p.vid == WCH_VENDOR_ID), None)
        try:
            if port:
                forward(port, api, session)
            else:
                print('Waiting for the ESP32 to be plugged in...')
        except serial.SerialException as error:
            print(f'{port} unavailable (unplugged, or open in another program): {error}')
        time.sleep(3)


if __name__ == '__main__':
    main()
