"""Check the decoded print, its time base, panning and continuity against the drive."""
import hashlib
import json
from pathlib import Path
import re
import subprocess as sp
import numpy as np

here=Path(__file__).resolve().parent
out=here.parents[2]/'output/stock-car/Velocity'
master=out/'APEX Racing.mp4'
ff=['ffmpeg','-nostdin','-xerror','-v','error','-i',master]
probe=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',master]))
v,a=probe['streams']
assert (v['codec_name'],v['width'],v['height'],v['color_space'],v['r_frame_rate'],int(v['nb_frames']))==('h264',1920,1080,'bt709','24/1',708)
assert (a['codec_name'],a['channels'],int(a['sample_rate']))==('aac',2,48000)
assert all(float(s['start_time'])==0 and abs(float(s['duration'])-29.5)<.0001 for s in [a,v])
assert all(name in probe['format']['tags']['comment'] for name in ['rfhache','HowardV','ShangusBurger','Microsoft','shunqi'])
presentation=sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries',
                              'packet=pts_time','-of','csv=p=0',master]).splitlines()
timestamps=np.sort(np.array(presentation,dtype=float))
assert len(timestamps)==708 and np.max(np.abs(timestamps-np.arange(708)/24))<.000001
measure=sp.run(['ffmpeg','-nostdin','-hide_banner','-xerror','-i',master,'-vn','-af','ebur128=peak=true','-f','null','-'],
               stderr=sp.PIPE,check=True)
summary=measure.stderr.decode().split('Summary:')[-1]
loudness,span,peak=[float(re.search(key+r'\s*([-.0-9]+)',summary)[1]) for key in ('I:','LRA:','Peak:')]
assert peak < -1
samples=np.frombuffer(sp.check_output([*ff,'-vn','-f','f32le','-']),'<f4').reshape(-1,2)[:708*2000]
assert samples.shape==(708*2000,2)
power=(samples.reshape(708,2000,2)**2).mean(axis=(1,2))
assert np.min(power[2:-2])>1e-9
def pan(time):
    start=round(time*48000)
    left,right=(samples[start:start+4800]**2).mean(0)
    return round(float(10*np.log10(right/left)),2)
sweeps=[]
for at,until,orient in [(8.6,9.3,1),(10.2,10.6,-1),(17.9,18.4,-1),(26.8,27.3,1)]:
    before,after=pan(at),pan(until)
    assert before*orient<-1 and after*orient>1
    sweeps.append([at,until,before,after])
stamp=sp.run(['node',here/'run.cjs'],capture_output=True,check=True)
run=json.loads(stamp.stderr)
assert abs(np.argmax(power)/24-run['times'][0])<.09
# A complete luma pass detects exact repeats and missing or blank frames.
# The check is deliberately separate from playback in the screening room.
with sp.Popen([*ff,'-an','-pix_fmt','gray','-f','rawvideo','-'],stdout=sp.PIPE) as proc:
    last=None
    for f in range(708):
        frame=proc.stdout.read(1920*1080)
        assert len(frame)==1920*1080 and frame!=last,f
        assert np.frombuffer(frame,'uint8').mean()>4,f
        last=frame
    assert not proc.stdout.read(1)
    assert proc.wait()==0
with master.open('rb') as h:
    checksum=hashlib.sha256()
    for chunk in iter(lambda:h.read(1024*1024),b''):
        checksum.update(chunk)
result=dict(file=master.name,sha256=checksum.hexdigest(),size=[v['width'],v['height']],frames=708,
            fps=24,seconds=29.5,channels=2,sample_rate=48000,integrated_LUFS=loudness,LRA_LU=span,
            true_peak_dBTP=peak,peak_rms_frame=int(np.argmax(power)),right_minus_left_dB_100ms=sweeps,
            phase_correlation=round(float(np.corrcoef(samples.T)[0,1]),3),blank_or_adjacent_repeat=[],
            camera_in_frames=[0,40,63,99,145,183,204,229,256,307,335,411,444,482,532,566,602,660],
            simulated_centre_crossings_96Hz=run)
(out/'核验.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(result)
