"""APEX / Last Light. Recut original rushes and five locations to 120 seconds."""
import argparse
from pathlib import Path
import json
import runpy
import subprocess as sp
import sys

HERE = Path(__file__).resolve().parent
PRINT = runpy.run_path(str(HERE/'passage-edit.py'))
ASSETS = PRINT['ASSETS']
NAME = 'APEX-Last-Light'
TOUR = ASSETS/'APEX-Grand-Tour.mp4'
WIND = ASSETS/'APEX-Crosswind-Detail.mp4'

# Frame boundaries are exclusive on the right. Editorial changes are made
# against the rushes, never against the previously encoded two-minute film.
EDL = [
    ('finishRoll',0,54), ('tour',0,54), ('grid',0,54), ('tour',108,492),
    ('wind',492,588), ('causeway',0,288), ('wake',0,175), ('rainFinder',0,47),
    ('paris',0,76), ('tour',832,1266),
    ('alpine',0,136), ('finder',0,26), ('alpine',162,234),
    ('tour',1500,1932), ('apex',0,48), ('tour',1980,2050),
    ('river',0,204), ('pickups',398,430), ('river',204,402),
]


def source(root, name):
    if name in ('finishRoll','causeway','wake','pickups'):
        return ASSETS/'Passage'/(name+'.mp4')
    return {'tour': TOUR, 'wind': WIND}.get(name, root/(name+'.mp4'))


def timeline(root):
    cuts, lengths = [], {}
    frame = 0
    for name, a, b in EDL:
        if name not in lengths:
            stream = PRINT['streams'](source(root,name))[0]
            assert (stream['width'],stream['height'],stream['r_frame_rate']) == (1920,1080,'24/1')
            lengths[name] = int(stream['nb_frames'])
        assert 0 <= a < b <= lengths[name], (name, a, b, lengths[name])
        cuts.append(dict(source=name,first=a,stop=b,frame=frame))
        frame += b-a
    assert frame == 2880 and cuts[11]['frame']==1798
    assert cuts[-1]['frame']+241-204 == 2719 and cuts[-1]['frame']+316-204 == 2794
    (root/'edit.json').write_text(json.dumps(cuts,indent=2)+'\n')
    return cuts


def pack(root):
    comments = json.loads(sp.check_output(['ffprobe','-v','error','-show_entries',
        'format_tags=comment','-of','json',WIND]))['format']['tags']['comment']
    if '616807' not in comments:
        comments += runpy.run_path(str(HERE/'crosswind-sound.py'))['CREDIT']
    for tag in ['Lionsharp', 'shunqi', 'vicent091036', 'Black Snow', 'rfhache', '616807']:
        assert tag in comments, tag
    credit = comments.replace('APEX / Crosswind.', 'APEX / Last Light.') + (
        ' Riverside, skyline, railway, camera, additional helmets, train sound design,'
        ' original instrumental score and edit by APEX. Fictional drivers and locations.')
    PRINT['distribute'](root,NAME,'APEX / Last Light',credit)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('root',type=Path)
    cli.add_argument('job',choices=('picture','score','mix','pack','all'),nargs='?',default='all')
    args = cli.parse_args()
    root = args.root.resolve()
    if args.job in ('picture','all'):
        PRINT['assemble'](root,timeline(root),source)
    if args.job in ('score','all'):
        sp.run([sys.executable,'-B',HERE/'last-light-score.py',root/'score.wav'],check=True)
    if args.job in ('mix','all'):
        sp.run([sys.executable,'-B',HERE/'last-light-mix.py',root],check=True)
    if args.job in ('pack','all'):
        pack(root)
