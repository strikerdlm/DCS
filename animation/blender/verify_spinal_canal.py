"""Check the reconstructed cord against vertebral bone sections in the pinned atlas."""
from pathlib import Path
from zipfile import ZipFile
import argparse
import json
import math
import re

import numpy as np

from fetch_sources import SHA256, digest
from structures import CORD

HERE = Path(__file__).resolve().parent


def read_vertebrae(archive):
    pattern = re.compile(r"(?:\w+ (?:cervical|thoracic|lumbar) vertebra|atlas|axis)$", re.I)
    surfaces = []
    for name in archive.namelist():
        if not name.endswith(".obj"):
            continue
        with archive.open(name) as stream:
            header = stream.read(750).decode()
        match = re.search("English name : (.+)", header)
        if not match or not pattern.fullmatch(match[1].strip()):
            continue
        lines = archive.read(name).decode().splitlines()
        vertices = [list(map(float, row.split()[1:4])) for row in lines if row.startswith("v ")]
        faces = [[int(i.split("/")[0]) - 1 for i in row.split()[1:4]] for row in lines if row.startswith("f ")]
        triangles = np.asarray(vertices)[faces]
        surfaces.append((Path(name).stem, triangles))
    return surfaces


def bone_intervals(tris, x, z):
    """Intersect an anteroposterior ray with triangles crossing its (x,z) position."""
    a = tris[:, 0]
    u = tris[:, 1] - a
    v = tris[:, 2] - a
    den = u[:, 0] * v[:, 2] - u[:, 2] * v[:, 0]
    with np.errstate(divide="ignore", invalid="ignore"):
        f = ((x - a[:, 0]) * v[:, 2] - (z - a[:, 2]) * v[:, 0]) / den
        g = (u[:, 0] * (z - a[:, 2]) - u[:, 2] * (x - a[:, 0])) / den
        hit = (f >= 0) & (g >= 0) & (f + g <= 1)
    y = np.unique(np.round(a[hit, 1] + f[hit] * u[hit, 1] + g[hit] * v[hit, 1], 5))
    if len(y) % 2:
        raise RuntimeError(f"Ambiguous bone section at x={x}, z={z}")
    return zip(y[::2], y[1::2])


def review(archive_path):
    if digest(archive_path) != SHA256["complete.zip"]:
        raise ValueError("Atlas bytes differ from the pinned source")
    with ZipFile(archive_path) as archive:
        bodies = read_vertebrae(archive)
    stations = np.array(CORD)[::-1]
    minimum = math.inf
    closest = {}
    intersections = 0
    rays = 0
    fractions = np.linspace(-0.98, 0.98, 11)
    for z in range(int(stations[0, 2]), 1469):
        x, y, radius = [np.interp(z, stations[:, 2], stations[:, dim]) for dim in (0, 1, 3)]
        for fid, surface in bodies:
            triangle_z = surface[:, :, 2]
            active = surface[(triangle_z.min(axis=1) <= z) & (triangle_z.max(axis=1) >= z)]
            if not len(active):
                continue
            for f in fractions:
                dx = f * radius
                half_ap = 0.76 * radius * math.sqrt(1 - f * f)
                for low, high in bone_intervals(active, x + dx, z):
                    margin = max(low - y, y - high) - half_ap
                    if margin < 0:
                        intersections += 1
                    if margin < minimum:
                        minimum = margin
                        closest = {"file_id": fid, "z_mm": z, "x_mm": round(x + dx, 3)}
            rays += len(fractions)
    return {
        "atlas": SHA256["complete.zip"], "vertebrae": len(bodies),
        "range_z_mm": [int(stations[0, 2]), 1468], "sample_spacing_z_mm": 1,
        "lateral_sections_per_level":len(fractions), "bone_ray_tests":rays,
        "intersecting_intervals":intersections, "minimum_sampled_ap_clearance_mm":round(minimum, 3),
        "closest_sample":closest,
        "scope":"Sampled ellipse against atlas vertebrae. The cord contour and conus are authored. This check excludes soft tissue, disc, dynamic motion and subject-specific neural segmentation."
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--atlas", type=Path, default=HERE / ".cache/atlas/complete.zip")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    result = review(args.atlas)
    print(json.dumps(result, indent=2))
    if result["intersecting_intervals"]:
        raise SystemExit("Cord intersects a sampled vertebral interval")
    if args.output:
        args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
