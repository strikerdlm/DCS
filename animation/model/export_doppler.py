"""Rebuild the education-only serial Doppler display from frozen, audited Table III cells."""

import argparse
import csv
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "evidence/doppler-v1.128"
INPUT = DATA / "dervay_doppler_visits.csv"
OUTPUT = HERE / "doppler.json"


def build():
    digest = hashlib.sha256(INPUT.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
    expected = json.loads((DATA / "manifest.json").read_text())[INPUT.name]
    if digest != expected:
        raise ValueError("Frozen Table III visit file differs from its input manifest")
    with INPUT.open(encoding="utf8", newline="") as f:
        rows = list(csv.DictReader(f))
    complete = [r for r in rows if r["completed_crossover"] == "1"]
    if len(rows) != 63 or len(complete) != 60 or len({r["source_subject_number"] for r in complete}) != 20:
        raise ValueError("Changed subject or visit scope")
    groups = []
    for condition, rest in (("A", 120), ("B", 60), ("C", 0)):
        visits = [r for r in complete if r["condition_as_reported"] == condition]
        if len({r["source_subject_number"] for r in visits}) != 20 or len(visits) != 20:
            raise ValueError("Incomplete crossover arm")
        points = []
        cumulative = 0
        peak = [0] * 5
        for visit in visits:
            if int(visit["rest_before_decompression_min"]) != rest:
                raise ValueError("Changed rest interval")
            peak[int(visit["highest_spencer_grade"])] += 1
        for minute in range(15, 121, 15):
            hits = [r for r in visits if r["first_vge_detection_min"] == str(minute)]
            counts = [sum(int(r["first_spencer_grade"]) == grade for r in hits) for grade in range(1, 5)]
            if sum(counts) != len(hits):
                raise ValueError("A first-positive visit has an unsupported Spencer grade")
            cumulative += sum(counts)
            points.append(dict(minute=minute, firstDetections=len(hits), cumulative=cumulative,
                               denominator=len(visits), firstGradeCounts=counts))
        if cumulative + peak[0] != len(visits):
            raise ValueError("Missing or unscheduled detection")
        groups.append(dict(id=f"rest{rest}", label=f"{rest} min rest" if rest else "Immediate decompression",
                           restMin=rest, denominator=len(visits), peakGradeCounts=peak, points=points))
    return dict(study="Dervay et al. 2002", sourceSha256="e0fb072220cc5056328420d34cf2e295c52c177708c886fcef9d732da510bb59",
                inputSha256=digest, groups=groups)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    output = json.dumps(build(), indent=2, ensure_ascii=False) + "\n"
    if args.check:
        if OUTPUT.read_text(encoding="utf8") != output:
            raise SystemExit("doppler.json differs from the frozen Table III reconstruction")
        print("All 24 serial observation windows match the 60 complete crossover visits.")
    else:
        OUTPUT.write_bytes(output.encode())
