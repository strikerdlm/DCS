"""Dental arch and tongue cutaway in the BodyParts3D frame."""

import math
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TEETH = {
    "right_canine": "FJ1274",
    "left_canine": "FJ1260",
    "left_second_premolar": "FJ1257",
    "left_first_premolar": "FJ1255",
    "right_first_premolar": "FJ1269",
    "right_second_premolar": "FJ1271",
    "left_second_molar": "FJ1256",
    "left_first_molar": "FJ1254",
    "right_first_molar": "FJ1268",
    "right_second_molar": "FJ1270",
    "right_lateral_incisor": "FJ1273",
    "left_lateral_incisor": "FJ1259",
    "right_central_incisor": "FJ1272",
    "left_central_incisor": "FJ1258",
}


def dorsal_material(tongue):
    """Apply baked papillary detail to the superior surface in a specimen-aligned UV set."""
    me = tongue.data
    atlas_uv = me.uv_layers.active
    dorsal_uv = me.uv_layers.new(name="DorsalXY")
    me.uv_layers.active = atlas_uv
    for loop in me.loops:
        v = me.vertices[loop.vertex_index].co
        dorsal_uv.uv[loop.index].vector = ((v.x + 0.023) / 0.046, (v.y + 0.026) / 0.064)
    material = bpy.data.materials.new("Atlas_dorsal_epithelium")
    material.use_nodes = True
    material.diffuse_color = (0.48, 0.14, 0.16, 1)
    tree = material.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    uv = tree.nodes.new("ShaderNodeUVMap")
    uv.uv_map = dorsal_uv.name
    for channel in ("albedo", "roughness", "normal"):
        image = bpy.data.images.load(str(Path(__file__).with_name("oral-" + channel + ".png")))
        image.colorspace_settings.name = "sRGB" if channel == "albedo" else "Non-Color"
        image.pack()
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.extension = "EXTEND"
        tree.links.new(uv.outputs["UV"], tex.inputs["Vector"])
        color = tex.outputs["Color"]
        if channel == "normal":
            normal = tree.nodes.new("ShaderNodeNormalMap")
            normal.uv_map = dorsal_uv.name
            normal.inputs["Strength"].default_value = 0.72
            tree.links.new(color, normal.inputs["Color"])
            tree.links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
        else:
            socket = "Base Color" if channel == "albedo" else "Roughness"
            tree.links.new(color, bsdf.inputs[socket])
    tongue.data.materials.append(material)
    for face in me.polygons:
        if face.normal.z > 0.19 and face.center.z > 0.0005:
            face.material_index = 1


def build_oral(anatomical, finish, center):
    """Return atlas-frame landmarks located by ray casting the finished tongue."""
    cx, cy, cz = center
    anatomical(
        "mandibular_body",
        "bone",
        ["FJ3289"],
        clip=(1420, 1463),
        posterior_cut=-119,
        voxel=0.48,
        target=4400,
    )
    anatomical("lower_gingiva", "gingiva", ["FJ1253"], voxel=0.39, target=4500)
    for name, fid in TEETH.items():
        anatomical(name, "enamel", [fid], voxel=0.23, target=1500)
    tongue = anatomical("tongue", "lingual_mucosa", ["FJ2761"], voxel=0.38, target=6500)
    dorsal_material(tongue)
    surface = BVHTree.FromObject(tongue, bpy.context.evaluated_depsgraph_get())

    def dorsum(x, y):
        ray = Vector(((x - cx) / 1000, (y - cy) / 1000, 0.085))
        p, normal, face, distance = surface.ray_cast(ray, Vector((0, 0, -1)), 0.120)
        if p is None or normal.z <= 0.1:
            raise ValueError(f"Film sample outside dorsal surface: {x, y}")
        return p.z * 1000 + cz

    # A shallow, closed, gently scalloped film patch. Footprint and thickness are
    # display choices. Its local elevation is fitted to the actual dorsal mesh.
    sx, sy = -0.9, -147.0
    rings, sides = 13, 72

    def point(r, ang):
        wave = 1 + 0.043 * math.cos(3 * ang + 0.7) + 0.027 * math.sin(5 * ang)
        x = sx + 10.2 * r * wave * math.cos(ang)
        y = sy + 14.1 * r * wave * math.sin(ang)
        return x, y

    def rise(r):
        return 0.18 + 0.22 * (1 - r * r)

    verts = []
    faces = []
    for underside in (False, True):
        verts.append((sx, sy, dorsum(sx, sy) + (-0.30 if underside else rise(0))))
        base = len(verts) - 1
        for ring in range(1, rings + 1):
            r = ring / rings
            for i in range(sides):
                x, y = point(r, math.tau * i / sides)
                verts.append((x, y, dorsum(x, y) + (-0.30 if underside else rise(r))))
                a = base + 1 + (ring - 1) * sides + i
                b = base + 1 + (ring - 1) * sides + (i + 1) % sides
                face = (base, a, b) if ring == 1 else (a - sides, a, b, b - sides)
                faces.append(tuple(reversed(face)) if underside else face)
    count = 1 + rings * sides
    for i in range(sides):
        a = 1 + (rings - 1) * sides + i
        b = 1 + (rings - 1) * sides + (i + 1) % sides
        faces.append((b, a, a + count, b + count))
    film = finish("saliva_film", "saliva", verts, faces, procedural=True, target=5000)
    film["surface_registration"] = "ray-cast on dorsal FJ2761; illustrative thickness"

    anchors = {}
    for label, x, y, r in [
        ("saliva", sx, sy, 0),
        ("saliva_left", sx + 6, sy + 1, 0.60),
        ("saliva_right", sx - 6, sy - 1, 0.60),
        ("saliva_apex", sx - 1, sy - 9, 0.66),
        ("saliva_posterior", sx + 1, sy + 9, 0.66),
    ]:
        anchors[label] = (x, y, dorsum(x, y) + rise(r))
    anchors["vapor"] = anchors["saliva"]
    tongue_mark = (-13, -145)
    anchors["tongue"] = (*tongue_mark, dorsum(*tongue_mark))
    anchors["tongue_dorsum"] = anchors["tongue"]
    # Ray-cast onto the anterior gingiva at a separate lateral location.
    gingiva = bpy.data.objects["oral_lower_gingiva"]
    gum = BVHTree.FromObject(gingiva, bpy.context.evaluated_depsgraph_get())
    p, _, _, _ = gum.ray_cast(Vector((0.026, -0.10, -0.004)), Vector((0, 1, 0)), 0.18)
    if p is None:
        raise ValueError("Anterior gingiva not found")
    anchors["lower_gingiva"] = (p.x * 1000 + cx, p.y * 1000 + cy, p.z * 1000 + cz)
    return anchors
