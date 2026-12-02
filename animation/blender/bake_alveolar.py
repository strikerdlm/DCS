"""Bake a subtle epithelial texture. Run in a clean Blender background process."""
from pathlib import Path
import bpy

folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_plane_add()
m=bpy.data.materials.new("Alveolar epithelium pigment and moisture master")
m.use_nodes=True
bpy.context.object.data.materials.append(m)
n=m.node_tree.nodes
link=m.node_tree.links.new
out=next(i for i in n if i.type=="OUTPUT_MATERIAL")
uv=n.new("ShaderNodeTexCoord")
noise=n.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value=9
noise.inputs["Detail"].default_value=3.2
link(uv.outputs["UV"],noise.inputs["Vector"])
cells=n.new("ShaderNodeTexVoronoi")
cells.voronoi_dimensions="2D"
cells.feature="DISTANCE_TO_EDGE"
cells.inputs["Scale"].default_value=19
link(uv.outputs["UV"],cells.inputs["Vector"])
ramp=n.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position=.16
ramp.color_ramp.elements[0].color=(.35,.115,.110,1)
ramp.color_ramp.elements[1].position=.84
ramp.color_ramp.elements[1].color=(.66,.32,.28,1)
link(noise.outputs["Fac"],ramp.inputs["Fac"])
rough=n.new("ShaderNodeMapRange")
rough.inputs["From Max"].default_value=.35
rough.inputs["To Min"].default_value=.36
rough.inputs["To Max"].default_value=.5
link(cells.outputs["Distance"],rough.inputs["Value"])
emit=n.new("ShaderNodeEmission");link(emit.outputs[0],out.inputs["Surface"])
tex=n.new("ShaderNodeTexImage")
bpy.context.scene.render.engine="CYCLES";bpy.context.scene.cycles.samples=2
for key,src in [("albedo",ramp.outputs["Color"]),("roughness",rough.outputs["Result"])]:
    image=bpy.data.images.new("Alveolar "+key,512,512,alpha=False,is_data=key=="roughness")
    tex.image=image;n.active=tex
    link(src,emit.inputs["Color"])
    bpy.ops.object.bake(type="EMIT",margin=4)
    image.filepath_raw=str(folder/("alveolar-"+key+".png"));image.file_format="PNG";image.save()
