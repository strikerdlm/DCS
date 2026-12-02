"""Verify the actual two morphed blood volumes in the shipped GLB against the TS exposure."""
from pathlib import Path
import hashlib,json,math,struct,subprocess
import numpy as np
from PIL import Image
H=Path(__file__).resolve().parent;A=H.parent;P=A/"public";Q=A/"qa"/"blender"
f=P/"meshes"/"armstrong-blood.glb";j=P/"meshes"/"armstrong-blood.json"
gbytes=f.read_bytes();n=struct.unpack_from("<I",gbytes,12)[0];g=json.loads(gbytes[20:20+n]);blob=gbytes[n+28:]
spec=json.loads(j.read_text(encoding="utf8"))
model=json.loads(subprocess.check_output(["node",str(A/"video"/"armstrong-frames.mjs")],text=True))["frames"]
def read(i):
    a=g["accessors"][i]
    dims={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4}[a["type"]]
    dt=np.dtype({5121:"u1",5123:"<u2",5125:"<u4",5126:"<f4"}[a["componentType"]])
    def view(key,count,nc,dtype,off=0):
        v=g["bufferViews"][key]
        return np.ndarray((count,nc),dtype=dtype,buffer=blob,offset=v.get("byteOffset",0)+off,
                          strides=(v.get("byteStride",nc*dtype.itemsize),dtype.itemsize))
    data=view(a["bufferView"],a["count"],dims,dt,a.get("byteOffset",0)).astype(float) if "bufferView" in a else np.zeros((a["count"],dims))
    if "sparse" in a:
        sp=a["sparse"];ind=sp["indices"];vals=sp["values"]
        idt=np.dtype({5121:"u1",5123:"<u2",5125:"<u4"}[ind["componentType"]])
        ids=view(ind["bufferView"],sp["count"],1,idt,ind.get("byteOffset",0)).ravel()
        data[ids]=view(vals["bufferView"],sp["count"],dims,dt,vals.get("byteOffset",0))
    return data
nodes=g["nodes"];by_name={o["name"]:i for i,o in enumerate(nodes)}
parents={c:i for i,o in enumerate(nodes) for c in o.get("children",[])}
clip=g["animations"][0];assert clip["name"]=="Thermal comparison" and len(g["animations"])==1
assert all("vapor" not in s.lower() for s in by_name)
assert len(clip["channels"])==2 and len(g["images"])==2 and all("bufferView" in im for im in g["images"])
samps={nodes[c["target"]["node"]]["name"]:clip["samplers"][c["sampler"]] for c in clip["channels"] if c["target"]["path"]=="weights"}
times=np.arange(288)/24;refs=[];results={}
def unique_sorted(a):
    return np.unique(np.round(a,8),axis=0)
for case in ("warm","cool"):
    name=case+"_free_surface";o=nodes[by_name[name]];mesh=g["meshes"][o["mesh"]]
    assert len(mesh["primitives"])==1 and mesh["extras"]["targetNames"]==["Pressure relief"]
    prim=mesh["primitives"][0];assert len(prim["targets"])==1 and "NORMAL" in prim["targets"][0]
    base=read(prim["attributes"]["POSITION"])*10;delta=read(prim["targets"][0]["POSITION"])*10 # mm
    normal=read(prim["attributes"]["NORMAL"]);normalDelta=read(prim["targets"][0]["NORMAL"])
    normalChange=float(np.linalg.norm(normalDelta,axis=1).max());assert normalChange>.02
    assert np.allclose(delta[:,[0,2]],0) and delta[:,1].min()>=-1e-8
    tri=read(prim["indices"]).reshape((-1,3)).astype(int)
    _,weld=np.unique(np.round(base,5),axis=0,return_inverse=True)
    tf=weld[tri];edges=np.sort(np.concatenate([tf[:,[0,1]],tf[:,[1,2]],tf[:,[2,0]]]),axis=1)
    _,count=np.unique(edges,axis=0,return_counts=True)
    assert np.all(count==2),(case,count.min(),count.max())
    # The free surface/bottom must form one connected shell even after UV seams split the GLB vertices.
    parent=np.arange(int(weld.max())+1)
    def find(x):
        while parent[x]!=x:parent[x]=parent[parent[x]];x=parent[x]
        return x
    for a,b in edges:parent[find(a)]=find(b)
    components=len({find(x) for x in range(len(parent))});assert components==1
    radii=np.linalg.norm(base[:,[0,2]],axis=1)
    assert np.max(abs(delta[(radii>9.5)|(base[:,1]<-.01)]))==0
    assert abs(np.max(delta[:,1])-.4)<1e-5
    assert name in samps and samps[name].get("interpolation","LINEAR")=="LINEAR"
    st=read(samps[name]["input"]).ravel();vv=read(samps[name]["output"]).ravel()
    evaluated=np.interp(times,st,vv);expected=np.array([r[case]["relief"] for r in model])
    error=float(abs(evaluated-expected).max());assert error<1.2e-4,(case,error)
    assert np.allclose(evaluated[[0,144,287]],[0,1,1 if case=="warm" else 0],atol=2e-5)
    checks=[]
    for t0,t1 in zip(spec["section"]["baseline"],spec["section"]["peak"]):
        pick=np.flatnonzero((abs(base[:,0]-t0[0])<1e-5)&(abs(base[:,2])<1e-6)&(base[:,1]>=-1e-6))
        assert len(pick)>0,(case,t0)
        checks.append(max(abs(base[pick[0],1]-t0[1]),abs(base[pick[0],1]+delta[pick[0],1]-t1[1])))
    assert max(checks)<2e-5,max(checks)
    refs.append((prim["material"],unique_sorted(np.hstack([base,delta,normal,normalDelta]))))
    results[case]={"nodes":1,"connectedShells":components,"nonmanifoldEdges":int(sum(count!=2)),"triangles":len(tri),
                   "morphTargets":1,"maximumNormalVectorChange":normalChange,
                   "maximumRiseMm":round(float(delta[:,1].max()),6),"animatedFramesChecked":288,
                   "maximumAbsoluteWeightError":error,"registeredSectionVertices":len(checks),"maximumSectionErrorMm":max(checks),
                   "weightsAtBaselineArrivalEndpoint":evaluated[[0,144,287]].tolist()}
assert refs[0][0]==refs[1][0] and np.array_equal(refs[0][1],refs[1][1])
# Binary locations of shared native-centimetre geometry after root transform.
def node_matrix(o):
    x,y,z,w=o.get("rotation",[0,0,0,1]);rot=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
                    [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
    m=np.eye(4);m[:3,:3]=rot@np.diag(o.get("scale",[1,1,1]));m[:3,3]=o.get("translation",[0,0,0]);return m
allp=[];cellChecks=0;maxCellRadiusUm=0.;maxCellAbsXUm=0.
for k,o in enumerate(nodes):
    if "mesh" not in o:continue
    t=node_matrix(o);h=k
    while h in parents:h=parents[h];t=node_matrix(nodes[h])@t
    for p in g["meshes"][o["mesh"]]["primitives"]:
        a=read(p["attributes"]["POSITION"])
        if o["name"].startswith("vessel_RBC_"):
            cellT=node_matrix(o)
            cellPoints=(a@cellT[:3,:3].T+cellT[:3,3])*10000
            maxCellRadiusUm=max(maxCellRadiusUm,float(np.linalg.norm(cellPoints[:,1:],axis=1).max()))
            maxCellAbsXUm=max(maxCellAbsXUm,float(abs(cellPoints[:,0]).max()))
            cellChecks+=len(cellPoints)
        for pts in ([a,a+read(p["targets"][0]["POSITION"])] if "targets" in p else [a]):
            allp.append(pts@t[:3,:3].T+t[:3,3])
allp=np.vstack(allp)
assert sum(o["name"].startswith("vessel_RBC_") for o in nodes)==8 and cellChecks>1000
assert maxCellRadiusUm<7.4 and maxCellAbsXUm<51.4
spec["bounds"]={"min":allp.min(axis=0).tolist(),"max":allp.max(axis=0).tolist()}
j.write_text(json.dumps(spec,ensure_ascii=False,indent=2)+"\n",encoding="utf-8",newline="\n")
# Both distributable plates come directly from native matched camera frames.
for source,target in [("baseline","baseline"),("surface","endpoint")]:
    with Image.open(Q/("armstrong-"+source+".png")) as im:
        assert im.size==(1280,720);im.convert("RGB").save(P/"plates"/("armstrong-thermal-"+target+".webp"),"WEBP",quality=94,method=6)
digest=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
report={"glbSha256":digest(f),"masterSha256":digest(H/"armstrong-blood.blend"),"indexSha256":digest(j),
        "frameSourceSha256":digest(A/"video"/"armstrong-frames.mjs"),"glbBytes":len(gbytes),"blenderFrameRange":[0,287],
        "nativeFramesPerSecond":24,"movieSeconds":12,"sharedMaterial":True,"identicalBaselineAndTargetVertexSets":True,"arms":results,
        "staticCellVerticesChecked":cellChecks,"maximumCellRadiusUm":maxCellRadiusUm,"maximumAbsoluteCellAxialPositionUm":maxCellAbsXUm,
        "vaporCapMeshes":0,"textureBakes":2,"dishNominalDiameterMm":21.9,"inputTemperatureC":[37,36.75],"frame144":"63,000 ft arrival",
        "frame287":"End of prescribed cooling after one physical second","warmEndpointMarginKpa":model[-1]["warm"]["marginKpa"],
        "coolEndpointMarginKpa":model[-1]["cool"]["marginKpa"],"distinctNativeGeometryPoses":len({(r["warm"]["relief"],r["cool"]["relief"]) for r in model}),
        "webpSha256":{t:digest(P/"plates"/("armstrong-thermal-"+t+".webp")) for t in ["baseline","endpoint"]},
        "scope":"Geometric continuity, animation registration, group comparability, source-model conformance and matched rendering. The shape amplitude and the prescribed cooling are illustrative."}
(Q/"armstrong.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8",newline="\n")
print(json.dumps(report,indent=2))
