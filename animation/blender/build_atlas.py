"""Rebuild editable atlas cutaways and browser GLBs. Run in Blender 5.2+ in background."""

import argparse
from collections import defaultdict
import json
import math
from pathlib import Path
import re
import sys
import zipfile

import bmesh
import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from fetch_sources import SHA256, digest
from oral import build_oral
from structures import (
    CAVITIES,
    CENTERS,
    CORD,
    KNEE_MUSCLE_FILES,
    LANDMARKS,
    LOBE_FILES,
    ROUTES,
    gltf_point,
)

parser = argparse.ArgumentParser()
parser.add_argument("--sources", type=Path, required=True)
parser.add_argument("--only", choices=list(CENTERS))
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
OUT = HERE.parent / "public" / "meshes"
OUT.mkdir(exist_ok=True, parents=True)
for source_name, expected_sha in SHA256.items():
    if digest(args.sources / source_name) != expected_sha:
        raise ValueError(f"Atlas source checksum differs for {source_name}")
DENTITION = HERE / "oral-dentition.zip"
if digest(DENTITION) != "3c6ca7fba7dd7f352d28798ec9f3514578abcfcc91c896d782679c9d12fce572":
    raise ValueError("Bundled v4 ISA tooth source checksum differs")
TEETH_ARCHIVE = zipfile.ZipFile(DENTITION)
ARCHIVE = zipfile.ZipFile(args.sources / "complete.zip")
members = {Path(name).stem: name for name in ARCHIVE.namelist() if name.endswith(".obj")}
by_name = defaultdict(list)
for fid, path in members.items():
    with ARCHIVE.open(path) as file:
        header = file.read(700).decode()
    name = re.search(r"English name : (.*)", header)[1].strip()
    by_name[name.lower()].append(fid)

# Display encodings in sRGB. Alpha reveals vascular paths behind reference surfaces.
COLORS = {
    "skin": ("6294a7", 0.14),
    "lung": ("e68e9a", 0.25),
    "venous": ("4383ae", 0.70),
    "right_heart": ("657fad", 0.58),
    "left_heart": ("ce7780", 0.68),
    "arterial": ("db796d", 0.88),
    "bronchus": ("e5c9ac", 0.86),
    "bone": ("e5d8ba", 1),
    "muscle": ("b86269", 0.77),
    "meniscus": ("68a49f", 1),
    "tendon": ("d4b69a", 0.84),
    "cortex": ("d69eaa", 1),
    "cerebellum": ("b97e97", 1),
    "cord": ("dfbd95", 1),
    "stem": ("d0a185", 1),
    "gingiva": ("bb717d", 1),
    "enamel": ("f0dfc3", 1),
    "lingual_mucosa": ("bb6a73", 1),
    "saliva": ("dba4a5", 0.085),
}


def linear(v):
    x = int(v, 16) / 255
    return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4


def mat(role):
    label = "Atlas_" + role
    if label in bpy.data.materials:
        return bpy.data.materials[label]
    m = bpy.data.materials.new(label)
    col, alpha = COLORS[role]
    rgba = tuple(linear(col[i : i + 2]) for i in (0, 2, 4)) + (alpha,)
    m.diffuse_color = rgba
    m.use_nodes = True
    shader = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Alpha"].default_value = alpha
    shader.inputs["Roughness"].default_value = 0.53 if role in ["bone", "cord"] else 0.38
    shader.inputs["Metallic"].default_value = 0
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    if role == "saliva":
        shader.inputs["Roughness"].default_value = 0.085
        shader.inputs["IOR"].default_value = 1.333
        shader.inputs["Coat Weight"].default_value = 0.24
        shader.inputs["Coat Roughness"].default_value = 0.10
    elif role == "enamel":
        shader.inputs["Roughness"].default_value = 0.27
    if role in ("bone", "muscle", "cortex", "cerebellum"):
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.get("Tissue roughness") or bpy.data.images.load(
            str(HERE / "tissue-roughness.png")
        )
        n.image.name = "Tissue roughness"
        n.image.colorspace_settings.name = "Non-Color"
        n.image.pack()
        m.node_tree.links.new(n.outputs["Color"], shader.inputs["Roughness"])
    return m


def meshdata(fid):
    if fid.startswith("FMA"):
        blob = (args.sources / (fid + ".stl")).read_bytes()
        arr = np.frombuffer(
            blob, dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")], offset=84
        )
        v, f = np.unique(arr["v"].reshape(-1, 3), axis=0, return_inverse=True)
        return v.tolist(), f.reshape(-1, 3).tolist()
    vertices = []
    faces = []
    source = ARCHIVE.read(members[fid]) if fid in members else TEETH_ARCHIVE.read(fid + ".obj")
    for line in source.decode().splitlines():
        if line.startswith("v "):
            vertices.append([float(v) for v in line.split()[1:4]])
        elif line.startswith("f "):
            faces.append([int(s.split("/")[0]) - 1 for s in line.split()[1:]])
    return vertices, faces


def activate(ob):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


def clean(bm):
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0001)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=0.0001)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))


def cap_at(bm, coordinate, below, axis=2):
    origin = [0, 0, 0]
    normal = [0, 0, 0]
    origin[axis] = coordinate
    normal[axis] = 1
    res = bmesh.ops.bisect_plane(
        bm,
        geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
        plane_co=origin,
        plane_no=normal,
        clear_inner=below,
        clear_outer=not below,
        dist=0.00001,
    )
    cut = [
        e
        for e in res["geom_cut"]
        if isinstance(e, bmesh.types.BMEdge) and e.is_valid and e.is_boundary
    ]
    if cut:
        bmesh.ops.holes_fill(bm, edges=cut, sides=0)


def finish(
    label,
    role,
    vertices,
    faces,
    *,
    ids=(),
    target=3500,
    voxel=0,
    clip=None,
    posterior_cut=None,
    procedural=False,
):
    me = bpy.data.meshes.new(label)
    me.from_pydata(vertices, [], faces)
    me.update()
    ob = bpy.data.objects.new(stage + "_" + label, me)
    bpy.context.collection.objects.link(ob)
    activate(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    if voxel:
        # Several atlas meshes contain cut planes or unwelded end rings. Closing
        # their boundaries before voxelization preserves the intended volume.
        clean(bm)
        boundaries = [e for e in bm.edges if e.is_boundary]
        if boundaries:
            bmesh.ops.holes_fill(bm, edges=boundaries, sides=0)
        clean(bm)
    if clip:
        cap_at(bm, clip[0], True)
        cap_at(bm, clip[1], False)
    if posterior_cut is not None:
        cap_at(bm, posterior_cut, False, axis=1)
    clean(bm)
    bm.to_mesh(me)
    bm.free()
    if voxel:
        me.remesh_voxel_size = voxel
        bpy.ops.object.voxel_remesh()
        mod = ob.modifiers.new("Surface smoothing", "SMOOTH")
        mod.factor = 0.68
        mod.iterations = 3
        bpy.ops.object.modifier_apply(modifier=mod.name)
    me = ob.data
    me.calc_loop_triangles()
    count = len(me.loop_triangles)
    if count > target:
        mod = ob.modifiers.new("Silhouette-preserving reduction", "DECIMATE")
        mod.ratio = target / count
        bpy.ops.object.modifier_apply(modifier=mod.name)
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    clean(bm)
    # Clear tiny detached conversion debris. Atlas structures retained by name or size.
    unseen = set(bm.verts)
    components = []
    while unseen:
        seed = unseen.pop()
        stack = [seed]
        component = [seed]
        while stack:
            v = stack.pop()
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in unseen:
                    unseen.remove(w)
                    stack.append(w)
                    component.append(w)
        components.append(component)
    for group in components:
        if len(group) < 12 and len(components) > 1:
            bmesh.ops.delete(bm, geom=group, context="VERTS")
    bm.to_mesh(me)
    bm.free()
    me.update()
    if not me.polygons:
        raise ValueError(label + " is empty after cropping")
    for face in me.polygons:
        face.use_smooth = True
    # Each used map is a subtle, tileable roughness field; planar charts avoid pole pinching.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    xyz = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", xyz)
    xyz = xyz.reshape(-1, 3)
    xyz -= np.asarray(CENTERS[stage], dtype=np.float32)
    xyz /= 1000.0
    me.vertices.foreach_set("co", xyz.ravel())
    me.update()
    ob.data.materials.append(mat(role))
    ob["semantic_id"] = label
    ob["part_role"] = role
    ob["geometry_origin"] = "schematic reconstruction" if procedural else "BodyParts3D"
    ob["source_ids"] = ",".join(ids)
    return ob


def anatomical(label, role, ids, **kw):
    v = []
    f = []
    ids = list(ids)
    for fid in ids:
        vs, fs = meshdata(fid)
        offset = len(v)
        v += vs
        f += [[j + offset for j in face] for face in fs]
    return finish(label, role, v, f, ids=ids, **kw)


def tube(label, role, stations, flatten=1):
    """Closed rings along a superior-inferior path in atlas mm."""
    verts = []
    faces = []
    n = 20
    for x, y, z, r in stations:
        verts += [
            (
                x + r * math.cos(i * 2 * math.pi / n),
                y + r * flatten * math.sin(i * 2 * math.pi / n),
                z,
            )
            for i in range(n)
        ]
    for k in range(len(stations) - 1):
        for i in range(n):
            faces.append(
                (k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
            )
    faces += [list(reversed(range(n))), list(range((len(stations) - 1) * n, len(stations) * n))]
    return finish(label, role, verts, faces, procedural=True)


def meniscus(label, xc, yc, rx, ry, rotation):
    v = []
    f = []
    N = 29
    M = 12
    for j in range(N):
        t = j / (N - 1)
        a = rotation + math.radians(-138 + 276 * t)
        thickness = 0.7 + 2 * math.sin(math.pi * t) ** 0.65
        for k in range(M):
            b = 2 * math.pi * k / M
            d = thickness * math.cos(b)
            v.append(
                (
                    xc + (rx + d) * math.cos(a),
                    yc + (ry + d) * math.sin(a),
                    370 + thickness * 0.76 * math.sin(b),
                )
            )
    for j in range(N - 1):
        for k in range(M):
            f.append((j * M + k, (j + 1) * M + k, (j + 1) * M + (k + 1) % M, j * M + (k + 1) % M))
    f += [list(range(M)), list(reversed(range((N - 1) * M, N * M)))]
    finish(label, "meniscus", v, f, procedural=True)


def chest(full=False):
    for label, fid in LOBE_FILES.items():
        anatomical(label, "lung", [fid], voxel=2.3, target=1500 if full else 3000)
    for label, fid in CAVITIES.items():
        anatomical(
            label,
            "right_heart" if label.startswith("right") else "left_heart",
            [fid],
            voxel=1.4,
            target=1900,
        )
    anatomical(
        "vena_cava",
        "venous",
        ["FJ3441", "FJ3659"],
        voxel=1.2,
        target=1800,
        clip=None if full else (1110, 1390),
    )
    anatomical("superior_cava", "venous", ["FJ3645"], target=600)
    anatomical("aortic_arch", "arterial", ["FJ3411", "FJ3413", "FJ1931"], voxel=1.05, target=2700)
    anatomical("left_common_carotid", "arterial", ["FJ3483"], target=550)
    proximal = ["FJ2966", "FJ3019", "FJ2924"]
    if not full:
        # All intrapulmonary artery segments and four pulmonary venous trees in this atlas.
        for key, prefix, role in [
            (
                "arteries",
                ["FJ" + str(i) for i in range(2881, 2924)]
                + ["FJ" + str(i) for i in range(2967, 3019)],
                "venous",
            ),
            (
                "veins",
                ["FJ" + str(i) for i in range(2925, 2966)]
                + ["FJ" + str(i) for i in range(3020, 3067)],
                "arterial",
            ),
        ]:
            ids = [fid for fid in prefix if fid in members]
            if key == "arteries":
                ids = proximal + ids
            anatomical(
                "pulmonary_" + key,
                role,
                ids,
                voxel=0.96,
                target=8500 if key == "arteries" else 7000,
            )
        anatomical(
            "conducting_airways",
            "bronchus",
            ["FJ2541", "FJ2450", "FJ2539"],
            voxel=1.0,
            target=2700,
            clip=(1190, 1370),
        )
    else:
        anatomical("pulmonary_outflow", "venous", proximal, voxel=0.95, target=3200)
        anatomical("iliac_vein", "venous", ["FJ3465", "FJ3484"], voxel=0.95, target=1300)


def brain():
    for side in ["left", "right"]:
        keys = [
            key
            for key in by_name
            if key.startswith(side + " ")
            and any(
                s in key
                for s in (
                    "gyrus",
                    "occipital lobe",
                    "superior parietal lobule",
                    "precuneus",
                    "white matter of " + side + " cerebral hemisphere",
                )
            )
        ]
        anatomical(
            side + "_cerebrum",
            "cortex",
            [fid for k in keys for fid in by_name[k]],
            voxel=1.10,
            target=11500,
        )
    anatomical("cerebellum", "cerebellum", by_name["cerebellum"], voxel=1.0, target=4300)
    anatomical(
        "brainstem",
        "stem",
        by_name["midbrain"] + by_name["pons"] + by_name["medulla oblongata"],
        voxel=0.8,
        target=1900,
    )
    anatomical("cerebral_inflow", "arterial", ["FJ1682M", "FJ1654M"], target=1600)
    tube("spinal_cord", "cord", CORD, flatten=0.76)


def knee():
    clip = (305, 459)
    for label, fid in {
        "distal_femur": "FJ3259",
        "proximal_tibia": "FJ3282",
        "proximal_fibula": "FJ3260",
        "patella": "FJ3275",
    }.items():
        anatomical(label, "bone", [fid], voxel=0.8, target=2900, clip=clip)
    for label, fid in KNEE_MUSCLE_FILES.items():
        anatomical(label, "muscle", [fid], voxel=1.15, target=2150, clip=(307, 457))
    meniscus("medial_meniscus", 58, -80, 11.5, 17.5, math.pi)
    meniscus("lateral_meniscus", 89, -81, 11, 13.5, 0)
    tube(
        "patellar_ligament",
        "tendon",
        [(77, -111, 365, 7), (74, -112, 350, 7.5), (73, -111, 335, 7), (72, -108, 327, 6)],
        0.40,
    )


def bbox(obs):
    bpy.context.view_layer.update()
    pts = [ob.matrix_world @ Vector(c) for ob in obs for c in ob.bound_box]
    xyz = np.array([[p.x, p.z, -p.y] for p in pts])
    return {"min": xyz.min(axis=0).round(6).tolist(), "max": xyz.max(axis=0).round(6).tolist()}


def update_index(stage, entry):
    path = OUT / "anatomy.json"
    data = json.loads(path.read_text()) if path.exists() else {}
    data[stage] = entry
    path.write_text(json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8")


for stage in [args.only] if args.only else CENTERS:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.preferences.filepaths.save_version = 0
    if stage == "knee":
        knee()
    elif stage == "cns":
        brain()
    elif stage == "thorax":
        chest()
    elif stage == "oral":
        marks = build_oral(anatomical, finish, CENTERS["oral"])
        LANDMARKS["oral"] = marks
        ROUTES["oral"]["saliva_surface"] = [
            marks[key]
            for key in ("saliva_apex", "saliva_right", "saliva", "saliva_left", "saliva_posterior")
        ]
    else:
        anatomical("body_surface", "skin", ["FJ2810"], voxel=3.2, target=11000)
        chest(full=True)
    obs = list(bpy.context.scene.objects)
    credit = (
        "BodyParts3D, copyright The Database Center for Life Science, CC BY 4.0. "
        "Adapted anatomical cutaway."
    )
    if stage in {"body", "knee", "thorax"}:
        credit += " Includes BodyParts3D v3 STL conversions by Kevin M. Moerman; adapted asset CC BY-SA 2.1 Japan."
    full_credit = bpy.data.texts.new("ASSET-CREDITS.txt")
    full_credit.write((OUT / "CREDITS.txt").read_text(encoding="utf-8"))
    full_credit.use_fake_user = True
    file = HERE / (stage + ".blend")
    bpy.ops.object.select_all(action="DESELECT")
    bounds = bbox(obs)
    span = max(b - a for a, b in zip(bounds["min"], bounds["max"]))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.region_3d.view_distance = span * 1.7
                look = (-0.16, 0.78, -0.9) if stage == "oral" else (-0.12, 1, -0.04)
                space.region_3d.view_rotation = Vector(look).to_track_quat("-Z", "Y")
                space.region_3d.view_location = (0, 0, 0)
                space.region_3d.view_perspective = "ORTHO"
                space.shading.color_type = "MATERIAL"
                space.overlay.show_floor = False
                space.clip_start = 0.0005
    # Native source can be opened or edited independently of the generator.
    bpy.ops.wm.save_as_mainfile(filepath=str(file), compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(file))
    glb = OUT / (stage + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(glb),
        export_format="GLB",
        export_copyright=credit,
        export_yup=True,
        export_extras=True,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    obs = list(bpy.context.scene.objects)
    paths = {k: [gltf_point(stage, p) for p in row] for k, row in ROUTES[stage].items()}
    points = {k: gltf_point(stage, p) for k, p in LANDMARKS[stage].items()}
    update_index(
        stage,
        {
            "bounds": bbox(obs),
            "routes": paths,
            "landmarks": points,
            "parts": {
                ob.name: {
                    "atlas_ids": ob["source_ids"].split(",") if ob["source_ids"] else [],
                    "role": ob["part_role"],
                    "origin": ob["geometry_origin"],
                }
                for ob in obs
            },
        },
    )
    print("ATLAS_COMPLETE", stage, glb.stat().st_size, flush=True)
