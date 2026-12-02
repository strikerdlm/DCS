"""Bake illustrative dorsal papillary relief, albedo and roughness on a UV plane."""

from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_plane_add()
material = bpy.data.materials.new("Lingual epithelium master")
material.use_nodes = True
bpy.context.active_object.data.materials.append(material)
tree = material.node_tree
nodes, link = tree.nodes, tree.links.new
output = next(n for n in nodes if n.type == "OUTPUT_MATERIAL")
bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
coordinates = nodes.new("ShaderNodeTexCoord")
noise = nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 6.2
noise.inputs["Detail"].default_value = 2.7
link(coordinates.outputs["UV"], noise.inputs["Vector"])
papillae = nodes.new("ShaderNodeTexVoronoi")
papillae.voronoi_dimensions = "2D"
papillae.inputs["Scale"].default_value = 88
link(coordinates.outputs["UV"], papillae.inputs["Vector"])


def ramp(source, stops):
    node = nodes.new("ShaderNodeValToRGB")
    node.color_ramp.interpolation = "EASE"
    for index, (location, color) in enumerate(stops):
        element = (
            node.color_ramp.elements[index] if index < 2 else node.color_ramp.elements.new(location)
        )
        element.position = location
        element.color = (*color, 1.0)
    link(source, node.inputs["Fac"])
    return node.outputs["Color"]


relief = ramp(papillae.outputs["Distance"], [(0.03, (1, 1, 1)), (0.49, (0, 0, 0))])
color = ramp(noise.outputs["Fac"], [(0.2, (0.34, 0.072, 0.080)), (0.8, (0.56, 0.18, 0.191))])
tips = nodes.new("ShaderNodeMixRGB")
link(relief, tips.inputs[0])
link(color, tips.inputs[1])
tips.inputs[2].default_value = (0.60, 0.22, 0.23, 1)
roughness = ramp(relief, [(0, (0.39, 0.39, 0.39)), (1, (0.52, 0.52, 0.52))])
bump = nodes.new("ShaderNodeBump")
bump.inputs["Distance"].default_value = 0.0023
bump.inputs["Strength"].default_value = 0.85
link(relief, bump.inputs["Height"])
link(bump.outputs["Normal"], bsdf.inputs["Normal"])
emit = nodes.new("ShaderNodeEmission")
target = nodes.new("ShaderNodeTexImage")

bpy.context.scene.render.engine = "CYCLES"
bpy.context.scene.cycles.samples = 4
for channel, source in [("albedo", tips.outputs[0]), ("roughness", roughness), ("normal", None)]:
    image = bpy.data.images.new(
        "Lingual " + channel, width=1024, height=1024, is_data=channel != "albedo", alpha=False
    )
    target.image = image
    nodes.active = target
    if source is not None:
        link(source, emit.inputs["Color"])
        link(emit.outputs[0], output.inputs["Surface"])
        bpy.ops.object.bake(type="EMIT", margin=4)
    else:
        link(bsdf.outputs[0], output.inputs["Surface"])
        bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT", margin=4)
    image.filepath_raw = str(ROOT / ("oral-" + channel + ".png"))
    image.file_format = "PNG"
    image.save()
