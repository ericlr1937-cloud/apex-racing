"""Render the two bonnet angles locally, or splice the pickup into the v35 master."""
import argparse
import json
import os
from pathlib import Path
import runpy
import subprocess as sp
import sys
import tempfile

HERE = Path(__file__).resolve().parent
STEM = 'APEX-Flying-Lap-Lookback'


def shoot(folder, reverse):
    env = dict(os.environ, CROSSCUT_DIR=str(folder), APEX_SHOT='bonnet',
               APEX_LOOKBACK='1' if reverse else '0')
    sp.run(['node', HERE/'crosscut.cjs', 'render', 'flyingLap'], env=env, check=True)
    sp.run(['node', HERE/'flying-lap-check.mjs', folder/'take.json'], check=True)
    return folder/'flyingLap.mp4'


def streams(path):
    return json.loads(sp.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                       '-of', 'json', path]))['streams']


def edit(root, dest, master):
    pickup = shoot(root/'pickup', True)
    timeline = root/'pickup'/'take.json'
    take = json.loads(timeline.read_text())
    cuts = {c['id']: round(c['t']*24) for c in take['cuts']}
    a, b = cuts['bonnet'], cuts['buildings']
    sound = runpy.run_path(str(HERE/'flying-lap-sound.py'))
    note = sound['old'].credits('Flying Lap / Lookback', sound['CREDIT'])
    note = note.replace('(AshishB2000)', '(optimized by AshishB2000)').replace(
        'by vicent091036 ', 'by vicent091036 (Draco version from Three.js r184) ')
    if master:
        v, audio = streams(master)
        if (v['width'], v['height'], v['r_frame_rate'], int(v['nb_frames']),
                audio['sample_rate']) != (1920, 1080, '24/1', take['frames'], '48000'):
            raise ValueError('Expected the v35 1080p master with 48 kHz audio')
        original = master
        soundtrack = '0:a'
    else:
        original = shoot(root/'original', False)
        sp.run([sys.executable, '-B', HERE/'flying-lap-sound.py', timeline, root/'mix'], check=True)
        soundtrack = '2:a'

    def export(start, end, compare):
        frames = end-start
        path = root/(STEM+('-AB' if compare else '')+'.mp4')
        args = ['ffmpeg', '-v', 'error', '-xerror', '-i', original, '-i', pickup]
        if not master:
            args += ['-i', root/'mix'/'score.wav']
        # Trim by frame number, keeping one uninterrupted 48 kHz soundtrack.
        # The upper and lower panels share both handles at the same source PTS.
        graph = []
        if master:
            graph += ['[0:v]split=3[before][after][ref]' if compare else '[0:v]split[before][after]',
                      f'[before]trim=start_frame={start}:end_frame={a},setpts=PTS-STARTPTS[l]',
                      f'[after]trim=start_frame={b}:end_frame={end},setpts=PTS-STARTPTS[r]',
                      # concat uses microseconds. Quantize both panels to the same
                      # frame clock before vstack can invent interleaved frames.
                      '[l][1:v][r]concat=n=3:v=1:a=0,settb=1/24,setpts=N[cut]']
            if compare:
                graph += [f'[ref]trim=start_frame={start}:end_frame={end},settb=1/24,setpts=N[top]']
        else:
            graph += ['[0:v]null[top]', '[1:v]null[cut]']
        if compare:
            graph += ['[top][cut]vstack,scale=1280:1440:flags=lanczos[picture]']
        else:
            graph += ['[cut]null[picture]']
        graph += [f'[{soundtrack}]atrim=start_sample={start*2000}:end_sample={end*2000},'
                  f'asetpts=PTS-STARTPTS,afade=t=in:ns=1440,afade=t=out:ss={frames*2000-5760}:ns=5760[mix]']
        sp.run([*args, '-filter_complex', ';'.join(graph), '-map', '[picture]', '-map', '[mix]',
                '-r', '24', '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
                '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
                '-c:a', 'aac', '-b:a', '256k', '-map_metadata', '-1', '-metadata', 'comment='+note,
                '-metadata', 'title=APEX / Flying Lap / '+('Forward vs Lookback' if compare else 'Lookback'),
                '-movflags', '+faststart', path], check=True)
        v, audio = streams(path)
        assert int(v['nb_frames']) == frames and v['r_frame_rate'] == '24/1', (v['nb_frames'], frames)
        assert (v['width'], v['height']) == ((1280, 1440) if compare else (1920, 1080))
        assert audio['channels'] == 2 and abs(float(audio['duration'])-frames/24) < .002
        sp.run(['ffmpeg', '-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'], check=True)
        print(path.name, frames, 'frames', flush=True)

    handles = 36 if master else 0
    export(a-handles, b+handles, True)
    if master:
        export(cuts['draft'], cuts['east'], False)
    dest.mkdir(exist_ok=False)
    for movie in root.glob('*.mp4'):
        movie.rename(dest/movie.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='new directory, separate from previous takes')
    parser.add_argument('--master', type=Path, help='APEX-Flying-Lap.mp4 for the contextual edit')
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Choose a new directory to preserve previous renders')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.resolve().parent) as work:
        edit(Path(work), args.output, args.master)
