"""Mux the render and stereo mix without resampling or re-encoding frames."""
import json
import sys
import subprocess as sp

from sound import out, credit, end

folder = sys.argv[1] if len(sys.argv) > 1 else 'release'
name = sys.argv[2] if len(sys.argv) > 2 else 'APEX Racing'
video = out/folder/'streetRun.mp4'
audio = out/'stereo.wav'
target = out/(name+'.mp4')
for media in [video, audio]:
    meta=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',media]))['streams'][0]
    assert abs(float(meta['duration']) - end)<.0001, meta['duration']
    if media == video:
        assert int(meta['nb_frames'])==708 and meta['r_frame_rate']=='24/1'
    else:
        assert meta['sample_rate']=='48000' and meta['channels']==2
notice = (out.parent/'assets/velocity/people/LICENSE.md').read_text()
sp.run(['ffmpeg','-v','error','-y','-i',video,'-i',audio,'-map','0:v:0','-map','1:a:0',
        '-c:v','copy','-c:a','aac','-b:a','320k','-movflags','+faststart',
        '-metadata','title=APEX Racing','-metadata','comment='+credit+'\n'+notice,target],check=True)
print(target)
