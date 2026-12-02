"""Shared, dimensioned geometry for the matched-temperature chamber specimens."""
from pathlib import Path
import json,math
HERE=Path(__file__).resolve().parent
CENTERS={"warm":-12.4,"cool":12.4}
VESSEL=(0,-4.7,3.2)
MAGNIFICATION=76
FPS=24
NFRAMES=287
RADII=[.15*i for i in range(1,67)]+[10.12,10.32,10.50,10.66,10.77,10.85,10.90,10.92]
POCKETS=[(-2.25,0.0,4.5,.40),(5.15,3.6,3.25,.17)]
def baseline(x,z):
    r=math.hypot(x,z)
    return .195*max(0,math.exp((r-10.92)/.29)-math.exp((8.2-10.92)/.29))
def relief(x,z):
    return sum(h*max(0,1-((x-a)**2+(z-b)**2)/r**2)**3 for a,b,r,h in POCKETS)
def section():
    xs=[i*.15 for i in range(-50,51)]
    return {"units":"mm","axis":"x","zMm":0,"xRangeMm":[-7.5,7.5],"yRangeMm":[0,.5],
            "verticalExaggeration":5,
            "baseline":[[round(x,6),round(baseline(x,0),9)] for x in xs],
            "peak":[[round(x,6),round(baseline(x,0)+relief(x,0),9)] for x in xs]}
def metadata():
    def m(a):return [round(v/1000,12) for v in a]
    return {"name":"armstrong-blood","file":"armstrong-blood.glb","clipName":"Thermal comparison",
        "clipDurationSec":NFRAMES/FPS,"playbackDurationSec":12,"fps":FPS,"frameRange":[0,NFRAMES],
        "sourceClock":"video/armstrong-frames.mjs","arrivalFrame":144,
        "arms":{key:{"root":key+"_dish","mesh":key+"_free_surface","target":"Pressure relief","targetIndex":0,
                "center":m((x,0,0)),"sampleRadiusMm":10.92,"centralDepthMm":1.0} for key,x in CENTERS.items()},
        "camera":{"direction":[0,.48,1],"target":m((0,-2.4,0))},
        "section":section(),"landmarks":{"warmCenter":m((CENTERS["warm"],0,0)),"coolCenter":m((CENTERS["cool"],0,0)),
              "intravascularCells":m(VESSEL),"confinedVessel":m(VESSEL)},
        "bounds":{"min":m((-24.155,-5.7,-11.755)),"max":m((24.155,1.60,11.755))},
        "physicalScales":{"vesselDisplayMagnification":MAGNIFICATION,"vesselRadiusUm":7.6,"erythrocyteDiameterUm":7.3},
        "axes":"glTF world metres; +X right, +Y up from the sample, +Z toward the viewer.",
        "scope":"The closed liquid volumes each have one localized, continuous surface morph. Prescribed temperature sensitivity and normalized displacement are teaching assumptions. The chamber specimens share geometry, materials, pressure and camera."}
def save_metadata():
    p=HERE.parent/"public"/"meshes"/"armstrong-blood.json"
    p.write_text(json.dumps(metadata(),indent=2,ensure_ascii=False)+"\n",encoding="utf-8",newline="\n")
if __name__=="__main__":save_metadata()
