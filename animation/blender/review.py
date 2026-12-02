"""Run the installed Blender asset checks and make multi-angle image sheets."""

import argparse, json, sys
from pathlib import Path
import bpy

p = argparse.ArgumentParser()
p.add_argument("--skills", type=Path, required=True)
p.add_argument("--stage", required=True)
p.add_argument("--checks-only", action="store_true")
args = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])
here = Path(__file__).resolve().parent
sys.path.insert(0, str(args.skills / "blender-asset-qa" / "scripts"))
import qa_check
import review_shots

stage = args.stage
out = here.parent / "qa" / "blender"
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.open_mainfile(filepath=str(here / (stage + ".blend")))
obs = list(bpy.context.scene.objects)
check = qa_check.run(objects=[o.name for o in obs], profile="game", eps=0.000025, tol=0.003)
report = {
    "stage": stage,
    "profile": "game",
    "coplanar_tolerance_m": 0.000025,
    "contact_tolerance_m": 0.003,
    "atlas_assembly": {k: v for k, v in check.items() if k != "objects"},
    "parts": {
        o.name: {
            "vertices": len(o.data.vertices),
            "triangles": check["objects"][o.name]["tris"],
            "bounds_size_m": list(o.dimensions),
            "materials": len(o.material_slots),
            "qa": check["objects"][o.name],
        }
        for o in obs
    },
}
(out / (stage + ".json")).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
print("ASSEMBLY_QA", stage, check["pass"], len(check["errors"]), len(check["warnings"]), flush=True)
if not args.checks_only:
    # Keep the composites in the release and individual views in the rebuild cache.
    for mode in ("material", "random", "wire"):
        work = here / ".cache" / "sheets" / (stage + "-" + mode + ".png")
        result = review_shots.run(
            objects=[o.name for o in obs],
            out=str(work),
            views=["front", "three_quarter", "top"]
            if stage == "oral"
            else ["front", "three_quarter"],
            mode=mode,
            res=360,
        )
        (out / (stage + "-" + mode + ".png")).write_bytes(work.read_bytes())
