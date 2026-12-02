"""Run native asset QA on principal surfaces, and render a second inspection view."""
from pathlib import Path
import argparse
import json
import sys
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
arg=argparse.ArgumentParser()
arg.add_argument("--skills",type=Path,default=Path.home()/".codex"/"skills")
args=arg.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
sys.path.insert(0,str(args.skills/"blender-asset-qa"/"scripts"))
import qa_check
qa=HERE.parent/"qa"/"blender"
bpy.ops.wm.open_mainfile(filepath=str(HERE/"alveolar.blend"))
scene=bpy.context.scene
# Perfused cells intentionally move inside the outer cast. Thin-side patches
# share interfaces, with exposed edges in this cutaway. Check individual native
# component geometries separately, then test the complete assembly in the GLB verifier.
names=["Open alveolar airspace walls","Continuous pulmonary capillary plexus","RBC_middle_00",
       "Superior folded septum","Exchange middle · Type I epithelium","Alveolar type II cell 1",
       "Type I nuclear profile 1","conditional_AV_conduit"]
results={}
for name in names:
    ob=bpy.data.objects[name];ob.hide_set(False)
    sample=ob
    if name=="RBC_middle_00":
        # Check the topology of the native neutral disc independently from
        # its intentional animated deformation, verified against the GLB.
        sample=bpy.data.objects.new("Neutral erythrocyte inspection",ob.data)
        scene.collection.objects.link(sample)
    result=qa_check.run(objects=[sample.name],profile="game",eps=.000005,tol=.00015,max_tris=180000)
    results[name]={"pass":result["pass"],"errors":result["errors"],"warnings":result["warnings"],
                   "mesh":result["objects"][sample.name]}
    if sample!=ob:bpy.data.objects.remove(sample,do_unlink=True)
bpy.data.objects["conditional_AV_conduit"].hide_set(True)
output={"blender":bpy.app.version_string,"nativeUnitUm":100,"checks":results,
        "tolerance":{"coplanarityUm":.0005,"contactUm":.015},
        "interpretation":"Local origin lies in the specimen, so component geometry can be on either side of the software ground plane. The erythrocytes have animated non-uniform scale and the thin exchange slivers have exposed borders. See the GLB containment and topology report for the whole animated assembly."}
(qa/"alveolar-native.json").write_text(json.dumps(output,indent=2)+"\n",encoding="utf-8",newline="\n")
# Use the same physically based scene in an oblique closer view of the joint membrane.
cam=scene.camera;target=Vector((0,.23,-.025))
cam.location=(1.15,-2.94,1.29);cam.rotation_euler=(target-cam.location).to_track_quat("-Z","Y").to_euler()
cam.data.ortho_scale=2.26
scene.frame_set(74);scene.render.resolution_x=900;scene.render.resolution_y=570
scene.render.filepath=str(qa/"alveolar-detail.png");bpy.ops.render.render(write_still=True)
print("NATIVE_QA",[(name,item["pass"],len(item["warnings"])) for name,item in results.items()],flush=True)
