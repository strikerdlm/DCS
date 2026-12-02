"""Compare exported GLB buffers to Blender QA, local landmarks and the metric fixture."""

from pathlib import Path
import argparse
import hashlib
import json
import math
import struct

HERE = Path(__file__).resolve().parent
MESH = HERE.parent / "public" / "meshes"
QA = HERE.parent / "qa" / "blender"


def glb(path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data)
    assert magic == b"glTF" and version == 2 and length == len(data), path
    n, kind = struct.unpack_from("<I4s", data, 12)
    assert kind == b"JSON"
    j = json.loads(data[20 : 20 + n])
    size, kind = struct.unpack_from("<I4s", data, 20 + n)
    assert kind == b"BIN\x00" and 28 + n + size == len(data)
    return j, memoryview(data)[28 + n :]


def positions(doc, buf, prim):
    a = doc["accessors"][prim["attributes"]["POSITION"]]
    view = doc["bufferViews"][a["bufferView"]]
    assert a["type"] == "VEC3" and a["componentType"] == 5126
    start = view.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = view.get("byteStride", 12)
    return [struct.unpack_from("<3f", buf, start + i * stride) for i in range(a["count"])]


def compare_box(points, bounds):
    for axis in range(3):
        coords = [p[axis] for p in points]
        assert abs(min(coords) - bounds["min"][axis]) < 1e-5
        assert abs(max(coords) - bounds["max"][axis]) < 1e-5


def triangles(doc, buf, name):
    node = next(n for n in doc["nodes"] if n["name"] == name)
    surface = []
    for prim in doc["meshes"][node["mesh"]]["primitives"]:
        pts = positions(doc, buf, prim)
        a = doc["accessors"][prim["indices"]]
        view = doc["bufferViews"][a["bufferView"]]
        start = view.get("byteOffset", 0) + a.get("byteOffset", 0)
        element = {5121: "B", 5123: "H", 5125: "I"}[a["componentType"]]
        indices = struct.unpack_from("<" + element * a["count"], buf, start)
        surface.extend(tuple(pts[i] for i in indices[k : k + 3]) for k in range(0, len(indices), 3))
    return surface


def superior_height(surface, x, z):
    hits = []
    for a, b, c in surface:
        ax, ay, az = a
        bx, by, bz = b
        cx, cy, cz = c
        d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        if abs(d) < 1.0e-16:
            continue
        u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d
        v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d
        w = 1 - u - v
        if min(u, v, w) >= -1.0e-7:
            hits.append(u * ay + v * by + w * cy)
    assert hits, (x, z)
    return max(hits)


def verify_oral(doc, buf, entry):
    film = triangles(doc, buf, "oral_saliva_film")
    tissue = triangles(doc, buf, "oral_tongue")
    assert len(entry["routes"]["saliva_surface"]) == 5
    heights = []
    for x, y, z in entry["routes"]["saliva_surface"]:
        top = superior_height(film, x, z)
        base = superior_height(tissue, x, z)
        assert abs(y - top) < 0.00008, "Vapor site moved off the rendered film"
        assert 0.00010 < top - base < 0.00060, "Illustrative film separated from the dorsal surface"
        heights.append(round((top - base) * 1000, 3))
    assert entry["landmarks"]["vapor"] == entry["landmarks"]["saliva"]
    mat = next(m for m in doc["materials"] if m["name"] == "Atlas_dorsal_epithelium")
    maps = mat["pbrMetallicRoughness"]
    assert all(
        tex["texCoord"] == 1
        for tex in [
            mat["normalTexture"],
            maps["baseColorTexture"],
            maps["metallicRoughnessTexture"],
        ]
    )
    return {"registered_sites": len(heights), "display_film_offset_mm": heights}


def check(calibration):
    index = json.loads((MESH / "anatomy.json").read_text())
    assert set(index) == {"body", "cns", "knee", "thorax", "oral"}
    result = {}
    for name, entry in index.items():
        path = MESH / (name + ".glb")
        doc, buf = glb(path)
        assert "BodyParts3D" in doc["asset"]["copyright"]
        native = json.loads((QA / (name + ".json")).read_text())
        assert native["atlas_assembly"]["pass"]
        assert native["parts"].keys() == entry["parts"].keys()
        assert {n["name"] for n in doc["nodes"]} == entry["parts"].keys()
        xyz = []
        tri = 0
        assert all("uri" not in im for im in doc.get("images", []))
        for n in doc["nodes"]:
            assert not any(
                t in n for t in ["scale", "rotation", "translation", "matrix", "children"]
            )
            assert n["extras"]["semantic_id"] == n["name"].removeprefix(name + "_")
            part_tri = 0
            for prim in doc["meshes"][n["mesh"]]["primitives"]:
                assert {"POSITION", "NORMAL", "TEXCOORD_0"} <= prim["attributes"].keys()
                xyz += positions(doc, buf, prim)
                part_tri += doc["accessors"][prim["indices"]]["count"] // 3
            assert part_tri == native["parts"][n["name"]]["triangles"]
            tri += part_tri
        compare_box(xyz, entry["bounds"])
        for p in list(entry["landmarks"].values()) + [
            p for path in entry["routes"].values() for p in path
        ]:
            assert len(p) == 3 and all(
                entry["bounds"]["min"][j] <= v <= entry["bounds"]["max"][j] for j, v in enumerate(p)
            )
        result[name] = {
            "meshes": len(doc["meshes"]),
            "triangles": tri,
            "materials": len(doc["materials"]),
            "bytes": path.stat().st_size,
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }
        if name == "oral":
            result[name]["surface_check"] = verify_oral(doc, buf, entry)
    if calibration:
        doc, buf = glb(calibration / "calibration.glb")
        fixture = json.loads((calibration / "asset-contract.json").read_text())
        n = next(n for n in doc["nodes"] if n["name"] == "metric-control")
        pts = positions(doc, buf, doc["meshes"][n["mesh"]]["primitives"][0])
        compare_box(
            [[p[i] + n["translation"][i] for i in range(3)] for p in pts],
            fixture["control_bounds_m"],
        )
        marker = next(n for n in doc["nodes"] if n["name"] == "axis-marker")
        assert math.dist(marker["translation"], fixture["marker_center_m"]) < 1.0e-6
        result["calibration"] = {
            "blender": fixture["blender_version"],
            "bounds": fixture["control_bounds_m"],
            "marker": fixture["marker_center_m"],
        }
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--calibration", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    result = json.dumps(check(args.calibration), indent=2) + "\n"
    if args.output:
        args.output.write_text(result, encoding="utf-8")
    print(result)
