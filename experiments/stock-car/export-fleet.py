"""Blender 4.5 LTS. See pack-fleet.mjs for the CLI and assets/fleet/credits.md for sources."""
import sys
from math import atan2, cos, pi, hypot, sin
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector


# Positions are in the local coordinate systems of the pinned source meshes.
# The offsets align the tyres with the actual arches before centering the full car.
# id, source files, body lift, (track/2, axle distance) at the front and rear.
CARS = {
    'SX': ('brz', ['sx', 'wheel'], .617, (.797, 1.275), (.813, 1.285)),
    'HI': ('i20', ['hi', 'hi-wheel'], .562, (.865, 1.29), (.865, 1.29)),
    'SZ': ('escudo', ['suzuki-escudo'], .635, (.740, 1.145), (.730, 1.16)),
    'HR': ('h1', ['hummer'], .935, (.787, 1.47), (.782, 1.38)),
    'LF': ('lf', ['LF'], .787, (.920, 1.33), (.940, 1.53)),
}


def import_car(source, code, names):
    # Import individual meshes only. No source scenes, cameras, scripts or helper objects.
    parts = {}
    for name in names:
        path = source / 'source/cars' / code / (name + '.blend')
        with bpy.data.libraries.load(str(path), link=False) as (src, dst):
            dst.objects = [code + '_' + part for part in (
                'body', 'interior', 'glass', 'wheel', 'wheel_front', 'wheel_rear', 'disk', 'brake'
            ) if code + '_' + part in src.objects]
        for obj in dst.objects:
            assert obj.type == 'MESH'
            bpy.context.scene.collection.objects.link(obj)
            obj.animation_data_clear()
            parts[obj.name.split('_', 1)[1]] = obj
    bpy.context.view_layer.update()
    for obj in parts.values():
        obj.data.transform(obj.matrix_world)
        obj.parent = None
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.matrix_basis = Matrix.Identity(4)
    return parts


def empty(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def detail_map(name, values):
    """Original repeating grayscale details, stored in the GLB without external files."""
    h, w = values.shape
    image = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[:, :, :3] = values[:, :, None] / 255
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    return image


def tread(offroad):
    v, u = np.mgrid[0:128, 0:512]
    distance = abs((u + .5) / 512 - .5)
    radial = (v / 128 * (3 if offroad else 5) - distance * 4) % 1
    across = (distance * (13 if offroad else 10) + .5) % 1
    groove = (radial < (.23 if offroad else .13)) | (across < .10)
    blocks = np.where(groove, 15, np.where(radial > .93, 52, 32))
    bead = (abs(distance - .303) < .002) | (abs(distance - .326) < .002)
    ribs = (distance > .308) & (distance < .321) & ((v % 8) < 2)
    side = np.where(bead | ribs, 41, 25)
    return detail_map('Tread', np.where(distance < .28, blocks, side))


def materials(source, code):
    folder = source / 'sr3/data/cars' / code / 'textures'
    mats = {}

    def surface(name, rgb, metal, roughness, image=None, coat=0, alpha=1, glow=None):
        mat = bpy.data.materials.new(name)
        mats[name] = mat
        mat.use_nodes = True
        tree = mat.node_tree
        bsdf = tree.nodes.get('Principled BSDF').inputs
        bsdf['Base Color'].default_value = (*rgb, 1)
        bsdf['Metallic'].default_value = metal
        bsdf['Roughness'].default_value = roughness
        bsdf['Coat Weight'].default_value = coat
        bsdf['Coat Roughness'].default_value = .13
        bsdf['Alpha'].default_value = alpha
        if alpha < 1:
            mat.surface_render_method = 'BLENDED'
        if glow:
            bsdf['Emission Color'].default_value = (*glow, 1)
            bsdf['Emission Strength'].default_value = 1
        if image:
            node = tree.nodes.new('ShaderNodeTexImage')
            node.image = image
            node.image.alpha_mode = 'NONE'
            tree.links.new(node.outputs['Color'], bsdf['Base Color'])
        if name == 'Rubber':
            bsdf['IOR'].default_value = 1.23

    white = (1, 1, 1)
    # Keep the monochrome body occlusion masks. Do not use legacy photographic
    # underbody, lamp, tyre or cabin atlases. All of those surfaces are rebuilt here.
    mask = None
    if code in ('SX', 'HI', 'LF'):
        mask = bpy.data.images.load(str(folder / (code + '_body_red.png')))
    surface('paint', (.095, .235, .56), .43, .23, mask, .9)
    surface('glass', (.024, .055, .082), .22, .09, coat=.9, alpha=.63)
    surface('Lens', (.17, .25, .32), .21, .11, coat=.53, alpha=.14)
    surface('Cabin', (.019, .024, .031), .12, .64)
    surface('Hardware', (.025, .031, .041), .61, .34)
    surface('Reflector', (.23, .29, .36), .79, .23)
    surface('Marker', (.82, .138, .003), .17, .21, coat=.6, glow=(.31, .073, .003))
    surface('Tail', (.31, .002, .005), .37, .19, coat=.68, glow=(.9, .003, .004))
    surface('LED', (.72, .78, .83), .39, .19, coat=.55, glow=(1, .94, .88))
    surface('Rubber', white, 0, .76, tread(code == 'HR'))
    v, u = np.mgrid[0:96, 0:64]
    weave = abs((u / 32 + (v >= 48) * .5) % 1 - .5) + abs((v / 48) % 1 - .5) * .47
    surface('Grille', white, .37, .49, detail_map('Grille', np.where(weave > .535, 49, 9)))
    surface('Rotor', (.245, .247, .269), .82, .45)
    surface('Rim', {
        'SX': (.43, .48, .53), 'HR': (.085, .093, .094), 'SZ': (.54, .34, .10),
        'HI': (.60, .63, .66), 'LF': (.155, .168, .192),
    }[code], .84, .235, coat=.29)
    surface('Caliper', (.87, .033, .004), .49, .29, coat=.43)
    return mats


def islands(mesh):
    # Connected parts in the original mesh, sorted by face count and then vertex order.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    parts = []
    for v in bm.verts:
        if v.tag:
            continue
        v.tag = True
        verts = [v]
        for a in verts:
            for edge in a.link_edges:
                b = edge.other_vert(a)
                if not b.tag:
                    b.tag = True
                    verts.append(b)
        faces = {f.index for vertex in verts for f in vertex.link_faces}
        if faces:
            parts.append(faces)
    bm.free()
    return sorted(parts, key=len, reverse=True)


def finish(code, part, mesh, mats):
    # Lamp housings, glass covers, projectors, rotors and rims are separate islands.
    def material(i, face):
        if part == 'body':
            if code == 'HI' and i in (12, 13, 17):
                return 'Grille'
            if code == 'HR' and (abs(face.center.x) > 1.015 or face.center.z < -.255):
                return 'Hardware'
            if code == 'SZ' and i in (35, 41, 42, 49):
                return 'Hardware'
            return 'paint'
        if part == 'glass':
            if (code == 'SX' and i in (0, 1, 2, 3, 5, 7, 8, 9, 10)) or (code == 'HI' and i < 4):
                return 'Lens'
            return 'glass'
        if part == 'interior':
            if code == 'LF' and i in (6, 7) and face.center.y > 2.20 and face.center.z > -.01:
                return 'Tail'
            if code == 'LF' and i == 3:
                return 'Grille'
            if code == 'HI' and i in (72, 73):
                return 'Grille'
            if code == 'HR' and i in (20, 21, 24, 25, 26, 27):
                return 'Marker'
            if i in {'SX': (5, 6), 'HI': (2, 3, 75, 76), 'HR': (16, 17, 22, 23)}.get(code, ()):
                return 'Tail'
            if i in {'SX': (2, 3, 12, 13, 66, 67), 'HI': (23, 30, 40, 41),
                     'HR': (2, 3, 4, 5, 6, 7, 77, 78), 'LF': (31, 32)}.get(code, ()):
                return 'Reflector'
            if i in {'SX': (45, 46, 87, 88), 'HI': (47, 48, 133, 134), 'HR': (18, 19),
                     'LF': (14, 15, 16, 17, 18, 19), 'SZ': (62, 63, 345, 346)}[code]:
                return 'LED'
            if code == 'SX' and face.material_index == 0:
                return 'Hardware'
            if code == 'SZ' and i in (1, 2, 4, 5, 14, 15):
                return 'Hardware'
            return 'Cabin'
        if part == 'brake':
            return 'Caliper'
        if part == 'disk' or (code == 'SX' and i == 3):
            return 'Rotor'
        if code == 'LF':
            return 'Rubber' if hypot(face.center.y, face.center.z) > .258 else 'Rim'
        if i in {'SX': (4, 5, 6), 'HI': (1, 2, 3), 'SZ': (0,), 'HR': (0, 1)}[code]:
            return 'Rubber'
        return 'Rim'

    slots = {}
    indices = [0] * len(mesh.polygons)
    for i, faces in enumerate(islands(mesh)):
        for f in faces:
            name = material(i, mesh.polygons[f])
            indices[f] = slots.setdefault(name, len(slots))
    mesh.materials.clear()
    for name in slots:
        mesh.materials.append(mats[name])
    mesh.polygons.foreach_set('material_index', indices)
    if 'Rubber' in slots or 'Grille' in slots:
        uv = mesh.uv_layers.active.data
        if 'Rubber' in slots:
            xmin = min(p.co.x for p in mesh.vertices)
            xmax = max(p.co.x for p in mesh.vertices)
            radius = max(hypot(p.co.y, p.co.z) for p in mesh.vertices)
        for face in mesh.polygons:
            if face.material_index == slots.get('Rubber'):
                phase = atan2(face.center.y, face.center.z) / (2 * pi)
                for j in face.loop_indices:
                    x, y, z = mesh.vertices[mesh.loops[j].vertex_index].co
                    side = 2 * (x - xmin) / (xmax - xmin) - 1
                    u = .5 + side * (.29 + (1 - hypot(y, z) / radius) * .43)
                    v = atan2(y, z) / (2 * pi)
                    uv[j].uv = (u, (v + round(phase - v)) * 16)
            if face.material_index == slots.get('Grille'):
                for j in face.loop_indices:
                    x, y, z = mesh.vertices[mesh.loops[j].vertex_index].co
                    uv[j].uv = ((x if code == 'LF' else y) * 15, z * 10)
    mesh.update()


def escudo_lights(shell, mats):
    # Slim racing lamps and a recessed intake on the loose panels of the hill-climb body.
    verts, faces, slots = [], [], []

    def insert(x, y, z, width, height, slope, tilt, slot):
        first = len(verts)
        for depth in (-.022, 0):
            for i in range(24):
                angle = 2 * pi * i / 24
                a, b = cos(angle), sin(angle)
                dx = .5 * width * (1 if a > 0 else -1) * abs(a) ** .32
                dy = .5 * height * (1 if b > 0 else -1) * abs(b) ** .32
                offset = (depth if z > 0 else -depth) + slope * dx + tilt * dy
                verts.append((x + dx, -z - offset, y + dy))
        for i in range(24):
            a, b = first + i, first + (i + 1) % 24
            faces.append((a, b, b + 24, a + 24))
        faces.append(tuple(range(first + 24, first + 48)))
        slots.extend([slot] * 25)

    for side in (-1, 1):
        insert(side * .584, .519, -1.734, .28, .093, side * .36, .64, 'Hardware')
        insert(side * .584, .523, -1.74, .233, .043, side * .36, .64, 'LED')
        insert(side * .572, .743, 1.754, .41, .067, 0, 0, 'Hardware')
        insert(side * .572, .743, 1.758, .37, .033, 0, 0, 'Tail')
    insert(0, .372, -1.606, .75, .205, 0, 0, 'Grille')
    mesh = bpy.data.meshes.new('Escudo fittings')
    mesh.from_pydata(verts, [], faces)
    names = list(dict.fromkeys(slots))
    for name in names:
        mesh.materials.append(mats[name])
    uv = mesh.uv_layers.new().data
    for face, slot in zip(mesh.polygons, slots):
        face.material_index = names.index(slot)
        for j in face.loop_indices:
            x, _, z = mesh.vertices[mesh.loops[j].vertex_index].co
            uv[j].uv = (x * 15, z * 10)
    mesh.update()
    obj = bpy.data.objects.new('Escudo lamps', mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = shell


def export(source, output, code):
    name, files, lift, front, rear = CARS[code]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts = import_car(source, code, files)
    mats = materials(source, code)
    for part, obj in parts.items():
        finish(code, part, obj.data, mats)
    root = empty(name)
    shell = empty('Chassis', root)
    rotation = Matrix.Rotation(pi, 4, 'Z')
    if code in ('SX', 'HI'):
        rotation = Matrix(((0, -1, 0, 0), (-1, 0, 0, 0), (0, 0, -1, 0), (0, 0, 0, 1)))
    body = [parts.pop(k) for k in ('body', 'interior', 'glass')]
    for obj in body:
        obj.parent = shell
        obj.data.transform(rotation)
    bounds = [v.co for obj in body for v in obj.data.vertices]
    low, high = [Vector(f(v[i] for v in bounds) for i in range(3)) for f in (min, max)]
    offset = -(low + high) / 2
    offset.z = lift
    for obj in body:
        obj.data.transform(Matrix.Translation(offset))
        obj.data.update()
    if code == 'SZ':
        escudo_lights(shell, mats)

    for axle, (track, z) in [('F', front), ('R', rear)]:
        wheel = parts.get('wheel_front' if axle == 'F' else 'wheel_rear', parts.get('wheel'))
        radius = max(hypot(v.co.y, v.co.z) for v in wheel.data.vertices)
        for side, sign in [('L', -1), ('R', 1)]:
            corner = axle + side
            pivot = empty('Steer_' + corner, root)
            pivot.location = (sign * track, (z if axle == 'F' else -z) + offset.y, radius)
            roll = empty('Wheel_' + corner, pivot)
            for part, original in [('Tyre', wheel), ('Rotor', parts.get('disk')), ('Brake', parts.get('brake'))]:
                if not original:
                    continue
                copy = original.copy()
                bpy.context.scene.collection.objects.link(copy)
                copy.name = part + '_' + corner
                copy.parent = pivot if part == 'Brake' else roll
                if sign > 0:
                    copy.rotation_euler.z = pi
    for obj in parts.values():
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.context.view_layer.update()
    print(name, 'axles', front[1] + offset.y, rear[1] - offset.y,
          'extents', (high-low).xy/2, 'height', high.z+lift, 'clearance', low.z+lift, 'radius', radius)
    bpy.ops.export_scene.gltf(
        filepath=str(output / (name + '.glb')), export_format='GLB', export_animations=False,
        export_yup=True, export_cameras=False, export_lights=False, export_attributes=False,
    )


base, output, *chosen = sys.argv[sys.argv.index('--') + 1:]
output = Path(output).resolve()
output.mkdir(exist_ok=True, parents=True)
for code in chosen or CARS:
    export(Path(base).resolve(), output, code)
