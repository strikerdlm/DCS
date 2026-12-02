"""Cycles bake of the exposed liquid's subtle color and roughness variation."""
from pathlib import Path
import bpy
here=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_plane_add()
m=bpy.data.materials.new("Ex vivo whole blood · liquid appearance master");m.use_nodes=True
bpy.context.object.data.materials.append(m)
tree=m.node_tree;n=tree.nodes;link=tree.links.new
uv=n.new("ShaderNodeTexCoord");noise=n.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value=5.0;noise.inputs["Detail"].default_value=2.5
link(uv.outputs["UV"],noise.inputs["Vector"])
albedo=n.new("ShaderNodeValToRGB");albedo.color_ramp.elements[0].position=.12
albedo.color_ramp.elements[0].color=(.070,.0018,.005,1);albedo.color_ramp.elements[1].position=.88
albedo.color_ramp.elements[1].color=(.134,.0048,.009,1);link(noise.outputs["Fac"],albedo.inputs["Fac"])
rough=n.new("ShaderNodeMapRange");rough.inputs["To Min"].default_value=.115;rough.inputs["To Max"].default_value=.155
link(noise.outputs["Fac"],rough.inputs["Value"])
em=n.new("ShaderNodeEmission");out=next(z for z in n if z.type=="OUTPUT_MATERIAL");link(em.outputs[0],out.inputs["Surface"])
target=n.new("ShaderNodeTexImage");bpy.context.scene.render.engine="CYCLES";bpy.context.scene.cycles.samples=2
for name,output in [("albedo",albedo.outputs["Color"]),("roughness",rough.outputs["Result"])]:
    img=bpy.data.images.new("Liquid blood "+name,width=512,height=512,alpha=False,is_data=name=="roughness")
    target.image=img;n.active=target;link(output,em.inputs["Color"])
    bpy.ops.object.bake(type="EMIT",margin=6)
    img.filepath_raw=str(here/("armstrong-"+name+".png"));img.file_format="PNG";img.save()
