"""Send every recorded leaf reading to the ESP32 and compare its Random Forest with scikit-learn's.

Usage: python scripts/check_board_model.py        (close the USB bridge window first)
"""

import csv
import math
import sys
import time
from pathlib import Path
from statistics import median

import serial
from serial.tools.list_ports import comports

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ml.demo_model import FEATURES, load_demo_model, optical_features
from scripts.usb_bridge import WCH_VENDOR_ID, restart_board

DATA = next(p for p in ROOT.rglob('vikasa_demo_readings.csv') if 'node_modules' not in p.parts)


def main() -> int:
    with open(DATA, encoding='utf-8-sig') as file:
        rows = [(float(r['red_reflectance']), float(r['nir_reflectance'])) for r in csv.DictReader(file)]
    inputs = optical_features([r[0] for r in rows], [r[1] for r in rows])
    laptop = load_demo_model()[0].predict_proba(inputs[FEATURES])[:, 1]
    port = next(p.device for p in comports() if p.vid == WCH_VENDOR_ID)
    scores, times, deadline = [], [], time.monotonic() + 100
    with serial.Serial(port, 115200, timeout=3) as board:
        restart_board(board)
        while not board.readline().startswith(b'LOGGER READY'):
            if time.monotonic() > deadline:
                sys.exit('The board did not start')
        for red, nir in rows:
            board.write(f'TEST,{red!r},{nir!r}\n'.encode())
            while not (line := board.readline().decode('ascii', 'replace')).startswith('ML,'):
                if time.monotonic() > deadline:
                    sys.exit(f'No answer from the board after {len(scores)} readings')
            _, score, took = line.split(',')
            scores.append(float(score))
            times.append(int(took))
    same_score = sum(abs(a - b) < 1e-5 for a, b in zip(scores, laptop))
    same_class = sum(not math.isnan(a) and (a >= 0.5) == (b >= 0.5) for a, b in zip(scores, laptop))
    print(f'Readings sent to the ESP32:        {len(rows)}')
    print(f'Same class as scikit-learn:        {same_class} of {len(rows)}')
    print(f'Same score (difference < 0.00001): {same_score} of {len(rows)}')
    print(f'Time per prediction on the ESP32:  median {median(times)} us, longest {max(times)} us')
    print('These are the training readings: this proves the conversion, not the accuracy on new leaves.')
    return 0 if same_score == same_class == len(rows) else 1


if __name__ == '__main__':
    sys.exit(main())
