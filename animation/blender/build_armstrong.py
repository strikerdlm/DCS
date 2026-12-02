"""Two identically lit liquid specimens with registered continuous surface morphs.
Run Blender 5.2 in background from the repository root. Node evaluates the atlas model.
"""
from pathlib import Path
import json,math,subprocess,sys,time
import bpy,bmesh
from mathutils import Vector, Matrix
sys.path.insert(0,str(Path(__file__).resolve().parent))
from armstrong_geometry import HERE,CENTERS,VESSEL,MAGNIFICATION,FPS,NFRAMES,RADII,baseline,relief,section,save_metadata
A=HERE.parent;public=A/"public"/"meshes";qa=A/"qa"/"blender";tau=math.tau
trace=json.loads(subprocess.check_output(["node",str(A/"video"/"armstrong-frames.mjs")],text=True))
frames=trace["frames"]
assert len(frames)==288 and frames[144]["warm"]["relief"]==1 and frames[287]["cool"]["relief"]==0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
s=bpy.context.scene;s.name="Thermal comparison";s.unit_settings.system="METRIC";s.unit_settings.scale_length=.01
s.frame_start=0;s.frame_end=NFRAMES;s.render.fps=FPS
def B(v):return Vector((v[0],-v[2],v[1]))*.1
def group(name,parent=None,xyz=(0,0,0),mag=1):
    o=bpy.data.objects.new(name,None);s.collection.objects.link(o);o.parent=parent;o.location=B(xyz);o.scale=(mag,)*3;return o
root=group("armstrong_subject")
def mat(name,color,rough=.32,alpha=1,metal=0,emission=False):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,alpha)
    tree=m.node_tree;p=next(n for n in tree.nodes if n.type=="BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value=(*color,1);p.inputs["Metallic"].default_value=metal
    p.inputs["Roughness"].default_value=rough;p.inputs["Alpha"].default_value=alpha
    if emission:
        e=tree.nodes.new("ShaderNodeEmission");e.inputs["Color"].default_value=(*color,1)
        tree.links.new(e.outputs[0],next(n for n in tree.nodes if n.type=="OUTPUT_MATERIAL").inputs["Surface"])
    if alpha<1:m.surface_render_method="BLENDED";m.use_transparency_overlap=False;m.use_backface_culling=True
    return m,p
whole,bs=mat("Whole blood · shared optical properties",(.11,.002,.006),.14)
for key,sock in [("albedo","Base Color"),("roughness","Roughness")]:
    im=bpy.data.images.load(str(HERE/("armstrong-"+key+".png")))
    if key=="roughness":im.colorspace_settings.name="Non-Color"
    im.pack();n=whole.node_tree.nodes.new("ShaderNodeTexImage");n.image=im
    whole.node_tree.links.new(n.outputs["Color"],bs.inputs[sock])
bs.inputs["Coat Weight"].default_value=.19;bs.inputs["Coat Roughness"].default_value=.10
glass,_=mat("Polished borosilicate chamber",(.39,.61,.63),.15,.18)
lip,_=mat("Borosilicate rim",(.50,.73,.73),.15,.56)
metal,_=mat("Machined graphite mount",(.044,.065,.07),.30,1,.62)
steel,_=mat("Brushed steel rim",(.37,.48,.49),.25,1,.72)
wall,_=mat("Intact endothelium",(.58,.22,.23),.24,.14)
plasma,_=mat("Confined liquid optical section",(.57,.11,.09),.3,.08)
rbc,_=mat("Hemoglobin",(.55,.023,.03),.33)
white,_=mat("Studio text",(.77,.85,.83),emission=True)
muted,_=mat("Studio scale ticks",(.38,.51,.51),emission=True)
curveMat,_=mat("Surface profile",(.23,.83,.72),emission=True)
def make(name,vs,fs,material,parent=None,closed=True):
    d=bpy.data.meshes.new(name);d.from_pydata([B(p) for p in vs],[],fs);d.update()
    if closed:
        bm=bmesh.new();bm.from_mesh(d);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(d);bm.free();d.update()
    d.materials.append(material)
    for p in d.polygons:p.use_smooth=True
    ob=bpy.data.objects.new(name,d);s.collection.objects.link(ob);ob.parent=parent;return ob
def lathe(name,prof,material,parent,seg=144,axis="y"):
    vs=[];fs=[];rings=[]
    for r,v in prof:
        if r==0:
            rings.append([len(vs)]);vs.append((0,v,0) if axis=="y" else (v,0,0));continue
        rings.append(list(range(len(vs),len(vs)+seg)))
        for k in range(seg):
            angle=tau*k/seg;c=r*math.cos(angle);q=r*math.sin(angle);vs.append((c,v,q) if axis=="y" else (v,c,q))
    pairs=list(zip(rings,rings[1:]))
    if len(rings[0])>1 and len(rings[-1])>1:pairs.append((rings[-1],rings[0]))
    for u,v in pairs:
        for k in range(seg):
            h=(k+1)%seg
            if len(u)==1:fs.append((u[0],v[k],v[h]))
            elif len(v)==1:fs.append((u[k],v[0],u[h]))
            else:fs.append((u[k],v[k],v[h],u[h]))
    ob=make(name,vs,fs,material,parent)
    uv=ob.data.uv_layers.new(name="Turned surface UV")
    for face in ob.data.polygons:
        band,column=divmod(face.index,seg)
        left,right=pairs[band];leftset=set(left);rightset=set(right)
        for loop in face.loop_indices:
            vi=ob.data.loops[loop].vertex_index
            row=left if vi in leftset else right
            if len(row)==1:position=column+.5
            else:position=column if vi==row[column] else column+1
            uv.data[loop].uv=(.004+.992*position/seg,.004+.992*(band+(vi in rightset))/len(pairs))
    return ob
def keyframe(obj,case,deform):
    obj.shape_key_add(name="Resting meniscus")
    key=obj.shape_key_add(name="Pressure relief")
    for i,delta in enumerate(deform):key.data[i].co+=B(delta)
    for row in frames:
        key.value=row[case]["relief"];key.keyframe_insert(data_path="value",frame=row["frame"])
    a=obj.data.shape_keys.animation_data.action;a.name=case+" · physical pressure clock"
    for fc in a.layers[0].strips[0].channelbag(obj.data.shape_keys.animation_data.action_slot).fcurves:
        for k in fc.keyframe_points:k.interpolation="LINEAR"
    return key
def ring(name,r,h,a,m,parent):
    return lathe(name,[(r+a*math.cos(tau*j/12),h+a*math.sin(tau*j/12)) for j in range(12)],m,parent)
def surface(case,parent):
    # Continuous closed blood volume. The top is radially dense through the
    # actual relief and contact line; walls and lower face remain invariant.
    seg=152;v=[(0,baseline(0,0),0)];fs=[]
    for r in RADII:
        for j in range(seg):
            a=tau*j/seg;x=r*math.cos(a);z=r*math.sin(a);v.append((x,baseline(x,z),z))
    for j in range(seg):fs.append((0,1+(j+1)%seg,1+j))
    for k in range(len(RADII)-1):
        for j in range(seg):
            a=1+k*seg+j;b=1+k*seg+(j+1)%seg
            fs.append((a,b,b+seg,a+seg))
    upper=len(v);last=1+(len(RADII)-1)*seg
    for j in range(seg):
        a=tau*j/seg;v.append((10.92*math.cos(a),-1,10.92*math.sin(a)))
    c=len(v);v.append((0,-1,0))
    for j in range(seg):
        h=(j+1)%seg;fs.append((last+j,last+h,upper+h,upper+j));fs.append((upper+j,upper+h,c))
    ob=make(case+"_free_surface",v,fs,whole,parent)
    # Keep top, lower face, and vertical strip disjoint in UV space.
    layer=ob.data.uv_layers.new(name="Continuous liquid UV")
    for poly in ob.data.polygons:
        top=all(i<upper for i in poly.vertices)
        floor=c in poly.vertices
        if not top and not floor:
            ordinal=(poly.index-(len(RADII)*seg))//2
            for idx in poly.loop_indices:
                vi=ob.data.loops[idx].vertex_index;vert=ob.data.vertices[vi].co
                off=(vi-last)%seg if vi<upper else vi-upper
                if ordinal==seg-1 and off==0:off=seg
                layer.data[idx].uv=(.505+.49*off/seg,.975 if vi<upper else .915)
        else:
            for idx in poly.loop_indices:
                p=ob.data.vertices[ob.data.loops[idx].vertex_index].co
                layer.data[idx].uv=(.248+.221*p.x,.5+.445*p.y) if top else (.750+.218*p.x,.454+.402*p.y)
    delta=[(0,relief(x,z),0) if i<upper else (0,0,0) for i,(x,y,z) in enumerate(v)]
    keyframe(ob,case,delta);return ob
chambers={}
for case,x in CENTERS.items():
    parent=group(case+"_dish",root,(x,0,0))
    chambers[case]=surface(case,parent)
    lathe(case+"_mount",[(0,-1.58),(11.63,-1.58),(11.75,-1.48),(11.75,-1.34),(11.55,-1.24),(0,-1.24)],metal,parent)
    ring(case+"_metal_edge",11.72,-1.44,.035,steel,parent)
    lathe(case+"_wall",[(10.95,-1.17),(11.16,-1.30),(11.40,-1.26),(11.47,-1.18),(11.47,1.28),(11.42,1.33),(11.04,1.33),(10.95,1.25)],glass,parent)
    ring(case+"_rim",11.21,1.31,.055,lip,parent)
    lathe(case+"_glass_floor",[(0,-1.23),(11.30,-1.23),(11.34,-1.18),(11.30,-1.02),(0,-1.02)],glass,parent)
# An intact comparator occupies the center gap. Only the two dishes participate
# in the paired intervention. Its erythrocytes are held at a fixed pose.
comp=group("vessel_cell_inset",root,VESSEL,MAGNIFICATION)
comp.rotation_euler=(0,math.radians(-3),math.radians(9))
lathe("Circumferentially intact perfused wall",[(.0076,-.0515),(.0086,-.0515),(.0088,-.049),(.0088,.049),(.0086,.0515),(.0076,.0515)],wall,comp,64,"x")
lathe("Confined optical blood column",[(0,-.0514),(.0074,-.0514),(.0074,.0514),(0,.0514)],plasma,comp,64,"x")
disc=[]
for j in range(33):
    a=math.pi*j/32;si=math.sin(a);co=math.cos(a)
    disc.append((0 if j in (0,32) else .00365*si,.0005*co*(.81+7.83*si**2-4.39*si**4)))
cell=lathe("vessel_RBC_00",disc,rbc,comp,28)
for j in range(8):
    o=cell if j==0 else bpy.data.objects.new("vessel_RBC_"+str(j).zfill(2),cell.data)
    if j:s.collection.objects.link(o);o.parent=comp
    o.location=B(((j-3.5)*.012,.0009*math.sin(j),.0011*math.cos(j)))
    o.rotation_euler=(1.02+.31*math.cos(j),.47*math.sin(j),.26*math.cos(j))
# Native scene-specific registered meridian profiles, drawn in the camera plane.
# They are not exported as membranes; the web viewer derives its section from
# the public section samples / real paired morph vertices.
axisUp=Vector((0,1,-.48)).normalized();axisFront=Vector((0,.48,1)).normalized()
def screen(x,y,d=15):return Vector((x,0,0))+axisUp*y+axisFront*d
quat=Matrix((B((1,0,0)).normalized(),B(axisUp).normalized(),B(axisFront).normalized())).transposed().to_quaternion()
def label(name,text,x,y,size,color,align="CENTER"):
    d=bpy.data.curves.new(name,"FONT");d.body=text;d.align_x=align;d.align_y="CENTER";d.size=.1*size;d.materials.append(color)
    o=bpy.data.objects.new(name,d);s.collection.objects.link(o);o.location=B(screen(x,y));o.rotation_mode="QUATERNION";o.rotation_quaternion=quat
def stroke(name,segments,material,width=.035):
    d=bpy.data.curves.new(name,"CURVE");d.dimensions="3D";d.bevel_depth=.1*width;d.bevel_resolution=1;d.materials.append(material)
    for line in segments:
        spl=d.splines.new("POLY");spl.points.add(len(line)-1)
        for pt,v in zip(spl.points,line):pt.co=(*B(v),1)
    o=bpy.data.objects.new(name,d);s.collection.objects.link(o);return o
sectionData=section()
for case,x in CENTERS.items():
    label(case+" title","37 °C reference" if case=="warm" else "Prescribed cooling",x,9.4,1.04,white)
    y=-10.9
    ticks=[(screen(x-7.5,y),screen(x+7.5,y)),(screen(x-7.5,y),screen(x-7.5,y+2.5))]
    for yp in [0,.25,.5]:ticks.append((screen(x-7.5-.19,y+5*yp),screen(x-7.5+.06,y+5*yp)))
    for xp in [-7.5,0,7.5]:ticks.append((screen(x+xp,y),screen(x+xp,y-.18)))
    stroke(case+" axes",ticks,muted,.023)
    label(case+" axis ordinate","0.5",x-7.92,y+2.5,.54,muted,"RIGHT")
    label(case+" axis zero","0",x-7.92,y,.54,muted,"RIGHT")
    for xp in [-7.5,0,7.5]:
        label(case+" axis "+str(xp),str(xp) if xp else "0",x+xp,y-.67,.57,muted)
    label(case+" meridian caption","Meridian height (mm)",x,y+3.52,.71,white)
    baselinePoints=sectionData["baseline"];peakPoints=sectionData["peak"];v=[];delta=[];faces=[]
    for i,((xp,y0),(_,y1)) in enumerate(zip(baselinePoints,peakPoints)):
        for edge in (-.041,.041):
            v.append(screen(x+xp,y+5*y0+edge,15.03));delta.append(axisUp*(5*(y1-y0)))
        if i:faces.append((2*i-2,2*i,2*i+1,2*i-1))
    line=make("Native "+case+" meridian profile",v,faces,curveMat,None,False)
    keyframe(line,case,delta)
label("Vessel comparator legend","Intact vessel · 76×",0,-7.3,.63,muted)
label("Profile units","Lateral position (mm)     ·     Profile height shown at 5× vertical scale",0,-13.10,.67,muted)
# Front-facing camera and symmetric strip illumination. Gloss changes with true
# surface normals, so no separate foils or circular cap material are needed.
scTarget=Vector((0,-2.4,0));world=bpy.data.worlds.new("Thermal comparison darkfield");world.use_nodes=True;s.world=world
bg=next(n for n in world.node_tree.nodes if n.type=="BACKGROUND");bg.inputs["Color"].default_value=(.017,.038,.05,1);bg.inputs["Strength"].default_value=.52
def light(name,pos,aim,watts,width,height,color):
    d=bpy.data.lights.new(name,"AREA");d.shape="RECTANGLE";d.size=.1*width;d.size_y=.1*height;d.energy=watts;d.color=color
    o=bpy.data.objects.new(name,d);s.collection.objects.link(o);o.location=B(pos);o.rotation_euler=(B(aim)-o.location).to_track_quat("-Z","Y").to_euler()
light("Large soft key",(0,45,30),(0,0,0),330,95,40,(1,.87,.82))
light("Strip · interface",(0,20,-42),(0,0,0),7,110,1.6,(.86,.96,1))
light("Strip · far edge",(0,25,-59),(0,0,0),1,110,1.1,(1,.89,.80))
light("Frontal fill",(0,8,42),(0,0,0),105,96,18,(.75,.89,1))
camd=bpy.data.cameras.new("Matched specimens · orthographic");cam=bpy.data.objects.new("Matched specimens · orthographic",camd);s.collection.objects.link(cam)
cam.location=B(scTarget+axisFront*90);cam.rotation_euler=(B(scTarget)-cam.location).to_track_quat("-Z","Y").to_euler()
camd.type="ORTHO";camd.ortho_scale=5.34;s.camera=cam
# A true side orthographic camera is retained for independent inspection.
sideD=bpy.data.cameras.new("Grazing orthographic inspection");sideCam=bpy.data.objects.new(sideD.name,sideD);s.collection.objects.link(sideCam)
sideCam.location=B((0,2,80));sideCam.rotation_euler=(B((0,0,0))-sideCam.location).to_track_quat("-Z","Y").to_euler();sideD.type="ORTHO";sideD.ortho_scale=5.34
s.render.engine="CYCLES";s.cycles.samples=12;s.cycles.use_denoising=True
s.render.use_persistent_data=True
for ob in s.objects:
    if ob.type in ("FONT","CURVE") or ob.name.startswith("Native "):
        ob.visible_shadow=False;ob.visible_glossy=False;ob.visible_diffuse=False
s.render.resolution_x=1280;s.render.resolution_y=720;s.render.resolution_percentage=100;s.render.image_settings.file_format="PNG"
for scr in bpy.data.screens:
    for area in scr.areas:
        if area.type=="VIEW_3D":area.spaces.active.region_3d.view_perspective="CAMERA"
for frame,name in [(0,"61,000 ft · warm baseline"),(144,"63,000 ft · plateau arrival"),(287,"Plateau endpoint · 36.75 °C")]:s.timeline_markers.new(name,frame=frame)
s.frame_set(0);s.render.filepath="//../.artifacts/armstrong-film/native-####"
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"armstrong-blood.blend"),compress=True)
root.scale=(.01,)*3;bpy.ops.object.select_all(action="DESELECT")
for o in [root,*root.children_recursive]:o.select_set(True)
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(public/"armstrong-blood.glb"),export_format="GLB",use_selection=True,export_extras=True,
    export_yup=True,export_morph=True,export_morph_normal=True,export_animations=True,export_animation_mode="SCENE",
    export_anim_scene_split_object=False,export_nla_strips_merged_animation_name="Thermal comparison",export_frame_range=True,export_frame_step=1)
save_metadata();root.scale=(1,1,1)
for frame,n in [(0,"baseline"),(144,"arrival"),(287,"surface")]:
    t=time.monotonic();s.frame_set(frame);s.render.filepath=str(qa/("armstrong-"+n+".png"));bpy.ops.render.render(write_still=True)
    print("THERMAL_NATIVE_SECONDS",n,round(time.monotonic()-t,3),flush=True)
