"""Rebuild the education-only serial Doppler display from frozen, audited Table III cells."""

import argparse
import csv
import hashlib
import json
import math
from statistics import NormalDist
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "evidence/doppler-v1.128"
INPUT = DATA / "dervay_doppler_visits.csv"
OUTPUT = HERE / "doppler.json"
CONDITIONS = (("A", 120), ("B", 60), ("C", 0))
CHECKS = tuple(range(15, 121, 15))


def crossover_index(complete):
    """Keep source keys in the exporter; publish only aggregate cells."""
    index = {condition: {} for condition, _ in CONDITIONS}
    for visit in complete:
        condition, key = visit["condition_as_reported"], visit["source_subject_number"]
        if condition not in index or not key.strip():
            raise ValueError("Invalid crossover condition or participant key")
        arm = index[condition]
        if key in arm:
            raise ValueError("Duplicate participant visit within crossover arm")
        raw = visit["first_vge_detection_min"]
        detection = int(raw) if raw else None
        if detection is not None and detection not in CHECKS:
            raise ValueError("Unscheduled first detection")
        arm[key] = detection
    keys = index["A"].keys()
    if len(keys) != 20 or any(arm.keys() != keys for arm in index.values()):
        raise ValueError("All complete crossover arms must contain the same participants (20)")
    return index


def newcombe_paired_ci95(both, first_only, second_only, neither, denominator):
    """Newcombe (1998), method 10; return limits on the proportion scale."""
    e, f, g, h = both, first_only, second_only, neither
    n = denominator
    if (type(n) is not int or n <= 0 or
            any(type(x) is not int or x < 0 for x in (e, f, g, h)) or
            e + f + g + h != n):
        raise ValueError("Invalid paired 2×2 counts or denominator")
    z = NormalDist().inv_cdf(0.975)

    def wilson(count):
        p = count / n
        w = z ** 2 / n
        mid = (p + w / 2) / (1 + w)
        half = z * math.sqrt((p * (1 - p) + w / 4) / n) / (1 + w)
        return (0 if count == 0 else mid - half, 1 if count == n else mid + half)

    p1, p2 = (e + f) / n, (e + g) / n
    l1, u1 = wilson(e + f)
    l2, u2 = wilson(e + g)
    scale = math.sqrt((e + f) * (g + h) * (e + g) * (f + h))
    cross = e * h - f * g
    rho = (max(cross - n / 2, 0) if cross > 0 else cross) / scale if scale else 0

    def distance(x, y):
        return math.sqrt((x - y) ** 2 + 2 * (1 - rho) * x * y)

    difference = (f - g) / n
    return difference - distance(p1 - l1, u2 - p2), difference + distance(u1 - p1, p2 - l2)


def paired_comparisons(index):
    comparisons = []
    rest = dict(CONDITIONS)
    for first, second in (("C", "A"), ("C", "B"), ("B", "A")):
        a, b = index[first], index[second]
        points = []
        for minute in CHECKS:
            x = {key for key, found in a.items() if found is not None and found <= minute}
            y = {key for key, found in b.items() if found is not None and found <= minute}
            both, first_only, second_only = len(x & y), len(x - y), len(y - x)
            neither = len(a) - len(x | y)
            point = dict(minute=minute, both=both, firstOnly=first_only,
                         secondOnly=second_only, neither=neither, denominator=len(a),
                         differencePp=100 * (first_only - second_only) / len(a))
            if minute == CHECKS[-1]:
                lower, upper = newcombe_paired_ci95(both, first_only, second_only, neither, len(a))
                point["ci95Pp"] = dict(lower=round(100 * lower, 10), upper=round(100 * upper, 10))
            points.append(point)
        comparisons.append(dict(restMin=[rest[first], rest[second]], points=points))
    return comparisons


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
    index = crossover_index(complete)
    groups = []
    for condition, rest in CONDITIONS:
        visits = [r for r in complete if r["condition_as_reported"] == condition]
        points = []
        cumulative = 0
        peak = [0] * 5
        for visit in visits:
            if int(visit["rest_before_decompression_min"]) != rest:
                raise ValueError("Changed rest interval")
            peak[int(visit["highest_spencer_grade"])] += 1
        for minute in CHECKS:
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
                inputSha256=digest, groups=groups, pairedComparisons=paired_comparisons(index))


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
