"""Download the public-domain USGS 3DEP EPT hierarchy and returns over Indianapolis Speedway."""
from pathlib import Path
import json, math, sys, subprocess
from concurrent.futures import ThreadPoolExecutor

base = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/USGS_LPC_IN_Central_MarionCo_2016_LAS_2018/'
out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
def get(name):
    f = out / name.split('/')[-1]
    if not f.is_file():
        tmp = f.with_suffix('.part' + f.suffix)
        subprocess.run(['curl', '-fsSL', '--retry-all-errors', '--retry', '6', '--max-time','90',base+name, '-o',str(tmp)], check=True)
        tmp.replace(f)
    return f

bounds = json.loads(get('ept.json').read_text())['bounds']
x0,y0,z0,x1,y1,z1 = bounds
def xy(lon,lat):
    return 6378137*math.radians(lon),6378137*math.asinh(math.tan(math.radians(lat)))
west,south = xy(-86.2426,39.785)
east,north = xy(-86.227,39.8073)
def overlaps(key):
    d,x,y,z = map(int,key.split('-'))
    w = (x1-x0)/2**d
    return (x0+x*w < east and x0+(x+1)*w > west and y0+y*w < north and y0+(y+1)*w > south
            and z0+z*w < 340 and z0+(z+1)*w > 190)
def scan(node):
    data = json.loads(get('ept-hierarchy/'+node+'.json').read_text())
    return {k:v for k,v in data.items() if overlaps(k)}
def tile(key):
    return get('ept-data/'+key+'.laz').stat().st_size

with ThreadPoolExecutor(6) as pool:
    todo = ['0-0-0-0']
    tiles = {}
    while todo:
        rows = list(pool.map(scan,todo))
        todo = []
        for row in rows:
            for k,v in row.items():
                if v == -1: todo.append(k)
                else: tiles[k]=v
    (out/'tiles.json').write_text(json.dumps(tiles,indent=1))
    print(len(tiles),sum(tiles.values()),flush=True)
    print(sum(pool.map(tile,sorted(tiles,key=lambda k:int(k.split('-')[0])))))
