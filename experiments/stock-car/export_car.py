"""Blender 4.5.3, run with --factory-startup --disable-autoexec. Only load the five named meshes."""
import sys
from pathlib import Path
from math import pi
import bpy
import bmesh
from mathutils import Matrix

base, out = (Path(s).resolve() for s in sys.argv[sys.argv.index('--')+1:])
out.mkdir(exist_ok=True,parents=True)
texture = base/'sr3/data/cars/XZ/textures'
blends = base/'source/cars/XZ'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def import_meshes(file, objects):
    with bpy.data.libraries.load(str(blends/file), link=False) as (_, target):
        target.objects = objects
    for obj in target.objects:
        assert obj.type == 'MESH'
        scene.collection.objects.link(obj)
        obj.data.materials.clear()
    bpy.context.view_layer.update()
    return target.objects

body, interior, windows = import_meshes('bmw_m3_gt3.blend',['XZ_body','XZ_interior','XZ_glass'])
rolling, brake = import_meshes('bmw_m3_gt3_wheel.blend',['XZ_wheel','XZ_brake'])
bpy.ops.outliner.orphans_purge(do_recursive=True)

def material(name,rgb,metal,rough,file=None,coat=0,alpha=1.0,glow=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = False
    nt = mat.node_tree
    shader = nt.nodes.get('Principled BSDF')
    for field,value in [('Base Color',(*rgb,1)),('Metallic',metal),('Roughness',rough),
                        ('Coat Weight',coat),('Coat Roughness',.14),('Alpha',alpha)]:
        shader.inputs[field].default_value=value
    if alpha < 1: mat.surface_render_method='BLENDED'
    if glow:
        shader.inputs['Emission Color'].default_value=(*glow[:3],1)
        shader.inputs['Emission Strength'].default_value=glow[3]
    if file:
        node=nt.nodes.new('ShaderNodeTexImage')
        node.image=bpy.data.images.load(str(file),check_existing=True)
        node.image.alpha_mode='NONE'
        node.location=(-450,260)
        nt.links.new(node.outputs['Color'],shader.inputs['Base Color'])
    return mat

white=(1,1,1)
paint=material('Livery',white,.27,.255,base/'paint.png',.83)
matte=material('Carbon',(.014,.018,.024),.39,.34)
metal=material('Inox',(.32,.345,.38),.91,.23)
seat=material('Cabin',white,.13,.68,texture/'XZ_interior.png')
tail=material('Tail',white,.2,.21,texture/'XZ_interior.png',.6,glow=(.58,.004,.002,.27))
grill=material('Grille',(.023,.026,.033),.72,.28)
light=material('LED',(.96,.94,.78),.18,.22,glow=(1,.81,.48,6))
glass=material('Glass',(.022,.048,.075),.38,.098,coat=.75,alpha=.66)
lens=material('Lens',(.3,.35,.39),.55,.11,coat=.5,alpha=.17)
tire=material('Rubber',white,0,.86,texture/'XZ_Tire.png')
disc=material('Rotor',white,.70,.44,texture/'XZ_Tire.png')
rim=material('Rim',(.105,.115,.135),.79,.26,coat=.24)
caliper=material('Caliper',(.92,.055,.006),.46,.28,coat=.55)

# Island IDs refer to the pinned upstream .blend files, ranked by area in faces.
def islands(obj):
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    parts=[]
    for v in bm.verts:
        if v.tag: continue
        v.tag=True
        vs=[v]
        for item in vs:
            for e in item.link_edges:
                u=e.other_vert(item)
                if not u.tag:
                    u.tag=True
                    vs.append(u)
        faces={f.index for w in vs for f in w.link_faces}
        if faces: parts.append(faces)
    bm.free()
    return sorted(parts,key=len,reverse=True)

def assign(obj,func):
    slots={}
    for i,faces in enumerate(islands(obj)):
        m=func(i)
        if m not in slots:
            slots[m]=len(slots)
            obj.data.materials.append(m)
        for f in faces: obj.data.polygons[f].material_index=slots[m]

def cabin(i):
    if i in (29,30,50,51): return tail
    if i in (39,40,41,42): return light
    if i in (21,26,33,34,35,36,37,38,13,43,19,20): return matte
    if i in (17,18) or 58<=i<94: return grill
    if i in (7,8,9,10,22,23,24,25,46,47): return metal
    return seat
assign(interior,cabin)
assign(windows,lambda i: lens if i in (4,5) else glass)
assign(body,lambda i: matte if i in (6,7,12,13) else paint)
assign(rolling,lambda i: (rim,tire,disc)[i] if i<3 else metal)
assign(brake,lambda i: caliper)

def clamp(n,a,b): return min(max(n,a),b)
uv=body.data.uv_layers.active.data
mesh=body.data
# Project the drawn graphics by panel, preserving the original UVs on other meshes.
for i,faces in enumerate(islands(body)):
    for face in faces:
        p=mesh.polygons[face]
        x,y,z=body.matrix_world@p.center
        mode='side'
        if i==4: mode='hood'
        elif i==10: mode='roof'
        elif i==14: mode='banner'
        elif i==1 and x< -2.155: mode='nose'
        elif i in (5,11) or (x>1.866 and abs(y)<.848): mode='tail'
        elif i in (6,7,12,13): mode='solid'
        for j in p.loop_indices:
            a,b,c=body.matrix_world@mesh.vertices[mesh.loops[j].vertex_index].co
            if mode=='side':
                s=1 if y<0 else -1
                u,v=2048+800*a*s,(512 if s==1 else 1536)+800*clamp(-c-.02,-.63,.628)
            if mode=='hood': u,v=1024-780*b,2060+780*(-a-.55)
            if mode=='roof': u,v=3072-780*b,2060+780*(1.58-a)
            if mode=='banner': u,v=3043-1840*b,2210+1810*(-.45-a)
            if mode=='nose': u,v=800-620*b,3440+620*(.29-c)
            if mode=='tail': u,v=2387+620*b,3440+620*(.378-c)
            if mode=='solid': u,v=3800,3750
            uv[j].uv=(u/4096,1-v/4096)

def empty(name,parent=None):
    obj=bpy.data.objects.new(name,None)
    scene.collection.objects.link(obj)
    obj.empty_display_size=.16
    obj.parent=parent
    return obj

root=empty('XZ27')
shell=empty('Chassis',root)
for obj in (body,interior,windows):
    obj.data.transform(Matrix.Translation((0,0,.765)) @ Matrix.Rotation(-pi/2,4,'Z') @ obj.matrix_world)
    obj.animation_data_clear()
    obj.parent=shell
    obj.matrix_parent_inverse=Matrix.Identity(4)
    obj.matrix_basis=Matrix.Identity(4)
    obj.data.validate()
    obj.data.update()

# One steer pivot per corner. The brakes turn but must never spin with the wheels.
for obj in (rolling,brake):
    obj.data.transform(obj.matrix_world)
    obj.parent=None
    obj.matrix_parent_inverse=Matrix.Identity(4)
    obj.matrix_basis=Matrix.Identity(4)

rad=max(abs(v.co.z) for v in rolling.data.vertices)
for axle,pos in [('F',1.54),('R',-1.15)]:
    for side,sign in [('L',-1),('R',1)]:
        corner=axle+side
        pivot=empty('Steer_'+corner,root)
        pivot.location=(sign*.795,pos,rad)
        for original,prefix in [(rolling,'Wheel_'),(brake,'Brake_')]:
            obj=original.copy()
            scene.collection.objects.link(obj)
            obj.name=prefix+corner
            obj.parent=pivot
            if sign>0: obj.rotation_euler.z=pi
for obj in (rolling,brake): bpy.data.objects.remove(obj,do_unlink=True)
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.context.view_layer.update()
scene['Source']='CC0 XZ by Neubi / CryHam, Stunt Rally. Original APEX 27 livery, rig and material conversion for oval demo.'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'XZ-27.blend'),compress=True)
def export_glb(name):
    bpy.ops.export_scene.gltf(filepath=str(out/name),export_format='GLB',export_animations=False,
                              export_yup=True,export_cameras=False,export_lights=False,export_attributes=False)

export_glb('XZ-27.glb')
if (base/'blue.png').is_file():
    tex=next(node for node in paint.node_tree.nodes if node.type=='TEX_IMAGE')
    tex.image=bpy.data.images.load(str(base/'blue.png'))
    tex.image.alpha_mode='NONE'
    root.name='XZ91'
    export_glb('XZ-91.glb')
print('Tire radius',rad,'triangles',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in scene.objects if o.type=='MESH'))
