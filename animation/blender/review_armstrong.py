"""Inspect actual production neutral meshes at a consistent unit per kind of part."""
from pathlib import Path
import argparse,json,sys
import bpy
from mathutils import Matrix
here=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument("--skills",type=Path,default=Path.home()/".codex"/"skills")
args=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
sys.path.insert(0,str(args.skills/"blender-asset-qa"/"scripts"));import qa_check
bpy.ops.wm.open_mainfile(filepath=str(here/"armstrong-blood.blend"))
scene=bpy.context.scene;scene.frame_set(0)
depsgraph=bpy.context.evaluated_depsgraph_get()
cases=[("warm_free_surface","mm"),("cool_free_surface","mm"),("warm_wall","mm"),
       ("cool_wall","mm"),("warm_rim","mm"),("Circumferentially intact perfused wall","µm"),
       ("Confined optical blood column","µm"),("vessel_RBC_00","µm")]
checks={}
for name,unit in cases:
    base=bpy.data.objects[name]
    mesh=bpy.data.meshes.new_from_object(base.evaluated_get(depsgraph),preserve_all_data_layers=True,depsgraph=depsgraph)
    mesh.transform(Matrix.Scale(10 if unit=="mm" else 10000,4))
    ob=bpy.data.objects.new("Component inspection",mesh);bpy.context.scene.collection.objects.link(ob)
    r=qa_check.run(objects=[ob.name],profile="game",eps=.000003,tol=.0001,max_tris=180000)
    checks[name]={"qaUnit":unit,"pass":r["pass"],"errors":r["errors"],"warnings":r["warnings"],"metrics":r["objects"][ob.name]}
    bpy.data.objects.remove(ob,do_unlink=True);bpy.data.meshes.remove(mesh)
out={"blender":bpy.app.version_string,"checks":checks,"scope":"Neutral surfaces, evaluated individually in millimetres or micrometres. Additional motion, registration and gate checks use the delivered GLB."}
(here.parent/"qa"/"blender"/"armstrong-native.json").write_text(json.dumps(out,indent=2,ensure_ascii=False)+"\n",encoding="utf-8",newline="\n")
print("ARMSTRONG_NATIVE_QA",[(k,v["pass"],v["errors"]) for k,v in checks.items()],flush=True)
assert all(entry["pass"] for entry in checks.values()),checks
