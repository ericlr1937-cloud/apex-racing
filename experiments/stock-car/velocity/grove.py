"""Make two projection LODs of Poly Haven trees. Preserve leaves as connected meshes."""
import json
import numpy as np
from plants import base

def lod(key,level):
    folder=base/key
    d=json.loads((folder/(key+'.gltf')).read_text())
    buf=(folder/(key+'.bin')).read_bytes()
    out=bytearray()
    views=[]
    acc=[]
    def read(i,k):
        a=d['accessors'][i]
        view=d['bufferViews'][a['bufferView']]
        dt={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
        return np.frombuffer(buf,dt,count=k*a['count'],offset=view.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
    def put(data):
        data=data.astype('<u4' if data.dtype.kind in 'ui' else '<f4')
        views.append(dict(buffer=0,byteOffset=len(out),byteLength=data.nbytes))
        out.extend(data.tobytes())
        count,k=(len(data),data.shape[1]) if data.ndim>1 else (data.size,1)
        a=dict(bufferView=len(views)-1,componentType=5125 if k==1 else 5126,count=count,type={1:'SCALAR',2:'VEC2',3:'VEC3'}[k])
        if k==3:a.update(min=data.min(0).tolist(),max=data.max(0).tolist())
        acc.append(a)
        return len(acc)-1
    for p in d['meshes'][0]['primitives']:
        name=d['materials'][p['material']]['name']
        a=p['attributes']
        pos,norm,uv=[read(a[k],size) for k,size in [('POSITION',3),('NORMAL',3),('TEXCOORD_0',2)]]
        faces=read(p['indices'],1).reshape(-1,3).astype('i4')
        if 'leaves' in name:
            # Union neighbouring vertices, thinning only whole connected components.
            roots=np.arange(len(pos),dtype='i4')
            for _ in range(14):
                labels=roots[faces]
                lo=labels.min(1)
                if np.all(labels.max(1)==lo): break
                for col in labels.T: np.minimum.at(roots,col,lo)
                roots=roots[roots]
            cluster=roots[faces[:,0]]
            groups=np.unique(cluster)
            take=min(1,(64000 if level==0 else 9400)/len(faces))
            mask=np.random.default_rng(408).random(len(pos))<take
            faces=faces[mask[cluster]]
            idx,faces=np.unique(faces.ravel(),return_inverse=True)
            center=np.zeros_like(pos)
            np.add.at(center,roots[idx],pos[idx])
            cen=center[roots[idx]]/np.bincount(roots[idx])[roots[idx],None]
            pos=cen+(pos[idx]-cen)*(.93/take**.45)
            norm,uv=norm[idx],uv[idx]
        else:
            scale=(.059 if 'branch' in name else .022)*(2.2 if level else 1.)
            grid=np.rint(pos/scale).astype(int)
            _,idx,order=np.unique(grid[:,0]*4000000+grid[:,1]*2000+grid[:,2],return_index=True,return_inverse=True)
            faces=order[faces]
            faces=faces[np.min(np.abs(np.diff(np.sort(faces,axis=1),axis=1)),axis=1)>0].ravel()
            pos,norm,uv=pos[idx],norm[idx],uv[idx]
        print(name,len(faces)//3)
        p.update(indices=put(faces),attributes=dict(POSITION=put(pos),NORMAL=put(norm),TEXCOORD_0=put(uv)))
    stem='canopy'+str(level)
    d.update(accessors=acc,bufferViews=views,buffers=[dict(uri=stem+'.bin',byteLength=len(out))])
    (folder/(stem+'.bin')).write_bytes(out)
    (folder/(stem+'.gltf')).write_text(json.dumps(d))
if __name__=='__main__':
    for key in ['tree_small_02','island_tree_01']:
        for level in range(2):lod(key,level)
