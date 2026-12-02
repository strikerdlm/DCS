"""Physical centerlines of an authored alveolar septal cutaway, in micrometres.

Coordinates are (x right along net perfusion, y up on the cut face, z toward viewer).
The three named perfusion routes share their inlet and outlet and cross-connect via
the same junction nodes used to build the complete local plexus.
"""
import math
from itertools import pairwise

LANES = {"upper": 4, "middle": 2, "lower": 0}
ALVEOLI = [(-9, 2, 111, 76), (-124, 42, 61, 66), (76, 80, 82, 57),
           (114, -54, 65, 70), (-75, -88, 78, 57)]
ROWS = 5
COLS = 11

def surface(x, y):
    # Compound curving recessed faces, merging at retained septal ridges.
    xw=x+4*math.sin(y/32); yw=y+2.3*math.sin(x/27)
    pockets=[max(0,1-((xw-a)/rx)**2-((yw-b)/ry)**2) for a,b,rx,ry in ALVEOLI]
    return 12 - 55*max(pockets)**1.75 + 2*math.sin(.029*x+.022*y) + 1.5*math.cos(y/17)

def normal(x,y):
    d=.001
    n=(-(surface(x+d,y)-surface(x-d,y))/(2*d), -(surface(x,y+d)-surface(x,y-d))/(2*d), 1)
    m=math.sqrt(sum(a*a for a in n))
    return tuple(a/m for a in n)

def skin_point(x,y,offset):
    n=normal(x,y)
    return (x+offset*n[0],y+offset*n[1],surface(x,y)+offset*n[2])

def node_xy(col,row):
    wobble=math.sin(col*2.82+row*1.86)
    return (-79+col*15.6+2.6*wobble, (row-2)*12.1+5*math.sin(col*.48)+2.05*math.sin(1.67*col+.62*row))

def catmull(p0,p1,p2,p3,t):
    return tuple(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3) for a,b,c,d in zip(p0,p1,p2,p3))

def smooth2(points):
    out=[]
    for i,(p,q) in enumerate(pairwise(points)):
        a=points[max(0,i-1)]; d=points[min(len(points)-1,i+2)]
        count=max(3,math.ceil(math.dist(p,q)/1.35))
        out += [catmull(a,p,q,d,k/count) for k in range(count)]
    return out+[points[-1]]

def radius_at(x,row):
    # Calibres used by the educational transport model. A smooth focal constriction
    # makes each narrowest station identifiable in the actual interpolated route.
    baseline=4.05+row*.055
    target=[3.6,3.4,2.85,3.4,3.25][row]
    center=[18,29,3,-12,-24][row]
    return baseline-(baseline-target)*math.exp(-((x-center)/13)**2)

def ramp(v): return max(0,min(1,v))

def path2(xy,rf):
    coords=smooth2(xy)
    radii=[rf(x,y) for x,y in coords]
    return [skin_point(x,y,r*.84) for (x,y),r in zip(coords,radii)],radii

def network():
    sections={}
    a=(-114,-5); b=(112,7)
    sections["inlet"]=path2([(-162,-24),(-142,-18),(-124,-9),a],lambda x,y:7.1+3.1*ramp((-114-x)/48))
    sections["outlet"]=path2([b,(126,12),(144,16),(162,18)],lambda x,y:7.3+3*ramp((x-112)/50))
    for row in range(ROWS):
        rowxy=[node_xy(c,row) for c in range(COLS)]
        # Exact common radii at arterial/venous junctions keep all dense lanes co-registered.
        def rowradius(x,y,row=row,rowxy=rowxy):
            base=radius_at(x,row)
            if x<rowxy[0][0]: return base+(7.1-base)*ramp((rowxy[0][0]-x)/(rowxy[0][0]+114))
            if x>rowxy[-1][0]: return base+(7.3-base)*ramp((x-rowxy[-1][0])/(112-rowxy[-1][0]))
            return base
        sections["lane"+str(row)]=path2([a,(-101,-5+(row-2)*6.6),*rowxy,(98,6+(row-2)*6.1),b],rowradius)
    for col in range(1,COLS-1):
        for row in range(ROWS-1):
            if (col+row)%2==0 or col in (3,7):
                p=node_xy(col,row); q=node_xy(col,row+1)
                r1=radius_at(p[0],row);r2=radius_at(q[0],row+1)
                coords=smooth2([p,((p[0]+q[0])*.5+2.4*math.sin(col+row),(p[1]+q[1])*.5),q])
                radii=[r1+(r2-r1)*k/(len(coords)-1) for k in range(len(coords))]
                sections[f"bridge{col}-{row}"]=([skin_point(x,y,r*.84) for (x,y),r in zip(coords,radii)],radii)
    # A proximal cut stump supports inlet station zero without altering its
    # physical coordinates or any transported centreline/radius sample.
    sections["proximalCut"]=path2([(-188,-38),(-178,-32),(-169,-27),(-162,-24)],
                                  lambda x,y:10.2+6.7*ramp((-162-x)/26))
    return sections

def reviewed_routes(sections):
    result={}
    for name,row in LANES.items():
        parts=[sections[k] for k in ["inlet","lane"+str(row),"outlet"]]
        p=parts[0][0]+parts[1][0][1:]+parts[2][0][1:]
        r=parts[0][1]+parts[1][1][1:]+parts[2][1][1:]
        distance=[0.]
        for a,b in pairwise(p):distance.append(distance[-1]+math.dist(a,b))
        narrow=r.index(min(r))
        result[name]={"points":p,"radii":r,"cumulative":distance,"length":distance[-1],"narrow":narrow,
                      "bottleneckFraction":distance[narrow]/distance[-1]}
    return result

def coordinate_api():
    """Unrounded centerlines first, then serialize SI coordinates and dimensional QA fields."""
    import json
    from pathlib import Path
    sec=network()
    routes=reviewed_routes(sec)
    av_points=smooth2([(-163,64),(-123,74),(-91,79),(-51,80),(1,74),(45,66),(87,65),(127,70),(163,72)])
    av=[(x,y,-35+4*math.sin(x/63)) for x,y in av_points]
    def meters(p): return [round(float(x)*1e-6,12) for x in p]
    route_data={name:[meters(p) for p in rec["points"]] for name,rec in routes.items()}
    route_data["conditionalAV"]=[meters(p) for p in av]
    route_data["proximalInlet"]=[meters(p) for p in sec["proximalCut"][0]]
    summary={name:{"lengthUm":rec["length"],"minimumRadiusUm":min(rec["radii"]),
                    "bottleneckArcFraction":rec["bottleneckFraction"],"bottleneckIndex":rec["narrow"]}
             for name,rec in routes.items()}
    summary["conditionalAV"]={"lengthUm":sum(math.dist(a,b) for a,b in pairwise(av)),"minimumRadiusUm":27}
    for name,rec in routes.items():
        terminal_index=len(rec["points"])-len(sec["outlet"][0])
        summary[name]["afferentEndFraction"]=rec["cumulative"][len(sec["inlet"][0])-1]/rec["length"]
        summary[name]["outflowStartFraction"]=rec["cumulative"][terminal_index]/rec["length"]
    end_sample=min(range(len(av)),key=lambda i:abs(av[i][0]-127))
    summary["conditionalAV"]["outflowStartFraction"]=sum(math.dist(a,b) for a,b in pairwise(av[:end_sample+1]))/summary["conditionalAV"]["lengthUm"]
    summary["conditionalAV"]["outflowDefinition"]="Terminal segment from x ≈ 127 µm of the independent, hypothetical vascular channel; no individual venule is resolved."
    radius={name:[round(r,7) for r in rec["radii"]] for name,rec in routes.items()}
    radius["conditionalAV"]=[27]*len(av)
    radius["proximalInlet"]=[round(r,7) for r in sec["proximalCut"][1]]
    exchange={}
    for name,rec in routes.items():
        k=rec["narrow"]
        p=rec["points"][k];r=rec["radii"][k]
        tangent=tuple(b-a for a,b in zip(rec["points"][k-1],rec["points"][k+1]))
        tnorm=math.sqrt(sum(a*a for a in tangent)); tangent=tuple(x/tnorm for x in tangent)
        n=normal(p[0],p[1]);dot=sum(a*b for a,b in zip(n,tangent))
        n=tuple(a-dot*b for a,b in zip(n,tangent));norm=math.sqrt(sum(a*a for a in n));n=tuple(a/norm for a in n)
        ordered=[tuple(c+h*f for c,f in zip(p,n)) for h in (0,r,r+.14,r+.23,r+.4,r+11)]
        route_data["exchange_"+name]=[meters(q) for q in ordered]
        exchange[name]={"relativeThicknessUm":{"endothelium":.14,"sharedBasalLamina":.09,"typeIEpithelium":.17},
                        "surfaceNormal":list(n),"landmarkOrder":["lumenCenter","luminalEndothelium","endothelialBase","epithelialBase","airFacingEpithelium","airspace"]}
    mark={"arteriole":sec["inlet"][0][12],"septalCapillary":routes["middle"]["points"][routes["middle"]["narrow"]],
          "venule":sec["outlet"][0][-8],"alveolarAir":(-45,51,5),"typeII":skin_point(66,42,3.5)}
    landmarks={k:meters(p) for k,p in mark.items()}
    landmarks["airBloodBarrier"]=route_data["exchange_middle"][3]
    spec={"stage":"alveolar","file":"alveolar.glb","metersPerMicrometer":1e-6,
          "coordinateSystem":"glTF world metres. +X perfusion across this cutaway; +Y up on its local section; +Z faces the camera. No patient coordinate registration.",
          "routes":route_data,"radiusUm":radius,"routeMetrics":summary,"exchange":exchange,"landmarks":landmarks,
          "bounds":{"min":meters((-168,-113,-64)),"max":meters((168,113,20))},
          "camera":{"direction":[.035,.12,1],"target":meters((0,0,-17))},
          "clipName":"Septal perfusion","clipDurationSec":.8,"referenceRbcName":"RBC_middle_00",
          "conditionalAVNode":"conditional_AV_conduit","conditionalAVRadiusUm":27,
          "scope":"Authored local microanatomy. Larger conduit is a separate, conjectural vascular bypass comparison. Cell speeds, pulsatility, profiles and scale parameters are illustrative."}
    output=Path(__file__).resolve().parents[1]/"public"/"meshes"/"alveolar.json"
    output.write_text(json.dumps(spec,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8",newline="\n")
    return spec

if __name__=="__main__":
    for n,v in reviewed_routes(network()).items():
        print(n, "length",v["length"],"bottleneck radius",min(v["radii"]),"at",v["bottleneckFraction"])
