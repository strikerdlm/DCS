"""Check real exported SI positions, topology, routes and animation containment.

Runs in Blender for its BVH accelerator, using the GLB binary accessors directly.
"""
from pathlib import Path
from collections import Counter
import hashlib
import json
import math
import struct
import numpy as np
import bpy
from mathutils import Quaternion,Vector
from mathutils.bvhtree import BVHTree
HERE=Path(__file__).resolve().parent;ANIM=HERE.parent
file=ANIM/"public"/"meshes"/"alveolar.glb"
raw=file.read_bytes()
assert raw[:4]==b"glTF"
n=struct.unpack_from("<I",raw,12)[0];g=json.loads(raw[20:20+n]);bin_data=raw[28+n:]
index=ANIM/"public"/"meshes"/"alveolar.json";spec=json.loads(index.read_text(encoding="utf-8"))
def accessor(i):
    a=g["accessors"][i];v=g["bufferViews"][a["bufferView"]]
    cols={"VEC3":3,"VEC4":4,"VEC2":2,"SCALAR":1}[a["type"]]
    dtype={5121:"u1",5123:"<u2",5125:"<u4",5126:"<f4"}[a["componentType"]]
    buf=np.frombuffer(bin_data,dtype=dtype,count=a["count"]*cols,offset=v.get("byteOffset",0)+a.get("byteOffset",0))
    return buf.reshape((-1,cols))
nodes=g["nodes"];named={o["name"]:i for i,o in enumerate(nodes)}
root=nodes[named["alveolar_subject"]]
assert np.max(np.abs(np.array(root["scale"])-.0001))<1e-10
scale=1e6*root["scale"][0]
def geom(node):
    p=g["meshes"][node["mesh"]]["primitives"][0]
    return accessor(p["attributes"]["POSITION"])*scale,accessor(p["indices"]).reshape((-1,3))
plex=nodes[named["Continuous pulmonary capillary plexus"]]
v,i=geom(plex)
tree=BVHTree.FromPolygons(v.tolist(),i.tolist(),all_triangles=True)
# The shared capillary envelope must be watertight and connected, including its open-cut end caps.
_,weld=np.unique(np.rint(v*1e4).astype(np.int64),axis=0,return_inverse=True)
tri=weld[i];edges=np.sort(np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]]),axis=1)
_,counts=np.unique(edges,axis=0,return_counts=True)
assert np.all(counts==2),Counter(counts)
parents=list(range(int(weld.max())+1))
def find(a):
    while parents[a]!=a:
        parents[a]=parents[parents[a]];a=parents[a]
    return a
for a,b in edges:
    ra=find(a);rb=find(b)
    if ra!=rb: parents[ra]=rb
components=len(set(find(k) for k in range(len(parents))))
if components!=1:
    ids=np.array([find(int(w)) for w in weld])
    print("PLEXUS_COMPONENTS",[(int(sum(ids==item)),v[ids==item].min(axis=0).tolist(),v[ids==item].max(axis=0).tolist()) for item in np.unique(ids)],flush=True)
assert components==1,components
directions=[Vector((.19,.31,.93)).normalized(),Vector((.53,-.62,.58)).normalized(),Vector((-.37,.86,.34)).normalized()]
def crossing_parity(q,direction):
    count=0;start=q
    for _ in range(90):
        hit,_,_,_=tree.ray_cast(start,direction,1000)
        if hit is None:return count%2
        start=hit+direction*.00065;count+=1
    raise ValueError("Ray failed to leave the bounded mesh")
def signed(q):
    q=Vector(q);nearest,n,_,d=tree.find_nearest(q)
    if nearest is None: raise ValueError("Missing vessel triangle")
    if (q-nearest).dot(n)<=0:return -d
    # On narrow V-shaped junctions the closest triangulated feature can have
    # a neighboring face normal inconsistent with its true signed distance.
    return -d if sum(crossing_parity(q,direction) for direction in directions)>=2 else d
route_report={}
for name in ("upper","middle","lower"):
    path=np.array(spec["routes"][name])*1e6;radius=spec["radiusUm"][name];rec=spec["routeMetrics"][name]
    check=[signed(p) for p in path[1:-1]]
    k=rec["bottleneckIndex"];n=spec["exchange"][name]["surfaceNormal"]
    hit,_,_,dist=tree.ray_cast(Vector(path[k]),Vector(n),40)
    assert hit is not None
    route_report[name]={"samples":len(path),"exteriorInteriorStations":sum(d>.03 for d in check),
                        "nominalBottleneckRadiusUm":radius[k],"triangleRayRadiusUm":round(dist,4),
                        "lengthUm":round(float(np.linalg.norm(np.diff(path,axis=0),axis=1).sum()),5)}
    assert abs(dist-radius[k])<.6,route_report[name]
    if max(check)>.03:
        for j,x in enumerate(check,1):
            if x>.03: print("OUTSIDE_STATION",name,j,x,path[j].tolist(),flush=True)
    assert max(check)<.06,route_report[name]
    exchange=np.array(spec["routes"]["exchange_"+name])*1e6
    thickness=np.linalg.norm(np.diff(exchange,axis=0),axis=1)
    assert np.allclose(thickness[1:4],[.14,.09,.17],atol=3e-6)
assert len(g["animations"])==1
clip=g["animations"][0];assert clip["name"]==spec["clipName"]
tracks={}
for ch in clip["channels"]:
    sam=clip["samplers"][ch["sampler"]];node=ch["target"]["node"];prop=ch["target"]["path"]
    assert nodes[node]["name"].startswith("RBC_")
    assert sam.get("interpolation","LINEAR")=="LINEAR"
    tracks[(node,prop)]=(accessor(sam["input"]).ravel().astype(float),accessor(sam["output"]).astype(float))
def value(node,prop,t):
    times,arr=tracks[(node,prop)];k=max(0,min(len(times)-2,int(np.searchsorted(times,t,side="right"))-1))
    u=max(0,min(1,(t-times[k])/(times[k+1]-times[k])))
    def q(v):return Quaternion((v[3],v[0],v[1],v[2]))
    if prop=="rotation":return np.array(q(arr[k]).slerp(q(arr[k+1]),u).to_matrix())
    return arr[k]*(1-u)+arr[k+1]*u
max_s=-1e4;outside=0;total=0;worst=None;duration=spec["clipDurationSec"]
for node in sorted(set(i for i,p in tracks)):
    o=nodes[node];p,_=geom(o)
    p=np.unique(np.round(p,5),axis=0)
    # Every exported mesh vertex at keyframes and half-frame interpolants.
    for t in np.linspace(0,duration,193):
        s=value(node,"scale",t)
        if max(s)<1e-5:continue
        pos=value(node,"translation",t)*scale
        rot=value(node,"rotation",t);world=(p*s)@rot.T+pos
        for q in world:
            d=signed(q);total+=1
            if d>max_s:max_s=d;worst=[o["name"],round(t,6),list(np.round(q,4))]
            if d>.012:outside+=1
assert len(tracks)==81
for times,_ in tracks.values():
    assert times[-1]<=duration+2e-6
assert max(tt[-1] for tt,_ in tracks.values())>=duration-2e-6
expected_images=all(im.get("bufferView") is not None for im in g["images"])
assert expected_images
# Static authored anatomy is located about origin; only RBC nodes have other TRS.
statics=[o for o in nodes if "mesh" in o and "translation" not in o and not o["name"].startswith("RBC_")]
bounds=np.concatenate([geom(o)[0] for o in statics]).astype(float)/1e6
b={"min":bounds.min(axis=0).tolist(),"max":bounds.max(axis=0).tolist()}
spec["bounds"]=b
index.write_text(json.dumps(spec,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8",newline="\n")
digest=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
tris=sum(len(accessor(p["indices"]))//3 for o in nodes if "mesh" in o for p in g["meshes"][o["mesh"]]["primitives"])
report={"source":"Actual embedded GLB vertex/index/animation data","blender":bpy.app.version_string,
        "glbSha256":digest(file),"masterSha256":digest(HERE/"alveolar.blend"),"indexSha256":digest(index),
        "boundsMetres":b,"meshNodes":sum("mesh" in o for o in nodes),"materials":len(g["materials"]),
        "renderedTrianglesIncludingOptionalConduit":tris,"embeddedImages":len(g["images"]),
        "plexusTriangles":len(i),"plexusComponents":components,"plexusBoundaryOrNonmanifoldEdges":int(sum(counts!=2)),
        "routes":route_report,"clipName":clip["name"],"animatedObjects":len(tracks)//3,
        "durationSec":duration,"nativeFrameRate":120,"channels":len(tracks),
        "visibility":"Conditional bypass is hidden in master and by runtime; buffer is available explicitly.",
        "sampledRbcVertices":total,"timeSamplesPerCell":193,"verticesOutsideLumenTolerance":outside,"toleranceUm":.012,
        "worstSignedClearanceUm":round(float(max_s),6),"worstNodeTimePointUm":worst,
        "limitations":"Finite animation sampling. Dimensions, pose, perfusion and geometry are illustrative. No subject-specific reconstruction or biological calibration."}
target=ANIM/"qa"/"blender"/"alveolar.json"
target.write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8",newline="\n")
print("ALVEOLAR_QA",json.dumps({k:report[k] for k in ["glbSha256","renderedTrianglesIncludingOptionalConduit","sampledRbcVertices","verticesOutsideLumenTolerance","worstSignedClearanceUm"]}),flush=True)
assert outside==0,(outside,max_s,worst)
