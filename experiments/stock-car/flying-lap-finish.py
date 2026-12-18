#!/usr/bin/env python3
"""Mux a Flying Lap render and check the encoded picture and sound."""
import argparse
import json
from pathlib import Path
import runpy
import shutil
import subprocess as sp
import tempfile
import wave

import numpy as np


def ffmpeg(*args):
    return sp.check_output(['ffmpeg','-v','error','-xerror','-y',*args])


def picture_hash(path):
    return ffmpeg('-i',path,'-map','0:v:0','-c:v','copy','-f','hash','-hash','sha256','-')


def verify(path, take, small, note):
    probe = json.loads(sp.check_output(['ffprobe','-v','error','-show_streams',
                                        '-show_format','-of','json',path]))
    v,a = probe['streams']
    assert probe['format']['tags']['comment']==note
    assert (v['width'],v['height'])==((1280,720) if small else (1920,1080))
    assert (v['codec_name'],v['color_space'],v['r_frame_rate'])==('h264','bt709','24/1')
    assert (a['codec_name'],a['sample_rate'],a['channels'])==('aac','48000',2)
    frames, fps = take['frames'], take['fps']
    assert int(v['nb_frames'])==frames and fps==24
    assert all(abs(float(x['duration'])-frames/fps)<.002 for x in (v,a))
    # Decode both streams. A shutter event must not blank a frame or mute
    # either channel, even though the photographed image appears much later.
    pixels = ffmpeg('-i',path,'-an','-vf','scale=80:45,format=gray','-f','rawvideo','-')
    luma = np.frombuffer(pixels,'u1').reshape(frames,-1).mean(axis=1)
    assert min(luma)>14, np.where(luma<=14)
    pcm = ffmpeg('-i',path,'-vn','-f','f32le','-')
    sound = np.frombuffer(pcm,'<f4').reshape(-1,2)[:frames*2000]
    level = 10*np.log10(1e-12+np.mean(sound.reshape(frames,2000,2)**2,axis=1))
    cuts = {c['id']:round(c['t']*fps) for c in take['cuts']}
    assert level[1:cuts['print']].min()>-48
    # The old edit cut six frames beginning at the exposure. Test the
    # actual decoded AAC, not just the gains in the sound generator.
    hold = level[cuts['exit']-6:cuts['exit']]
    assert hold.min()>-30
    shifts = [i for i in range(1,cuts['print']) for k in ('gearA','gearB')
              if take['samples'][i][k]!=take['samples'][i-1][k]]
    power = np.mean(sound.reshape(frames,2000,2)**2,axis=(1,2))
    def rms(i,n):
        return 10*np.log10(np.mean(power[i:i+n])+1e-12)
    fall = max(rms(i-4,4)-rms(i,4) for i in shifts)
    assert fall<6,fall
    paddle = shifts[0]
    print(path.name,round(path.stat().st_size/1048576,1),'MiB',frames,'frames',
          len(shifts),'shifts before print. Largest 4-frame fall',round(fall,2),'dB.',
          'First shift dBFS',*[round(rms(paddle+j,6),2) for j in (-6,0,6)],
          'Shutter min per channel',np.round(hold.min(axis=0),2),flush=True)


def deliver(reel, mix, out, compact):
    take = json.loads((reel/'take.json').read_text())
    score = runpy.run_path(str(Path(__file__).with_name('flying-lap-sound.py')))
    note = score['old'].credits('Flying Lap',score['CREDIT'])
    source = reel/'flyingLap.mp4'
    original = picture_hash(source)
    out.mkdir(parents=True,exist_ok=True)
    stem = 'APEX-Flying-Lap'
    with tempfile.TemporaryDirectory(dir=out) as temp:
        for name,label in [('score','Original score'),('air','Trackside sound')]:
            track = mix/(name+'.wav')
            with wave.open(str(track),'rb') as f:
                assert (f.getnchannels(),f.getframerate(),f.getnframes())==(2,48000,take['frames']*2000)
            movie = Path(temp)/(stem+('-Air' if name=='air' else '')+'.mp4')
            ffmpeg('-i',source,'-i',track,'-map','0:v:0','-map','1:a:0','-c:v','copy',
                   '-c:a','aac','-b:a','256k','-metadata','comment='+note,
                   '-metadata','title=APEX / Flying Lap — '+label,
                   '-metadata:s:a:0','handler_name='+label,'-movflags','+faststart',movie)
            assert picture_hash(movie)==original
            verify(movie,take,False,note)
        if compact:
            preview = Path(temp)/(stem+'-720p.mp4')
            ffmpeg('-i',Path(temp)/(stem+'.mp4'),'-map_metadata','0','-vf','scale=1280:720:flags=lanczos',
                   '-c:v','libx264','-crf','19','-preset','fast','-maxrate','6900k','-bufsize','9600k',
                   '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
                   '-c:a','copy','-movflags','+faststart',preview)
            verify(preview,take,True,note)
        shutil.copyfile(reel/'100-0471.jpg',Path(temp)/(stem+'-0471.jpg'))
        # Keep the original shot, gear and RPM samples with the reviewed master.
        shutil.copyfile(reel/'take.json',Path(temp)/(stem+'-take.json'))
        for path in Path(temp).iterdir():
            path.replace(out/path.name)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('reel',type=Path)
    parser.add_argument('mix',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--compact',action='store_true',help='also create a small 720p copy')
    args=parser.parse_args()
    deliver(args.reel,args.mix,args.out,args.compact)
