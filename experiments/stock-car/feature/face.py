"""Extract Press-head into millimetres in the eye-centred Blender frame.

Run at the APEX root with blender -b --factory-startup -P experiments/stock-car/feature/face.py.
Cast.blend is the project's level-1 Blender Human Base Meshes v1.4.1 (CC0)
cache. See ../block-people.py for the original asset and rebuild command.
"""
from array import array
from base64 import b64encode
from math import cos, sin, sqrt, tau
from pathlib import Path
import json
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

folder = Path(__file__).resolve().parent
stock = folder.parents[2] / 'output/stock-car/Block/People/Cast.blend'
with bpy.data.libraries.load(str(stock)) as (_, cache):
    cache.meshes = ['Press-head']
mesh = cache.meshes[0]
mesh.calc_loop_triangles()
coords = [v.co * 900 + Vector((0,104,-279)) for v in mesh.vertices]
faces = [tuple(t.vertices) for t in mesh.loop_triangles]
tree = BVHTree.FromPolygons(coords, faces, all_triangles=True)

# Cosine-weighted hemispherical visibility for nostrils, eyelids, concha
# and folds. Long shadows still come from the lights in the film scene.
samples = 48
rays = []
for i in range(samples):
    q = (i+.5) / samples
    a = i * 2.39996323
    rays.append((sqrt(q)*cos(a),sqrt(q)*sin(a),sqrt(1-q)))
occlusion = []
for p, vertex in zip(coords, mesh.vertices):
    n = vertex.normal
    tangent = n.orthogonal().normalized()
    bitangent = n.cross(tangent)
    start = p + n * .065
    blocked = 0
    for x,y,z in rays:
        hit = tree.ray_cast(start,tangent*x + bitangent*y + n*z,27)[3]
        if hit is not None:
            blocked += (1 - hit / 27)**2
    occlusion.append(round(255 * max(0, 1 - blocked/samples)))

def pack(fmt, values):
    buf = array(fmt, values)
    if sys.byteorder != 'little':
        buf.byteswap()
    return b64encode(buf.tobytes()).decode('ascii')

# Brow roots sit on the actual ridge, not a chord across its two ends.
brows = []
for x in range(10,59):
    y = 12 + 5*sin((x-12)*.074)
    p = tree.ray_cast(Vector((x,-50,y)), Vector((0,1,0)),100)[0]
    brows.append(round(p.y,3))
# Polar samples let the groom follow the skull, including a narrow patch
# ahead of each ear. Spherical interpolation is done by the runtime.
scalp = []
origin = Vector((0,74,4))
for j in range(41):
    for i in range(96):
        a = i*tau/96
        b = j*.06
        direction = Vector((sin(a)*sin(b),-cos(a)*sin(b),cos(b)))
        pos = tree.ray_cast(origin + direction*230, -direction, 230)[0]
        scalp.append(round((pos-origin).length*100))
data = dict(points=pack('h',(round(k*100) for p in coords for k in p)),
            triangles=pack('H',(i for face in faces for i in face)),
            visibility=pack('B',occlusion),brows=brows,scalp=pack('H',scalp))
(folder/'face.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
print('Press-head',len(coords),'vertices',len(faces),'triangles')
