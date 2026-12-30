"""TC01: NDVI calculation. Runs the firmware C++ and the ML-pipeline Python on the same ADC counts and
compares both with hand-worked answers. Inputs are test vectors, not plant measurements.
Usage (repository root): python docs/demonstration_evidence/evidence/tc01_ndvi.py"""
import subprocess
import sys

from firmware_host import HERE, REPO, build

sys.path.insert(0, str(REPO))
import pandas as pd
from ml.features.optical import calculate_ndvi, calculate_reflectance

# name, (red, nir, red_dark, nir_dark, red_ref, nir_ref), expected (red %, nir %, ndvi) or None = no result allowed
VECTORS = [
    ("Round numbers", (300, 1700, 100, 100, 4100, 4100), (5.0, 40.0, 0.7778)),
    ("Equal bands", (1100, 1100, 100, 100, 4100, 4100), (25.0, 25.0, 0.0)),
    ("Red above NIR", (2100, 1100, 100, 100, 4100, 4100), (50.0, 25.0, -0.3333)),
    ("Firmware stub values", (2100, 3200, 45, 52, 3800, 3950), (54.7270, 80.7594, 0.1921)),
    ("Reference below dark", (300, 1700, 500, 500, 400, 4100), None),
    ("No light in either band", (100, 100, 100, 100, 4100, 4100), None),
]


def close(got, want):
    if want is None:
        return got is None
    return got is not None and all(abs(g - w) <= 0.001 for g, w in zip(got, want))


exe = build()
stdin = "\n".join(" ".join(map(str, v)) for _, v, _ in VECTORS)
lines = [l.split()[1:] for l in subprocess.run([exe, "calc"], input=stdin, text=True, capture_output=True,
                                               check=True).stdout.splitlines() if l.startswith("RESULT")]
failures = 0
print("TC01 part A - test vectors (firmware C++ and ml/features/optical.py)")
for (name, v, want), fw in zip(VECTORS, lines, strict=True):
    firmware = tuple(map(float, fw[1:])) if fw[0] == "1" else None
    red, nir = calculate_reflectance(v[0], v[2], v[4]), calculate_reflectance(v[1], v[3], v[5])
    ndvi = calculate_ndvi(red, nir)
    python = None if ndvi is None else (round(red, 4), round(nir, 4), round(ndvi, 4))
    for label, got in (("firmware", firmware), ("python", python)):
        ok = close(got, want)
        failures += not ok
        print(f"  {'PASS' if ok else 'FAIL'}  {name:<24} {label:<8} expected={want} actual={got}")

print("TC01 part B - recompute the 18 SIMULATED rows of simulated_dataset.csv")
df = pd.read_csv(HERE / "simulated_dataset.csv")
worst = 0.0
for r in df.itertuples():
    ndvi = calculate_ndvi(calculate_reflectance(r.red_raw, r.red_dark, r.red_reference),
                          calculate_reflectance(r.nir_raw, r.nir_dark, r.nir_reference))
    worst = max(worst, abs(ndvi - r.ndvi))
ok = worst <= 0.001
failures += not ok
print(f"  {'PASS' if ok else 'FAIL'}  rows={len(df)} largest NDVI difference={worst:.5f} (limit 0.001)")
print(f"TC01 failed checks: {failures}")
