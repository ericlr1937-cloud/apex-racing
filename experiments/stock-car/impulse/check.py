"""Full decode, loss checks and visual inspection boards for the local print."""
import hashlib
import json
import re
import subprocess as sp
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from edit import FF, OUT, probe, timeline, check_video

film = OUT / 'APEX Racing.mp4'
shots = timeline()
total = sum(count for _, _, count, _ in shots)
stream, audio = probe(film)['streams']
check_video(stream)
assert int(stream['nb_frames']) == total
assert audio['channels'] == 2 and audio['sample_rate'] == '48000'
assert audio['codec_name'] == 'aac'
assert float(audio['start_time']) == float(stream['start_time']) == 0
assert abs(float(audio['duration'])-total/24) < .001
assert abs(float(stream['duration'])-total/24) < .001
with film.open('rb') as source:
    digest = hashlib.sha256()
    for block in iter(lambda: source.read(1024*1024), b''):
        digest.update(block)
sha = digest.hexdigest()

measure = sp.run(['ffmpeg','-nostdin','-hide_banner','-xerror','-i',film,'-vn',
                  '-af','ebur128=peak=true','-f','null','-'], stderr=sp.PIPE, check=True)
values = measure.stderr.decode().split('Summary:')[-1]
loudness, span, peak = (float(re.search(key+r'\s*([-.0-9]+)', values)[1]) for key in ('I:', 'LRA:', 'Peak:'))
assert peak < -1

# The rain-street microphone and the outside of the final bend both see
# the cars pass left to right. Measure the decoded AAC, including the score.
pcm = np.frombuffer(sp.check_output([*FF, '-i',film,'-vn','-f','f32le','-']),'<f4').reshape((-1,2))
def balance(t):
    at = round(t*48000)
    left, right = (pcm[at-2160:at+2160]**2).mean(axis=0)
    return round(float(10*np.log10(right/left)),2)
passes = {k: [balance(a),balance(b)] for k,a,b in [
    ('rain_45.73_46.09',45.73,46.09), ('bend_62.40_63.18',62.40,63.18)]}
assert all(before < -1 and after > 1 for before,after in passes.values())
del pcm

# A low-resolution pass over every frame, followed by direct extractions from
# the same master where closer inspection of an action is needed.
w,h=336,189
fs = sp.check_output([*FF, '-i',film,'-an','-vf',f'scale={w}:{h}:flags=lanczos',
                      '-pix_fmt','rgb24','-f','rawvideo','-'])
frames = np.frombuffer(fs,np.uint8).reshape((-1,h,w,3))
assert len(frames)==total
black = np.flatnonzero(frames.mean(axis=(1,2,3))<4.0).tolist()
freeze = [i for i in range(1,total) if np.array_equal(frames[i-1], frames[i])]
assert not freeze and all(i>=total-3 for i in black)
def tile(rgb, frame):
    thumb=Image.fromarray(rgb)
    draw=ImageDraw.Draw(thumb)
    tc=f'{frame//1440:02d}:{frame//24%60:02d}:{frame%24:02d}'
    draw.text((6,h-18),tc,fill='white',stroke_width=1,stroke_fill='#181818')
    return thumb

board=Image.new('RGB',(4*w,((len(shots)+3)//4)*h),'#121212')
start=0
cuts=[]
for i,(name,src,count,note) in enumerate(shots):
    mid=start+count//2
    board.paste(tile(frames[mid],mid),(i%4*w,i//4*h))
    cuts.append({'in':start,'out_exclusive':start+count,'source':name,'first':src,'action':note})
    start+=count
board.save(OUT/'全片接点.jpg',quality=94)

samples=[192,226,246,253,272,283,302,319,337,342,431,452,
         461,508,531,560,589,622,721,729,738,751,758,773,781,795,828,875,904,931,943,959,966,968,974,979,986,1001,1014,1033,1061,1085,1103,1114,
         1197,1264,1313,1337,1355,1361,1362,1385,1411,1422,1434,1449,1462,1474,1487,1494,1502,1512,1515,1559,1596,1620,
         1648,1672,1695,1726,1744,1746,1751,1762,1785,1800]
sheet=Image.new('RGB',(4*w,((len(samples)+3)//4)*h),'#121212')
for i,n in enumerate(samples):
    sheet.paste(tile(frames[n],n),(i%4*w,i//4*h))
sheet.save(OUT/'追车与冲线.jpg',quality=95)
data={'name':film.name,'sha256':sha,'frames':total,'seconds':total/24,
      'size':[stream['width'],stream['height']],'fps':24,'audio':audio['codec_name'],
      'channels':audio['channels'],'sample_rate':audio['sample_rate'],
      'integrated_LUFS':loudness,'LRA_LU':span,'true_peak_dBTP':peak,
      'right_minus_left_db':passes,
      'black_frames_including_fade':black,'duplicate_frames':freeze}
print(data)
data['timeline']=cuts
(OUT/'核验.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
