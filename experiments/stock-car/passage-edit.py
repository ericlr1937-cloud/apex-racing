#!/usr/bin/env python3
"""APEX / One Frame Left. Assemble 24 fps footage, master a score and an effects-only mix."""
import argparse
import json
from pathlib import Path
import subprocess as sp
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1]/'output'/'stock-car'
LAP = ASSETS/'APEX-Flying-Lap-Air.mp4'
BACK = ASSETS/'Lookback'/'APEX-Flying-Lap-Lookback.mp4'
NAME = 'APEX-One-Frame-Left'
FPS, END = 24, 2880

# Source frames are half-open. The harbour keeps a single continuous clock,
# including both the glimpse of the camera and the exposure on the return leg.
EDL = [
    ('finishRoll', 0, 54), ('launch', 0, 274), ('escarpment', 0, 336),
    ('causeway', 0, 288), ('wake', 0, 222),
    ('pickups', 0, 51), ('lap', 415, 511), ('pickups', 51, 113),
    ('lap', 573, 975), ('pickups', 113, 312), ('lap', 1174, 1259),
    ('back', 284, 345), ('lap', 1320, 1681), ('pickups', 312, 398),
    ('lap', 1767, 1820), ('pickups', 398, 430), ('finishRoll', 54, 99),
    ('lap', 1897, 1984), ('finishRoll', 99, 185)
]


def source(root, name):
    return {'back': BACK, 'lap': LAP}.get(name, root/(name+'.mp4'))


def timeline(root):
    cuts = []
    start = 0
    for name, left, right in EDL:
        assert source(root, name).is_file(), name
        cuts.append(dict(source=name, first=left, stop=right, frame=start))
        start += right-left
    assert start == END and cuts[5]['frame'] == 1174
    assert cuts[-3]['frame'] + 31 == 1883 + 810
    (root/'edit.json').write_text(json.dumps(cuts, indent=2)+'\n')
    return cuts


def grade(root):
    # A soft shoulder for the portal and headlamps. Reduce the orange cast
    # on concrete but retain the separation of yellow and blue in the shade.
    side = 33
    b, g, r = np.mgrid[0:side, 0:side, 0:side].reshape(3, -1)/(side-1)
    src = np.stack([r, g, b], 1)
    y = src@np.array([.2126, .7152, .0722])
    sat = np.ptp(src, axis=1)
    warmth = np.maximum(0, r-b)*np.clip(1-.91*sat, 0, 1)
    sat_weight = .83+.115*sat
    tone = np.interp(y, [0,.055,.14,.31,.55,.73,.92,1], [.009,.046,.114,.285,.545,.736,.912,.98])
    out = tone[:, None] + (src-y[:, None])*sat_weight[:, None]
    out += np.outer((1-y)**2*np.minimum(1, 8*y), [-.015,.004,.022])
    out += np.outer(warmth, [-.045,.001,.085])
    out += np.outer(y**3, [.011,.001,-.013])
    path = root/'passage.cube'
    np.savetxt(path, np.clip(out, 0, 1), fmt='%.6f', header=f'LUT_3D_SIZE {side}', comments='')
    return path


def picture(root):
    assemble(root, timeline(root), source)


def assemble(root, cuts, resolve):
    cube = grade(root)
    cmd = ['ffmpeg','-v','error','-nostdin','-xerror','-y','-filter_complex_threads','5']
    filters = []
    for i, cut in enumerate(cuts):
        start = cut['first']
        n = cut['stop']-start
        # Seek on a whole second. Frame trims then stay exact even for the
        # non-integral microsecond timestamps in the middle of a GOP.
        cmd += ['-ss',str(start//FPS),'-threads','2','-an','-i',str(resolve(root, cut['source']))]
        filters.append(f'[{i}:v]trim=start_frame={start%FPS}:end_frame={start%FPS+n},settb=1/24,setpts=N[v{i}]')
    feeds = ''.join(f'[v{i}]' for i in range(len(cuts)))
    filters.append(feeds+f'concat=n={len(cuts)}:v=1:a=0,settb=1/24,setpts=N,'
                   'scale=in_color_matrix=bt709:out_range=full,format=gbrp,'
                   f'lut3d=file={cube.name}:interp=tetrahedral,'
                   'scale=out_color_matrix=bt709:in_range=full:out_range=tv,format=yuv420p,'
                   'fade=in:s=0:n=6,fade=out:s=2861:n=19[print]')
    cmd += ['-filter_complex',';'.join(filters),'-map','[print]','-r','24','-an','-c:v','libx264',
            '-threads','6','-crf','15','-preset','fast','-g','48','-colorspace','bt709',
            '-color_primaries','bt709','-color_trc','bt709','-map_metadata','-1','-map_chapters','-1','picture.mp4']
    sp.run(cmd, cwd=root, check=True)
    assert streams(root/'picture.mp4')[0]['nb_frames'] == str(END)


def streams(file):
    return json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',file]))['streams']


def pack(root):
    label = json.loads(sp.check_output(['ffprobe','-v','error','-show_entries','format_tags=comment',
                                        '-of','json',BACK]))['format']['tags']['comment']
    credit = (label.replace('Flying Lap / Lookback','One Frame Left')
              .replace('Flying Lap, original music','One Frame Left, original music')
              + '. CC0 wet street by TRP https://freesound.org/people/TRP/sounds/616807/ (filtered and mixed).')
    distribute(root, NAME, 'APEX / One Frame Left', credit)


def distribute(root, basename, title, credit):
    final = root/(basename+'.mp4')
    meta = ['-map_metadata','-1','-metadata','title='+title,'-metadata','comment='+credit,
            '-movflags','+faststart']
    sp.run(['ffmpeg','-v','error','-nostdin','-xerror','-y','-i','picture.mp4','-i','mix.wav','-i','air.wav',
            '-map','0:v','-map','1:a','-map','2:a','-c:v','copy','-c:a','aac','-b:a','256k',
            '-metadata:s:a:0','handler_name=Original score + engines',
            '-metadata:s:a:1','handler_name=Engines and location sound',
            '-disposition:a:0','default','-disposition:a:1','0',*meta,final], cwd=root,check=True)
    preview = root/(basename+'-720p.mp4')
    sp.run(['ffmpeg','-v','error','-nostdin','-xerror','-y','-i',final,'-map','0:v','-map','0:a:0',
            '-vf','scale=1280:720:flags=lanczos','-c:v','libx264','-preset','veryfast','-crf','18',
            '-c:a','copy',*meta,preview],check=True)
    for name, width, tracks in [(final,1920,2),(preview,1280,1)]:
        v,*audio = streams(name)
        assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_frames'])) == (width,width*9//16,'24/1',END)
        assert v['color_space']=='bt709' and len(audio)==tracks
        assert all(a['sample_rate']=='48000' and a['channels']==2 and abs(float(a['duration'])-120)<.002 for a in audio)
        sp.run(['ffmpeg','-v','error','-xerror','-i',name,'-map','0','-f','null','-'],check=True)
        print(name.name, END, 'frames', tracks, 'audio tracks')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('job',choices=('picture','sound','pack','all'),nargs='?',default='all')
    args = parser.parse_args()
    root = args.root.resolve()
    if args.job in ('picture','all'):
        picture(root)
    if args.job in ('sound','all'):
        sp.run([sys.executable,'-B',HERE/'passage-mix.py',root,LAP],check=True)
    if args.job in ('pack','all'):
        pack(root)
