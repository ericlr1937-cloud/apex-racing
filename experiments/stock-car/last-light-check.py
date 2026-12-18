"""Validate Last Light and print a small review sheet from the encoded master."""
from pathlib import Path
import json
import re
import subprocess as sp
import sys

import numpy as np

root = Path(sys.argv[1]).resolve()
cuts = json.loads((root/'edit.json').read_text())
new = {'grid', 'apex', 'paris', 'alpine', 'finder', 'rainFinder', 'river'}
frame = fresh = 0
timeline = []
offsets = {'rainFinder': 175, 'finder': 136}
for cut in cuts:
    name = cut['source']
    length = cut['stop'] - cut['first']
    assert length > 0 and frame == cut['frame']
    timeline.extend((name, i + offsets.get(name, 0)) for i in range(cut['first'], cut['stop']))
    frame += length
    if name in new:
        fresh += length
assert (frame, fresh) == (2880, 861)
for a,b,first,names in [(930,1152,0,{'wake','rainFinder'}), (1662,1896,0,{'alpine','finder'}),
                        (2682,2880,204,{'river'})]:
    assert all(n in names and i == first+j for j,(n,i) in enumerate(timeline[a:b]))
assert timeline[2719] == ('river',241) and timeline[2794] == ('river',316)
print(frame, 'frames,', fresh, 'new. Exposure at', 2719.5/24, 's')
data = json.loads((Path(__file__).resolve().parents[2]/'output/stock-car/Passage/wake.json').read_text())
delta = np.array([r['b']-r['a'] for r in data])
assert len(data) == 222 and np.count_nonzero(np.diff(np.sign(delta))) == 1 and delta[0] < 0 < delta[-1]
print('Wet pass at %.3f s' % (930/24 + np.interp(0, delta, [r['t'] for r in data])))


def streams(path):
    return json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',path]))['streams']


photo = streams(root/'100-0471.jpg')[0]
assert (photo['width'],photo['height']) == (2400,1600)
master = root/'APEX-Last-Light.mp4'
for movie, width, count in [(master,1920,2),(root/'APEX-Last-Light-720p.mp4',1280,1)]:
    v, *tracks = streams(movie)
    assert (v['width'],v['height'],v['r_frame_rate'],v['nb_frames']) == (width,width*9//16,'24/1','2880')
    assert (v['codec_name'],v['color_space'],len(tracks)) == ('h264','bt709',count)
    assert all(float(track['duration']) == 120 for track in [v]+tracks)
    decode = ['ffmpeg','-hide_banner','-nostats','-xerror','-i',movie]
    buf = sp.check_output(decode+['-v','error','-an','-vf','scale=128:72:flags=area',
                                  '-pix_fmt','gray','-f','rawvideo','-'])
    samples = np.frombuffer(buf,np.uint8).reshape(2880,128*72)[6:2861]
    assert np.all(samples.max(axis=1)>32) and np.all(samples.min(axis=1)<220)
    equal = np.all(samples[1:]==samples[:-1],axis=1)
    assert not np.any(equal[1:] & equal[:-1]), 'Repeated frames'
    print(movie.name, 'no blank frames or three-frame holds between fades')
    for i, track in enumerate(tracks):
        assert (track['codec_name'],track['sample_rate'],track['channels']) == ('aac','48000',2)
        select = ['-map',f'0:a:{i}']
        report = sp.run(decode+select+['-af','ebur128=peak=true','-f','null','-'],
                        stderr=sp.PIPE,text=True,check=True).stderr.split('Summary:')[-1]
        loud, lra, peak = [float(re.search(k+r':\s+(-?[\d.]+)',report)[1]) for k in ('I','LRA','Peak')]
        assert peak < 0 and -21 < loud < -14
        buf = sp.check_output(decode+select+['-v','error','-ss','110','-t','4','-f','f32le','-'])
        amp = np.abs(np.frombuffer(buf,'<f4').reshape(-1,2))
        focus = amp[28800:52320].max()
        shutter = amp[158000:162000].max()
        assert shutter > focus, (shutter,focus)
        print('  audio %s: %.1f LUFS, LRA %.1f LU, %.1f dBTP, focus %.2f, shutter %.2f' %
              (i,loud,lra,peak,focus,shutter))

picks = [25,129,257,462,750,1060,1128,1178,1690,1786,1812,1844,2340,2616,2719,2840]
select = '+'.join(f'eq(n,{n})' for n in picks)
sp.run(['ffmpeg','-v','error','-y','-i',master,'-vf',f"select='{select}',scale=480:270,tile=4x4:padding=3",
        '-frames:v','1','-q:v','2',root/'APEX-Last-Light.jpg'],check=True)
