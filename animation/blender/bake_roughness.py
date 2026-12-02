"""Bake a repeating 4-D noise field into a non-color roughness texture with Cycles."""

import bpy
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_plane_add()
plane = bpy.context.active_object
material = bpy.data.materials.new("Tissue microtexture source")
material.use_nodes = True
plane.data.materials.append(material)
tree = material.node_tree
n = tree.nodes
link = tree.links.new
uv = n.new("ShaderNodeTexCoord")
sep = n.new("ShaderNodeSeparateXYZ")
link(uv.outputs["UV"], sep.inputs[0])


def calc(kind, value, constant=None):
    node = n.new("ShaderNodeMath")
    node.operation = kind
    link(value, node.inputs[0])
    if constant is not None:
        node.inputs[1].default_value = constant
    return node.outputs[0]


u = calc("MULTIPLY", sep.outputs["X"], 6.283185307)
v = calc("MULTIPLY", sep.outputs["Y"], 6.283185307)
triplet = n.new("ShaderNodeCombineXYZ")
for i, s in enumerate([calc("COSINE", u), calc("SINE", u), calc("COSINE", v)]):
    link(s, triplet.inputs[i])
noise = n.new("ShaderNodeTexNoise")
noise.noise_dimensions = "4D"
noise.inputs["Scale"].default_value = 3.3
noise.inputs["Detail"].default_value = 2
link(triplet.outputs[0], noise.inputs["Vector"])
link(calc("SINE", v), noise.inputs["W"])
emit = n.new("ShaderNodeEmission")
link(calc("ADD", calc("MULTIPLY", noise.outputs["Fac"], 0.36), 0.27), emit.inputs["Color"])
link(emit.outputs[0], next(node for node in n if node.type == "OUTPUT_MATERIAL").inputs["Surface"])
tex = n.new("ShaderNodeTexImage")
img = bpy.data.images.new("Tissue roughness", width=256, height=256, is_data=True, alpha=False)
tex.image = img
n.active = tex
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 2
bpy.ops.object.bake(type="EMIT", margin=4)
img.filepath_raw = str(Path(__file__).with_name("tissue-roughness.png"))
img.file_format = "PNG"
img.save()
