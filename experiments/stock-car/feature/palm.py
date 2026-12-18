"""Extract the CC0 Blender Human Base Meshes 1.4.1 hand from the APEX cast cache."""
import bpy
import json
from pathlib import Path

here=Path(__file__).resolve().parent
cache=here.parents[2]/'output/stock-car/Block/People/Cast.blend'
with bpy.data.libraries.load(str(cache),link=False) as (_,target):
    target.meshes=['Press-hand']
me=target.meshes[0]
me.calc_loop_triangles()
verts=[[round(v,6) for v in pt.co] for pt in me.vertices]
tri=[vi for face in me.loop_triangles for vi in face.vertices]
print('HAND',len(verts),len(tri)//3,[(min(c),max(c)) for c in zip(*verts)])
for v in sorted(verts,key=lambda v:v[2])[:1]: print('LONGEST',v)
for y in [-.15,-.13,-.11,-.07,-.03,.01]:
    row=sorted([v[:2] for v in verts if abs(y-v[2])<.003])
    if row: print(y,row[0],row[len(row)//2],row[-1])
(here/'palm.json').write_text(json.dumps({'v':verts,'f':tri},separators=(',',':')))

