"""Register USGS 3DEP points against the IMS route. Requires numpy, laspy[lazrs], scipy."""
from pathlib import Path
import sys, math, json
import numpy as np
import laspy
root = Path(__file__).resolve().parents[2] / 'output/stock-car/assets'
source = Path(sys.argv[1])
draft = '--draft' in sys.argv
tiles = json.loads((source/'tiles.json').read_text())
lat = math.radians(39.796)
cx,cy = 6378137*math.radians(-86.2348),6378137*math.asinh(math.tan(lat))
kx,ky = math.cos(lat)*1.00137,math.cos(lat)*.99746
cloud = []
for k,n in tiles.items():
    path = source/(k+'.laz')
    if draft and (int(k.split('-')[0])>7 or not path.exists()): continue
    data=laspy.read(path, laz_backend=laspy.LazBackend.Lazrs)
    assert len(data)==n
    x=(np.asarray(data.x)-cx)*kx
    y=(np.asarray(data.y)-cy)*ky
    h=np.asarray(data.z)
    use=(abs(x)<654)&(abs(y)<1216)&(h>195)&(h<320)&(np.asarray(data.classification)!=7)
    cloud.append(np.stack([x[use],y[use],h[use],np.asarray(data.intensity)[use],np.asarray(data.classification)[use]],axis=1).astype('f'))
cloud=np.vstack(cloud)
print('points',len(cloud),'height & intensity',np.percentile(cloud[:,2:4],[0.1,5,50,97,99.9],axis=0))
np.save(source/'points.npy',cloud)
if '--las' in sys.argv:
    # Store real metric coordinates near zero. No stretching to the game route.
    x,y,z,i,c=cloud.T
    hit=(abs(x)<530)&(y>-1040)&(y<840)
    las=laspy.create(point_format=0,file_version='1.2')
    las.header.scales=np.array([.01,.01,.01])
    las.x=x[hit]
    las.y=y[hit]
    las.z=z[hit]-222.5
    las.intensity=i[hit].astype('u2')
    las.classification=c[hit].astype('u1')
    output=root.parent / 'Indianapolis-2016.laz'
    las.write(output)
    reread=laspy.read(output)
    assert np.array_equal(reread.X,las.X) and np.array_equal(reread.Z,las.Z)
    print('Metric export',len(reread.points),reread.header.mins,reread.header.maxs)
