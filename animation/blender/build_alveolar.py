"""Create editable and animated alveolar microanatomy. Run with Blender 5.2.

All geometry functions accept the companion specification's local (x,y,z) in µm.
The native scene magnifies that as 100 µm/BU. At export the subject parent
rescales the whole assembly, including all animation, to real glTF metres.
"""
import bisect
import json
import math
from pathlib import Path
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import alveolar_geometry as geo

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
sc=bpy.context.scene
sc.name="Septal perfusion"
sc.unit_settings.system="METRIC"
sc.unit_settings.scale_length=1e-4
sc.frame_start=0;sc.frame_end=96;sc.render.fps=120
spec=geo.coordinate_api()
network=geo.network();lanes=geo.reviewed_routes(network)
out=HERE.parent/"public"/"meshes"
qa=HERE.parent/"qa"/"blender"
tau=2*math.pi

def B(q): return Vector((q[0],-q[2],q[1]))*.01

def mesh(name,points,faces,material=None,uv=True):
    data=bpy.data.meshes.new(name)
    data.from_pydata([B(p) for p in points],[],faces)
    data.update()
    ob=bpy.data.objects.new(name,data);sc.collection.objects.link(ob)
    if material: data.materials.append(material)
    for poly in data.polygons: poly.use_smooth=True
    if uv: unwrap(ob)
    return ob

def unwrap(ob):
    uv=ob.data.uv_layers.new(name="Planar artwork UV")
    for loop in ob.data.loops:
        p=ob.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=(.5+p.x/3.6,.5+p.z/2.5)

def mat(name,c,rough=.4,alpha=1):
    m=bpy.data.materials.new(name);m.use_nodes=True
    m.diffuse_color=(*c,alpha)
    p=next(n for n in m.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value=(*c,1);p.inputs["Roughness"].default_value=rough
    p.inputs["Alpha"].default_value=alpha
    if alpha<1:
        m.surface_render_method="BLENDED"
        m.use_transparency_overlap=False
        m.use_backface_culling=True
    return m,p

wall,shader=mat("Warm epithelial septum",(.56,.245,.22))
for key,socket in [("albedo","Base Color"),("roughness","Roughness")]:
    image=bpy.data.images.load(str(HERE/("alveolar-"+key+".png")))
    if key=="roughness":image.colorspace_settings.name="Non-Color"
    image.pack()
    t=wall.node_tree.nodes.new("ShaderNodeTexImage");t.image=image
    wall.node_tree.links.new(t.outputs["Color"],shader.inputs[socket])
vascular,vasbs=mat("Opened septum · translucent endothelial lumen cast",(.3,.15,.24),.24,.39)
avmat,_=mat("Separate conditional vascular conduit",(.3,.19,.36),.28,.26)
cyto,_=mat("Granular type-II cytoplasm",(.76,.37,.27),.4)
nuclear,_=mat("Epithelial nucleus",(.33,.13,.19),.37)
ery,_=mat("Hemoglobin · unsaturated red",(.66,.035,.036),.31)
elastic,_=mat("Elastic connective tissue",(.69,.31,.24),.48)
endo,_=mat("Luminal endothelial cytoplasm",(.38,.58,.57),.35)
base,_=mat("Shared epithelial/endothelial basal lamina",(.81,.62,.32),.4)
ep1,_=mat("Type I epithelial leaflet",(.88,.61,.49),.37)
root=bpy.data.objects.new("alveolar_subject",None);sc.collection.objects.link(root)
root["metersPerNativeUnit"]=1e-4
root["scope"]="Original schematic microanatomy guided by serial sections. Scales and transit are teaching assumptions."
def subject(ob,role):
    ob.parent=root;ob["role"]=role;return ob

# A continuous, folded alveolar epithelial surface. The open side faces +Z.
points=[];faces=[];nr=51;na=135
for side in range(2):
    center=len(points)
    points.append(geo.skin_point(0,0,-4.2*side))
    start=len(points)
    for ring in range(1,nr+1):
        for j in range(na):
            angle=tau*j/na;r=ring/nr
            wiggle=1+.035*math.sin(3*angle+.4)+.025*math.cos(5*angle-.5)+.025*math.sin(7*angle)
            x=166*r*math.cos(angle)*wiggle;y=106*r*math.sin(angle)*wiggle
            p=geo.skin_point(x,y,-4.2*side)
            points.append(p)
    for j in range(na):
        face=(center,start+j,start+(j+1)%na)
        faces.append(face[::-1] if side else face)
    for k in range(nr-1):
        for j in range(na):
            a=start+k*na+j;b=start+k*na+(j+1)%na
            face=(a,a+na,b+na,b)
            faces.append(face if not side else face[::-1])
offset=1+nr*na
for j in range(na):
    a=1+(nr-1)*na+j;b=1+(nr-1)*na+(j+1)%na
    faces.append((b,a,a+offset,b+offset))
sheet=subject(mesh("Open alveolar airspace walls",points,faces,wall),"recessed airspace walls")
sheet["alt"]="Several neighboring recessed alveolar airspaces, walls selectively peeled to expose capillary loops."

def septal_edge(label,controls,height):
    """Buckled interalveolar septum rising from the preserved epithelial floor."""
    poly=geo.smooth2(controls)
    pp=[];ff=[];na=16
    for i,(x,y) in enumerate(poly):
        t=i/(len(poly)-1);dx,dy=(Vector(poly[min(i+1,len(poly)-1)])-Vector(poly[max(i-1,0)])).normalized()
        h=height*(.18+.82*math.sin(math.pi*t)**.65)*(.91+.09*math.sin(t*8.2))
        width=2.3+.38*math.sin(6*t+1.2)
        for j in range(na):
            a=tau*j/na;zz=(1+math.sin(a))*.5
            w=width*math.cos(a)*(1.38-.4*zz)+3*zz*math.sin(t*6+.7)
            pp.append((x-dy*w,y+dx*w,geo.surface(x,y)-1.2+zz*h))
    for k in range(len(poly)-1):
        for j in range(na):
            a=k*na+j;b=k*na+(j+1)%na;ff.append((a,b,b+na,a+na))
    ff.append(tuple(reversed(range(na))));ff.append(tuple(range(len(pp)-na,len(pp))))
    ob=subject(mesh(label,pp,ff,wall),"retained interalveolar septum in section")
    return ob

septal_edge("Superior folded septum",[(-153,18),(-127,39),(-89,55),(-57,67),(-26,63),(4,67),(39,64),(75,52),(113,40),(143,24)],32)
septal_edge("Inferior folded septum",[(-145,-36),(-120,-56),(-93,-60),(-71,-66),(-48,-76),(-21,-70),(7,-57),(38,-57),(70,-49),(109,-40),(144,-25)],27)
septal_edge("Upper left septal junction",[(-82,57),(-100,70),(-111,80)],28)
septal_edge("Upper right septal junction",[(50,61),(68,75),(74,95)],26)
septal_edge("Lower septal junction",[(-36,-74),(-51,-88),(-63,-100)],25)

# A closed tubular cross-section swept normal to the local centreline.
def swept(points,radii,steps=12):
    verts=[];faces=[]
    for i,p in enumerate(points):
        t=(Vector(points[min(len(points)-1,i+1)])-Vector(points[max(0,i-1)])).normalized()
        axis=Vector((0,0,1)) if abs(t.z)<.93 else Vector((0,1,0))
        u=t.cross(axis).normalized();v=t.cross(u).normalized()
        for j in range(steps):
            a=tau*j/steps
            verts.append(Vector(p)+radii[i]*(u*math.cos(a)+v*math.sin(a)))
    for i in range(len(points)-1):
        for j in range(steps):
            a=i*steps+j;b=i*steps+(j+1)%steps
            faces.append((a,b,b+steps,a+steps))
    faces.append(tuple(reversed(range(steps))))
    faces.append(tuple(range(len(verts)-steps,len(verts))))
    return verts,faces

verts=[];faces=[]
for name,(pp,rr) in network.items():
    v,f=swept(pp,rr,14);offset=len(verts)
    verts.extend(v);faces.extend(tuple(i+offset for i in face) for face in f)
plexus=mesh("Continuous pulmonary capillary plexus",verts,faces,vascular,False)
# A single closed endothelial envelope around genuinely joined luminal branches.
bpy.context.view_layer.objects.active=plexus;plexus.select_set(True)
plexus.data.remesh_voxel_size=.0065
bpy.ops.object.voxel_remesh()
plexus.data.materials.clear();plexus.data.materials.append(vascular)
mod=plexus.modifiers.new("Smooth voxel steps","SMOOTH");mod.factor=.46;mod.iterations=2
bpy.ops.object.modifier_apply(modifier=mod.name)
mod=plexus.modifiers.new("Preserve lumen at lower mesh density","DECIMATE");mod.ratio=.20
bpy.ops.object.modifier_apply(modifier=mod.name)
bm=bmesh.new();bm.from_mesh(plexus.data)
unvisited=set(bm.verts);islands=[]
while unvisited:
    stack=[unvisited.pop()];island=[]
    while stack:
        vertex=stack.pop();island.append(vertex)
        for edge in vertex.link_edges:
            neighbor=edge.other_vert(vertex)
            if neighbor in unvisited:unvisited.remove(neighbor);stack.append(neighbor)
    islands.append(island)
largest=max(islands,key=len)
for island in islands:
    if island is not largest:
        if len(island)>100:raise ValueError("Disconnected vascular territory")
        bmesh.ops.delete(bm,geom=island,context="VERTS")
bm.to_mesh(plexus.data);bm.free();plexus.data.update()
for p in plexus.data.polygons:p.use_smooth=True
unwrap(plexus);subject(plexus,"connected endothelial volume envelope")
attr=plexus.data.color_attributes.new(name="Perfusion color convention",type="BYTE_COLOR",domain="POINT")
for i,v in enumerate(plexus.data.vertices):
    frac=max(0,min(1,(v.co.x+1.05)/2.1))
    color=tuple(a+(b-a)*(frac*frac*(3-2*frac)) for a,b in zip((.046,.21,.32),(.62,.105,.105)))
    attr.data[i].color=(*color,1)
vc=vascular.node_tree.nodes.new("ShaderNodeVertexColor");vc.layer_name=attr.name
vascular.node_tree.links.new(vc.outputs["Color"],vasbs.inputs["Base Color"])
plexus.select_set(False)

def blob(name,center,radii,material):
    v=[];f=[];n=16;nlat=9
    v.append((center[0],center[1],center[2]+radii[2]))
    for k in range(1,nlat):
        t=math.pi*k/nlat
        for j in range(n):
            a=tau*j/n
            v.append((center[0]+radii[0]*math.cos(a)*math.sin(t),center[1]+radii[1]*math.sin(a)*math.sin(t),center[2]+radii[2]*math.cos(t)))
    end=len(v);v.append((center[0],center[1],center[2]-radii[2]))
    for j in range(n):f.append((0,1+j,1+(j+1)%n))
    for k in range(nlat-2):
        for j in range(n):
            a=1+k*n+j;b=1+k*n+(j+1)%n;f.append((a,a+n,b+n,b))
    for j in range(n):f.append((end,end-n+(j+1)%n,end-n+j))
    return subject(mesh(name,v,f,material),"epithelial cell structure")

for i,(x,y) in enumerate([(66,42),(-86,43),(68,-50),(-121,-31),(21,69),(-46,-68)]):
    p=Vector(geo.skin_point(x,y,2.4))
    blob("Alveolar type II cell "+str(i+1),p,(5.6,4.3,3.25),cyto)
    blob("Type II nucleus "+str(i+1),p+Vector((-.5,-.25,2.3)),(2.6,1.85,.94),nuclear)
for i,(x,y) in enumerate([(-100,33),(-82,-35),(-61,42),(-43,-55),(-31,38),(-6,-42),(18,50),(31,-48),(65,35),(87,-34),(109,48),(132,-20)]):
    p=geo.skin_point(x,y,.48)
    blob("Type I nuclear profile "+str(i+1),p,(3.2,1.3,.65),nuclear)

# Fused thin-side barrier samples. Preserve the true submicrometre separations.
# Each sliver covers a short strip and leaves the rest of the lumen optically open.
for channel,rec in lanes.items():
    i0=rec["narrow"];indices=range(i0-4,i0+5)
    target=Vector(spec["exchange"][channel]["surfaceNormal"])
    for name,offset,material,half_width in [("Endothelium",.14,endo,.86),("Basal lamina",.23,base,.67),("Type I epithelium",.4,ep1,.49)]:
        pp=[];ff=[];nu=9
        for k in indices:
            p=Vector(rec["points"][k]);t=(Vector(rec["points"][k+1])-Vector(rec["points"][k-1])).normalized()
            n=(target-t*t.dot(target)).normalized();u=t.cross(n).normalized()
            for j in range(nu):
                a=(2*j/(nu-1)-1)*half_width
                pp.append(p+(rec["radii"][k]+offset)*(n*math.cos(a)+u*math.sin(a)))
        for i in range(len(indices)-1):
            for j in range(nu-1):
                k=i*nu+j;ff.append((k,k+1,k+nu+1,k+nu))
        o=subject(mesh("Exchange "+channel+" · "+name,pp,ff,material),"thin-side barrier section")
        o["outerOffsetFromLumenUm"]=offset

# The optional comparison channel belongs to an adjacent hypothetical vascular
# pathway; it is separated from the true septal plexus and hidden by default.
av=spec["routes"]["conditionalAV"]
v,f=swept([tuple(q*1e6 for q in p) for p in av],[27]*len(av),24)
avob=subject(mesh("conditional_AV_conduit",v,f,avmat),"optional intrapulmonary vascular bypass")
avob["conditionalOnly"]=True

# Biconcave erythrocyte, symmetry axis local +Z. Native x axis follows flow.
# Disc diameter 7.3 µm in the wider segment; narrow passages elongate the cell.
v=[(0,.405,0)];f=[];az=24;lat=20
for k in range(1,lat):
    t=math.pi*k/lat;s=math.sin(t);c=math.cos(t)
    for j in range(az):
        a=j*tau/az
        z=.5*c*(.81+7.83*s*s-4.39*s**4)
        # mesh() rotates glTF-authored input. Enter local x/y as the disc axes
        # so that the native per-cell tangent frame sees +Z as its face normal.
        v.append((3.65*s*math.cos(a),z,-3.65*s*math.sin(a)))
bottom=len(v);v.append((0,-.405,0))
for j in range(az):
    f.append((0,1+j,1+(j+1)%az))
for k in range(lat-2):
    for j in range(az):
        a=1+k*az+j;b=1+k*az+(j+1)%az
        f.append((a,a+az,b+az,b))
for j in range(az):f.append((bottom,bottom-az+(j+1)%az,bottom-az+j))
template=mesh("Temporary cell mesh",v,f,ery)
cellmesh=template.data
cellmesh.name="Biconcave human erythrocyte"
bpy.data.objects.remove(template,do_unlink=True)

def at(rec,distance):
    ds=rec["cumulative"];i=max(0,min(len(ds)-2,bisect.bisect_right(ds,distance)-1))
    u=(distance-ds[i])/(ds[i+1]-ds[i]);a,b=map(Vector,rec["points"][i:i+2])
    return a.lerp(b,u),(b-a).normalized(),rec["radii"][i]*(1-u)+rec["radii"][i+1]*u

for li,(name,rec) in enumerate(lanes.items()):
    for j in range(9):
        ob=bpy.data.objects.new(f"RBC_{name}_{j:02}",cellmesh);sc.collection.objects.link(ob)
        subject(ob,"erythrocyte");ob["channel"]=name
        off=(j+.27+li*.28)/9
        ob["phaseOffset"]=off;ob.rotation_mode="QUATERNION"
        prior=None
        for fi in range(97):
            phase=(fi/96+off)%1
            p,t,r=at(rec,phase*rec["length"])
            # Local cell long axis along tangent; local face normal is stable across transit.
            tb=B(t).normalized();ref=Vector((0,-1,0));side=ref.cross(tb).normalized();up=tb.cross(side)
            rot=Matrix((tb,side,up)).transposed().to_quaternion()
            if prior:rot.make_compatible(prior)
            prior=rot.copy()
            ob.location=B(p);ob.rotation_quaternion=rot
            squash=min(1,(r-.80)/3.65)
            show=min(1,max(0,(phase-.026)/.025),max(0,(.974-phase)/.025))
            ob.scale=(show/squash**.35,show*squash,show*.84)
            for prop in ("location","rotation_quaternion","scale"):
                ob.keyframe_insert(data_path=prop,frame=fi,group="Intravasal transit")
        # Eliminate overshoot at tightly curving branches, including entry/exit.
        action=ob.animation_data.action
        strip=action.layers[0].strips[0]
        for curve in strip.channelbag(ob.animation_data.action_slot).fcurves:
            for key in curve.keyframe_points:key.interpolation="LINEAR"
        action.name=ob.name+" · intravascular motion"

# Save studio lights/camera in the master; export only the anatomical collection.
def studio():
    target=Vector((-.10,0.12,0))
    world=bpy.data.worlds.new("Dark teal studio");world.use_nodes=True;sc.world=world
    bg=next(n for n in world.node_tree.nodes if n.type=="BACKGROUND")
    bg.inputs["Color"].default_value=(.017,.049,.064,1);bg.inputs["Strength"].default_value=.48
    for name,pos,power,size,col in [("Soft anterior key",(-2.4,-3.5,2.8),290,3,(1,.83,.74)),
                                    ("Lateral skylight",(2.7,-2,1.5),180,3,(.73,.88,1)),
                                    ("Rim light",(.2,.9,2.9),230,2,(1,.65,.57))]:
        light=bpy.data.lights.new(name,"AREA");light.energy=power;light.shape="DISK";light.size=size;light.color=col
        ob=bpy.data.objects.new(name,light);sc.collection.objects.link(ob);ob.location=pos
        ob.rotation_euler=(target-ob.location).to_track_quat("-Z","Y").to_euler()
    camera=bpy.data.cameras.new("Septal cut face");cam=bpy.data.objects.new(camera.name,camera);sc.collection.objects.link(cam)
    cam.location=(.18,-4.4,.68);cam.rotation_euler=(target-cam.location).to_track_quat("-Z","Y").to_euler()
    camera.type="ORTHO";camera.ortho_scale=4.06;sc.camera=cam
    sc.render.engine="CYCLES";sc.cycles.samples=18;sc.cycles.use_denoising=True
    sc.render.resolution_x=960;sc.render.resolution_y=660;sc.render.resolution_percentage=100
    sc.render.image_settings.file_format="PNG"
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=="VIEW_3D":area.spaces.active.region_3d.view_perspective="CAMERA"
studio()
# Unwrap each shared base mesh once. Smart islands separate the fronts, backs
# and thin cut edges; each material can safely be baked onto these charts.
processed=set()
for ob in root.children:
    if ob.type!="MESH" or ob.data in processed:continue
    processed.add(ob.data)
    bpy.ops.object.select_all(action="DESELECT");ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(63),island_margin=.009)
    bpy.ops.object.mode_set(mode="OBJECT")
    ob.data.uv_layers.active.name="PBR islands"
# Keep each broad epithelial face in a single chart. Disjoint front/back
# charts and a strip for the excised edge avoid both overlapping UVs and
# triangular pigment jumps across the curved surface.
uv=sheet.data.uv_layers.active
face_count=nr*na
for poly in sheet.data.polygons:
    if poly.index<2*face_count:
        lower=poly.index>=face_count
        for k in poly.loop_indices:
            p=sheet.data.vertices[sheet.data.loops[k].vertex_index].co
            uv.data[k].uv=(.004+.50*lower+.49*(p.x+1.85)/3.7,.052+.94*(p.z+1.25)/2.5)
    else:
        j=poly.index-2*face_count
        for k,coords in zip(poly.loop_indices,[((j+1)/na,.037),(j/na,.037),(j/na,.002),((j+1)/na,.002)]):
            uv.data[k].uv=coords
avob.hide_render=True;avob.hide_set(True)
sc.frame_set(33)
sc.render.filepath="//../qa/blender/alveolar-material.png"
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"alveolar.blend"),compress=True)
# SI root matrix and all children retained; no camera or lighting shipped.
avob.hide_render=False;avob.hide_set(False)
sc.frame_set(0)
root.scale=(.0001,)*3
bpy.ops.object.select_all(action="DESELECT")
for ob in [root,*root.children]:ob.select_set(True)
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(out/"alveolar.glb"),export_format="GLB",use_selection=True,export_extras=True,
    export_yup=True,export_animations=True,export_animation_mode="SCENE",export_anim_scene_split_object=False,
    export_nla_strips_merged_animation_name="Septal perfusion",export_optimize_animation_size=True,
    export_frame_range=True,export_frame_step=1)
# Render native camera with the same frame saved in the actual editable scene.
root.scale=(1,1,1);avob.hide_render=True;avob.hide_set(True);sc.frame_set(33)
sc.render.filepath=str(qa/"alveolar-material.png");bpy.ops.render.render(write_still=True)
print("ALVEOLAR_COMPLETE",len(root.children),len(plexus.data.polygons))
