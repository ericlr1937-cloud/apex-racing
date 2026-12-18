"""Check the 24 fps edit, the wet pass and the frame photographed on the quay."""
import json
from pathlib import Path
import subprocess as sp
import sys

import numpy as np

root = Path(sys.argv[1]).resolve()
assets = Path(__file__).resolve().parents[2]/'output'/'stock-car'
lap = json.loads((assets/'APEX-Flying-Lap-take.json').read_text())
cuts = json.loads((root/'edit.json').read_text())
frame = fresh = 0
# The review reel starts at "draft". The camera body hides the action
# during the 32 frames leading to the pan, but the lap clock still runs.
draft = round(next(c['t'] for c in lap['cuts'] if c['id']=='draft')*24)
roll = np.concatenate([np.arange(a,b) for a,b in ((364,415),(511,573),(975,1174),(1681,1767),(1820,1852))])
for edit in cuts:
    source = edit['source']
    assert edit['frame']==frame
    frames = np.arange(edit['first'],edit['stop'])
    if source not in ('lap','back'):
        fresh += len(frames)
    if 1174 <= frame < 2794:
        absolute = {'lap':lambda n:n, 'back':lambda n:n+draft,
                    'pickups':lambda n:roll[n], 'finishRoll':lambda n:n+1798}[source](frames)
        assert np.array_equal(absolute, np.arange(frame,frame+len(frames))-810)
    frame += len(frames)
assert frame==2880 and fresh==1735
print(f'{frame} frames, {fresh} new, uninterrupted harbour clock 364..1983')

for chapter, length in [('launch',274),('escarpment',336),('causeway',288),('wake',222)]:
    track = json.loads((root/(chapter+'.json')).read_text())
    t,a,b,x,y = [np.array([r[k] for r in track]) for k in ('t','a','b','da','db')]
    assert np.allclose(t,(np.arange(length)+.5)/24) and all(np.all(np.diff(z)>=0) for z in (a,b))
    assert np.count_nonzero(np.diff(np.sign(b-a)))==int(chapter=='wake')
    if chapter in ('causeway','wake'):
        # Conservative projections on the axes of each straight road.
        offsets = np.abs([a-b,x-y])
        for s,d in ((a,x),(b,y)):
            yaw = np.arctan2(np.gradient(d),np.gradient(s))
            c,h = np.abs(np.cos(yaw)),np.abs(np.sin(yaw))
            offsets -= np.array([2.5*c+1.06*h,2.5*h+1.06*c])
        gap = np.max(offsets,axis=0).min()
        assert gap>0
        print(chapter, 'minimum sampled box clearance %.3f m'%gap)
drift = np.flatnonzero(y!=y[0])[0]
assert drift==58 and track[drift]['shot']=='cabin'
print('wet pass at %.3f s'%(952/24+np.interp(0,b-a,t)))
pair = lap['samples'][1883]
assert abs(pair['a']-pair['b'])<.02 and 1<lap['line']-pair['t']<1.2
print('exposure %.3f s, first crossing %.3f s'%(2693/24,lap['line']+810/24))

for suffix in ('','-720p'):
    movie = root/('APEX-One-Frame-Left'+suffix+'.mp4')
    buf = sp.check_output(['ffmpeg','-v','error','-xerror','-i',movie,'-an','-vf','scale=128:72:flags=area',
                           '-pix_fmt','gray','-f','rawvideo','-'])
    samples = np.frombuffer(buf,np.uint8).reshape(2880,-1)
    assert samples.shape==(2880,128*72)
    middle = samples[6:2861]
    assert np.all(middle.max(axis=1)>32) and np.all(middle.min(axis=1)<220)
    exact = np.all(middle[1:]==middle[:-1],axis=1)
    assert not np.any(exact[1:] & exact[:-1]), 'Repeated frames'
    print(movie.name,'no blank frames or three-frame holds between fades')

if '--stills' in sys.argv:
    picks = [84,207,389,546,693,758,926,1012,1142,1180,1916,2110]
    select = '+'.join(f'eq(n,{n})' for n in picks)
    sp.run(['ffmpeg','-v','error','-y','-i',movie,
            '-vf',f"select='{select}',scale=512:288,tile=3x4:padding=3",
            '-frames:v','1','-q:v','2',root/'APEX-One-Frame-Left.jpg'],check=True)
    # The first cut is an optional local reference, never an input to the film.
    before = root/'early-cut'/movie.name
    if before.exists():
        pair = root/'APEX-Rain-Transition-AB.mp4'
        sp.run(['ffmpeg','-v','error','-y','-ss','34','-i',before,'-ss','34','-i',movie,
                '-filter_complex','[0:v]scale=960:540[l];[1:v]scale=960:540[r];[l][r]hstack[v]',
                '-map','[v]','-map','1:a:0','-t','18','-c:v','libx264','-preset','veryfast',
                '-crf','17','-c:a','aac','-b:a','224k','-map_metadata','1',
                '-metadata','title=APEX / Rain transition / first cut left, revised cut right and sound',
                '-movflags','+faststart',pair],check=True)
        sp.run(['ffmpeg','-v','error','-xerror','-i',pair,'-f','null','-'],check=True)
