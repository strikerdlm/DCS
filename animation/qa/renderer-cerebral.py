"""Reproduce the intraluminal left ICA–ACA route from the shipped BodyParts3D GLB.

Requires NumPy. A 0.2-mm grid in atlas coordinates samples the triangulated
vessel by odd–even ray crossings. A clearance-weighted path stays in this mask.
The smoothed polyline is checked at subvoxel intervals before export.
"""

import argparse
import heapq
import math
from pathlib import Path
import sys

import numpy as np

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE / "blender"))
from verify_exports import glb, triangles

H = 0.2
TARGET = BASE / "src/scene-cerebral.ts"


def lumen_mask(tris):
    low = np.floor(tris.min(axis=(0, 1))) - 1 + 0.037
    high = np.ceil(tris.max(axis=(0, 1))) + 1
    xs, ys, zs = (np.arange(lo, hi + H, H) for lo, hi in zip(low, high))
    mask = np.zeros((len(xs), len(ys), len(zs)), bool)
    bottom, top = tris[:, :, 2].min(axis=1), tris[:, :, 2].max(axis=1)
    for k, z in enumerate(zs):
        section = tris[(bottom <= z) & (z < top)]
        lines = []
        for triangle in section:
            cut = []
            for a, b in zip(triangle, np.roll(triangle, -1, axis=0)):
                if (a[2] > z) != (b[2] > z):
                    cut.append(a + (b - a) * ((z - a[2]) / (b[2] - a[2])))
            if len(cut) == 2:
                lines.append(cut)
        if not lines:
            continue
        a, b = np.array(lines).transpose(1, 0, 2)
        for j, y in enumerate(ys):
            crossed = (a[:, 1] > y) != (b[:, 1] > y)
            p, q = a[crossed], b[crossed]
            hits = np.sort(p[:, 0] + (q[:, 0] - p[:, 0]) * (y - p[:, 1]) / (q[:, 1] - p[:, 1]))
            mask[:, j, k] = np.searchsorted(hits, xs) % 2 == 1
    return low, mask


def trace(mask, low):
    interior = np.argwhere(mask)

    def nearest(point):
        return tuple(interior[np.argmin(np.sum((low + H * interior - point) ** 2, axis=1))])

    start = nearest([29, -103, 1447])
    end = nearest([5, -119, 1544])
    # Integer erosion depth provides an interior preference without SciPy.
    remaining = mask.copy()
    clearance = remaining.astype(np.uint8)
    while remaining.any():
        remaining = (
            np.logical_and.reduce(
                [np.roll(remaining, s, axis=a) for a in range(3) for s in [-1, 1]]
            )
            & remaining
        )
        clearance += remaining
    directions = [
        (a, b, c, math.sqrt(a * a + b * b + c * c))
        for a in (-1, 0, 1)
        for b in (-1, 0, 1)
        for c in (-1, 0, 1)
        if abs(a) + abs(b) + abs(c) == 1
    ]
    distances, previous, queue = {start: 0}, {}, [(0, start)]
    while queue:
        dist, p = heapq.heappop(queue)
        if p == end:
            break
        if dist > distances[p]:
            continue
        for a, b, c, length in directions:
            q = (p[0] + a, p[1] + b, p[2] + c)
            if not mask[q]:
                continue
            cost = dist + length * (1 + 4 / float(clearance[q]) ** 2)
            if cost < distances.get(q, math.inf):
                distances[q] = cost
                previous[q] = p
                heapq.heappush(queue, (cost, q))
    if end not in previous:
        raise ValueError("No connected intraluminal route between source and destination")
    path = [end]
    while path[-1] != start:
        path.append(previous[path[-1]])
    points = np.array(path[::-1], dtype=float)
    # Suppress grid stair-stepping and verify the rounded and sampled route.
    smoothed = points.copy()
    for i in range(2, len(points) - 2):
        smoothed[i] = points[i - 2 : i + 3].mean(axis=0)

    def inside(a, b):
        samples = np.rint(np.linspace(a, b, 33)).astype(int)
        return mask[tuple(samples.T)].all()

    # Accept a smoothing move only when both neighboring edges remain in the lumen.
    controls = points.copy()
    for i in range(1, len(points) - 1):
        if inside(controls[i - 1], smoothed[i]) and inside(smoothed[i], points[i + 1]):
            controls[i] = smoothed[i]
    kept, i = [controls[0]], 0
    while i < len(controls) - 1:
        j = min(i + 5, len(controls) - 1)
        while j > i + 1 and not inside(controls[i], controls[j]):
            j -= 1
        kept.append(controls[j])
        i = j
    controls = np.array(kept)

    def atlas_to_gltf(p):
        return np.stack([p[:, 0], p[:, 2] - 1330, -81 - p[:, 1]], axis=1) / 1000

    for p, q in zip(controls, controls[1:]):
        samples = np.rint(np.linspace(p, q, 32)).astype(int)
        assert mask[tuple(samples.T)].all(), "Smoothed segment leaves sampled lumen"
    return atlas_to_gltf(low + H * controls)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    doc, buf = glb(BASE / "public/meshes/cns.glb")
    pts = np.array(triangles(doc, buf, "cns_cerebral_inflow")) * 1000
    atlas = np.stack([pts[:, :, 0], -81 - pts[:, :, 2], pts[:, :, 1] + 1330], axis=2)
    low, mask = lumen_mask(atlas)
    route = trace(mask, low)
    # Verify the rounded export against original triangles as well as the search grid.
    # A +x ray fixes y and z; positive dot products select barycentric intersections.
    a, b, c = atlas.transpose(1, 0, 2)
    det = (b[:, 1] - c[:, 1]) * (a[:, 2] - c[:, 2]) + (c[:, 2] - b[:, 2]) * (a[:, 1] - c[:, 1])
    valid = np.abs(det) > 1e-11
    a, b, c, det = a[valid], b[valid], c[valid], det[valid]
    emitted = np.round(route, 6) * 1000
    emitted = np.stack([emitted[:, 0], -81 - emitted[:, 2], emitted[:, 1] + 1330], axis=1)
    evaluated = 0
    for start, end in zip(emitted, emitted[1:]):
        n = max(2, math.ceil(np.linalg.norm(end - start) / 0.075) + 1)
        for x, y, z in np.linspace(start, end, n):
            u = ((b[:, 1] - c[:, 1]) * (z - c[:, 2]) + (c[:, 2] - b[:, 2]) * (y - c[:, 1])) / det
            v = ((c[:, 1] - a[:, 1]) * (z - c[:, 2]) + (a[:, 2] - c[:, 2]) * (y - c[:, 1])) / det
            hit = (u >= 0) & (v >= 0) & (u + v <= 1)
            hit &= (u * a[:, 0] + v * b[:, 0] + (1 - u - v) * c[:, 0]) > x
            assert int(hit.sum()) % 2 == 1, f"Outside original triangles at {(x, y, z)}"
            evaluated += 1
    lines = [
        "// BodyParts3D, © The Database Center for Life Science, CC BY 4.0.",
        "// Derived from cns_cerebral_inflow by qa/renderer-cerebral.py.",
        'import type { Triple } from "./scene-shared";',
        "",
        "export const cerebralLumen: Triple[] = [",
    ]
    lines += ["  [" + ", ".join(f"{x:.6f}" for x in row) + "]," for row in route]
    result = "\n".join([*lines, "];", ""])
    if args.write:
        TARGET.write_text(result, encoding="utf-8", newline="\n")
    else:
        assert TARGET.read_text(encoding="utf-8") == result, (
            "Route changed; inspect before regenerating"
        )
    print(
        f"{len(route)} controls; {np.linalg.norm(np.diff(route, axis=0), axis=1).sum() * 1000:.1f} mm centerline; {evaluated} intraluminal triangle-ray tests"
    )


if __name__ == "__main__":
    main()
