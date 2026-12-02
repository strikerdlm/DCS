"""Render an anatomical reference from the editable master with the exported PBR maps."""

from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
bpy.ops.wm.open_mainfile(filepath=str(HERE / "oral.blend"))
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 36
scene.cycles.use_denoising = True
scene.world = bpy.data.worlds.new("Oral reference studio")
scene.world.use_nodes = True
world = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
world.inputs["Color"].default_value = (0.025, 0.055, 0.071, 1)
world.inputs["Strength"].default_value = 0.55
target = Vector((0, -0.002, 0.000))
for name, distance, power, size, color in [
    ("Broad key", (-0.11, -0.12, 0.15), 1.55, 0.13, (1, 0.85, 0.79)),
    ("Cool fill", (0.10, -0.06, 0.08), 0.95, 0.12, (0.78, 0.9, 1)),
    ("Superior rim", (0.01, 0.085, 0.13), 1.55, 0.095, (1, 0.89, 0.88)),
]:
    lamp = bpy.data.lights.new(name, "AREA")
    lamp.energy = power * 0.32
    lamp.shape = "DISK"
    lamp.size = size
    lamp.color = color
    ob = bpy.data.objects.new(name, lamp)
    scene.collection.objects.link(ob)
    ob.location = Vector(distance)
    ob.rotation_euler = (target - ob.location).to_track_quat("-Z", "Y").to_euler()
camera_data = bpy.data.cameras.new("Oblique oral view")
camera = bpy.data.objects.new("Oblique oral view", camera_data)
scene.collection.objects.link(camera)
camera.location = Vector((0.018, -0.117, 0.146))
camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
camera_data.type = "ORTHO"
camera_data.ortho_scale = 0.125
camera_data.clip_start = 0.001
camera_data.clip_end = 2
scene.camera = camera
scene.render.resolution_x = 1024
scene.render.resolution_y = 840
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = str(HERE.parent / "qa" / "blender" / "oral-reference.png")
bpy.ops.render.render(write_still=True)
