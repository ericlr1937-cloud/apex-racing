"""Fetch CC0 street props from Poly Haven. Verify the published digests before use."""
from pathlib import Path
import subprocess as sp, hashlib, json, concurrent.futures as cf
base=Path(__file__).resolve().parents[3]/'output/stock-car/assets/velocity/park'
def dl(url):
    return sp.check_output(['curl','--max-time','60','--retry','2','-fLsS',url,'-H','User-Agent: APEXRacing/1.0 personal production'])
def fetch(key):
    dest=base/key
    model=json.loads(dl('https://api.polyhaven.com/files/'+key))['gltf']['1k']['gltf']
    def save(item):
        k,r=item
        path=(dest/k).resolve()
        assert dest in path.parents and r['url'].startswith("https://dl.polyhaven.org/")
        path.parent.mkdir(exist_ok=True,parents=True)
        if path.is_file() and hashlib.md5(path.read_bytes()).hexdigest()==r['md5']:return
        buf=dl(r['url'])
        assert hashlib.md5(buf).hexdigest()==r['md5']
        path.write_bytes(buf)
        print(k,len(buf),flush=True)
    with cf.ThreadPoolExecutor(5) as pool:
        list(pool.map(save,[(key+'.gltf',model),*model['include'].items()]))
if __name__=='__main__':
    import sys
    for name in sys.argv[1:]: fetch(name)
