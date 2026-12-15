"""Export licensed Stunt Rally source meshes as car rigs.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P experiments/stock-car/export-expansion.py -- SOURCE_DIR OUTPUT_DIR [CODE ...]
Source files are kept outside the project; see assets/expansion/credits.md.
"""
from math import cos, hypot, pi, sin
from pathlib import Path
import sys
import bpy
from mathutils import Matrix, Vector


# Blender source coordinates are car-local before the final glTF Y-up conversion.
# axis='x': front is negative X; axis='y': front is negative Y.
# axle is measured from the original source origin. All output front axles point -Z.
CARS = {
    'Y7': dict(id='veneno', files=['veneno', 'wheel'], body='Y7_body', inside='Y7_interior', glass='Y7_glass', wheel='Y7_wheel_front', rear_wheel='Y7_wheel_rear', brake='Y7_brake', axis='y', lift=.69, front=(.89, -1.52), rear=(.93, 1.30)),
    'FN': dict(id='focus', files=['Focus', 'Focus wheel'], body='body', inside='interior', glass='glass', wheel='FN_wheel', axis='x', lift=.75, front=(.74, -1.23), rear=(.75, 1.28)),
    'S8': dict(id='wrx', files=['wrx_08'], body='S8_body', inside='S8_interior', glass='S8_glass', wheel='subaru_wheel_tire.007', rim='subaru_wheel.F.R.001', axis='x', lift=.67, front=(.79, -1.26), rear=(.79, 1.36)),
    'LK4': dict(id='leszkikrov', files=['Leszkikrov 2'], body='LK4_body', inside='LK4_interior', glass='LK4_glass', wheel='LK4_wheel', axis='y', lift=.61, front=(.80, -1.40), rear=(.80, 1.34)),
    'FR4': dict(id='ford', files=['ford4'], body='body', inside='interior', glass='glass', wheel='wheel', axis='y', lift=.41, front=(.73, -1.29), rear=(.73, 1.24)),
}


def new_material(name, color, metal=0, rough=.5, coat=0, alpha=1, emission=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF').inputs
    shader['Base Color'].default_value = (*color, 1)
    shader['Metallic'].default_value = metal
    shader['Roughness'].default_value = rough
    shader['Coat Weight'].default_value = coat
    shader['Coat Roughness'].default_value = .16
    shader['Alpha'].default_value = alpha
    if emission:
        shader['Emission Color'].default_value = (*emission, 1)
        shader['Emission Strength'].default_value = .7
    if alpha < 1:
        mat.surface_render_method = 'BLENDED'
    return mat


def mats():
    return {m.name: m for m in [
        new_material('paint', (.21,.33,.45), .43, .23, .85),
        new_material('glass', (.045,.075,.10), .12, .12, .7, .58),
        new_material('Cabin', (.055,.061,.068), .18, .58),
        new_material('Hardware', (.035,.041,.048), .51, .39),
        new_material('Reflector', (.56,.61,.66), .81, .24),
        new_material('Rubber', (.024,.027,.030), .02, .77),
        new_material('Rim', (.18,.20,.22), .58, .42, .12),
        new_material('LED', (.86,.88,.88), .24, .22, .5, emission=(.8,.82,.75)),
        new_material('Tail', (.61,.018,.012), .19, .21, .5, emission=(.9,.03,.01)),
        new_material('Rotor', (.075,.083,.090), .44, .67),
    ]}


def import_parts(source, code, config):
    wanted = {config[k] for k in ('body','inside','glass','wheel','rear_wheel','rim','brake') if k in config}
    parts = {}
    for filename in config['files']:
        path = source / code / (filename + '.blend')
        assert path.is_file(), path
        with bpy.data.libraries.load(str(path), link=False) as (src, dst):
            dst.objects = [name for name in wanted if name in src.objects]
        for obj in dst.objects:
            assert obj.type == 'MESH', obj.name
            bpy.context.scene.collection.objects.link(obj)
            obj.animation_data_clear()
            parts[obj.name] = obj
    assert wanted.issubset(parts), (code, wanted - parts.keys())
    bpy.context.view_layer.update()
    for obj in parts.values():
        obj.data = obj.data.copy()
        obj.data.transform(obj.matrix_world)
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
    return parts


def empty(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def open_rim(name, parent, sign, outer_x, radius, surfaces):
    """An open five-pair spoke face with a dark rotor visible through the gaps."""
    vertices, faces, face_materials = [], [], []

    def polygon(points, material):
        start = len(vertices)
        vertices.extend((outer_x + sign*depth, y, z) for depth,y,z in points)
        face = list(range(start, len(vertices)))
        faces.append(face if sign > 0 else face[::-1])
        face_materials.append(material)

    def circle(cx, cy, r, depth, material, segments=24):
        polygon([(depth,cx+r*cos(2*pi*i/segments),cy+r*sin(2*pi*i/segments))
                 for i in range(segments)],material)

    circle(0, 0, radius*.49, -.024, 0)
    for i in range(32):
        a, b = 2*pi*i/32, 2*pi*(i+1)/32
        polygon([(.006,radius*r*cos(t),radius*r*sin(t)) for r,t in
                 ((.66,a),(.66,b),(.55,b),(.55,a))],1)
    for i in range(5):
        heading = 2*pi*i/5
        for shift in (-.085,.085):
            a, b = heading+shift-.045, heading+shift+.045
            polygon([(.011,radius*r*cos(t),radius*r*sin(t)) for r,t in
                     ((.13,a),(.57,a),(.57,b),(.13,b))],1)
        circle(radius*.18*cos(heading),radius*.18*sin(heading),radius*.018,.016,1,8)
    circle(0,0,radius*.12,.014,2,20)
    circle(0,0,radius*.055,.018,1,16)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    for material in ('Rotor','Rim','Hardware'):
        mesh.materials.append(surfaces[material])
    for face, index in zip(mesh.polygons,face_materials):
        face.material_index = index
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def materialize(obj, kind, surfaces):
    old = [m.name.lower() if m else '' for m in obj.data.materials]
    slots = []
    for index, name in enumerate(old):
        if kind == 'body': target = 'paint'
        elif kind == 'glass': target = 'glass'
        elif kind == 'tyre': target = 'Rubber'
        elif kind == 'rim': target = 'Rim'
        elif kind == 'brake': target = 'Rotor'
        elif any(s in name for s in ('rear_light','taillight','tail','red')): target = 'Tail'
        elif any(s in name for s in ('front_light','headlight','lamp','light','white')): target = 'LED'
        elif any(s in name for s in ('chrome','mirror','metal')): target = 'Reflector'
        elif any(s in name for s in ('tire','tyre','rubber')): target = 'Rubber'
        else: target = 'Cabin' if kind == 'inside' else 'Rim'
        slots.append(target)
    if not slots: slots = ['paint' if kind == 'body' else 'Cabin']
    # A wheel assembled as one mesh keeps its tread dark and its centre metallic.
    if kind == 'wheel':
        outer = max(hypot(v.co.y,v.co.z) for v in obj.data.vertices)
        for poly in obj.data.polygons:
            center_y = sum(obj.data.vertices[obj.data.loops[i].vertex_index].co.y for i in poly.loop_indices)/len(poly.loop_indices)
            center_z = sum(obj.data.vertices[obj.data.loops[i].vertex_index].co.z for i in poly.loop_indices)/len(poly.loop_indices)
            poly.material_index = 0 if hypot(center_y,center_z) > .70*outer else 1
        slots = ['Rubber','Rim']
    else:
        for poly in obj.data.polygons:
            poly.material_index = min(poly.material_index, len(slots)-1)
    obj.data.materials.clear()
    for name in slots: obj.data.materials.append(surfaces[name])


def export_one(source, output, code):
    config = CARS[code]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts = import_parts(source, code, config)
    surfaces = mats()
    root = empty(config['id'])
    chassis = empty('Chassis', root)
    axis = config['axis']
    rotation = (Matrix(((0,-1,0,0),(-1,0,0,0),(0,0,-1,0),(0,0,0,1)))
                if axis == 'x' else Matrix.Rotation(pi,4,'Z'))
    shell_parts = [(config['body'],'body'),(config['inside'],'inside')]
    if 'glass' in config: shell_parts.append((config['glass'],'glass'))
    body = []
    for name,kind in shell_parts:
        obj = parts.pop(name)
        materialize(obj,kind,surfaces)
        obj.data.transform(rotation)
        obj.parent = chassis
        body.append(obj)
    bounds = [v.co for obj in body for v in obj.data.vertices]
    low = Vector([min(v[i] for v in bounds) for i in range(3)])
    high = Vector([max(v[i] for v in bounds) for i in range(3)])
    offset = -(low + high)/2
    offset.z = config['lift']
    for obj in body: obj.data.transform(Matrix.Translation(offset))

    wheel_mesh = parts[config['wheel']]
    rear_mesh = parts.get(config.get('rear_wheel'), wheel_mesh)
    wheel_radius = []
    for axle in ('F','R'):
        mesh = wheel_mesh if axle == 'F' else rear_mesh
        lo = Vector([min(v.co[i] for v in mesh.data.vertices) for i in range(3)])
        hi = Vector([max(v.co[i] for v in mesh.data.vertices) for i in range(3)])
        center = (lo + hi)/2
        radius = max((hi.y-lo.y),(hi.z-lo.z))/2
        wheel_radius.append(radius)
        for side,sign in (('L',-1),('R',1)):
            corner = axle+side
            pivot = empty('Steer_'+corner,root)
            source_long = config['front'][1] if axle == 'F' else config['rear'][1]
            # Positive Blender Y is vehicle forward after the source-axis rotation.
            pivot.location = (sign * config['front' if axle == 'F' else 'rear'][0],
                              -source_long + offset.y if axis == 'x' else -source_long + offset.y,
                              radius)
            roll = empty('Wheel_'+corner,pivot)
            tyre = mesh.copy()
            tyre.data = mesh.data.copy()
            bpy.context.scene.collection.objects.link(tyre)
            tyre.name = 'Tyre_'+corner
            tyre.data.transform(Matrix.Translation(-center))
            materialize(tyre,'tyre' if code == 'S8' else 'wheel',surfaces)
            tyre.parent = roll
            outside = sign * (max(abs(lo.x-center.x),abs(hi.x-center.x))+.003)
            open_rim('Rim_'+corner, roll, sign, outside, radius, surfaces)
            if side == 'R': tyre.rotation_euler.z = pi
    for obj in parts.values(): bpy.data.objects.remove(obj,do_unlink=True)
    bpy.context.view_layer.update()
    front = -config['front'][1] + offset.y
    rear = -config['rear'][1] + offset.y
    print(config['id'],'front',front,'rear',rear,'radius',sum(wheel_radius)/2,
          'body half length',max(abs(low.y+offset.y),abs(high.y+offset.y)),
          'half width',max(abs(low.x),abs(high.x)),flush=True)
    bpy.ops.export_scene.gltf(filepath=str(output/(config['id']+'.glb')),export_format='GLB',
        export_animations=False,export_yup=True,export_cameras=False,export_lights=False,
        export_attributes=False)


base, destination, *selected = sys.argv[sys.argv.index('--')+1:]
destination = Path(destination).resolve()
destination.mkdir(parents=True,exist_ok=True)
for code in selected or CARS: export_one(Path(base).resolve(),destination,code)
