"""Frame-accurate 24 fps edit of the APEX renders. No frame-rate conversion."""
from pathlib import Path
import argparse
import json
import subprocess as sp

HERE = Path(__file__).resolve().parent
MEDIA = HERE.parents[2] / 'output' / 'stock-car'
OUT = MEDIA / 'Impulse'
FF = ['ffmpeg', '-hide_banner', '-nostdin', '-loglevel', 'error', '-xerror']
SOURCES = {
    'wind': MEDIA / 'APEX-Crosswind-Resonance.mp4',
    **{name: MEDIA / 'LastLight' / (name + '.mp4') for name in ('grid',)},
    **{name: OUT / (name + '.mp4') for name in ('sun81','rain81','dash81','river81','flag81','pass81','start81','blue81')},
}


def probe(path):
    return json.loads(sp.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                       '-show_format', '-of', 'json', path]))


def timeline():
    return json.loads((HERE / 'cut.json').read_text())


def check_video(stream):
    assert stream['width'] == 1920 and stream['height'] == 1080
    assert stream['pix_fmt'] == 'yuv420p' and stream['r_frame_rate'] == '24/1'
    assert stream['color_space'] == 'bt709'


def edit(dest):
    shots = timeline()
    info = {key: probe(file) for key, file in SOURCES.items() if any(s[0]==key for s in shots)}
    total = sum(s[2] for s in shots)
    mix = OUT / 'sound' / 'mix.wav'
    sound = probe(mix)['streams'][0]
    assert (sound['duration_ts'], sound['sample_rate'], sound['channels']) == (total*2000, '48000', 2)
    comment = info['wind']['format']['tags']['comment'].replace('APEX / Crosswind.', 'APEX Racing.')
    comment = comment.split(' Additional Freesound')[0]
    comment += ' ' + (OUT / 'sound' / 'credits.txt').read_text().strip()
    groups = []
    for key, start, count, _ in shots:
        stream = info[key]['streams'][0]
        check_video(stream)
        assert 0 <= start < start + count <= int(stream['nb_frames'])
        if groups and groups[-1][:2] == (key, start):
            groups[-1] = (key, start+count, groups[-1][2]+count)
        else:
            groups.append((key, start+count, count))
    pending = dest.with_suffix('.partial.mp4')
    with sp.Popen([*FF, '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', '1920x1080',
                   '-r', '24', '-i', 'pipe:0', '-i', mix, '-map', '0:v:0', '-map', '1:a:0',
                   '-map_metadata','-1', '-metadata', 'comment='+comment, '-c:a', 'aac',
                   '-b:a', '320k', '-ar', '48000', '-c:v', 'libx264', '-preset', 'fast',
                   '-threads', '6', '-crf', '14', '-g', '48', '-colorspace', 'bt709',
                   '-vf', f'fade=t=out:start_frame={total-18}:nb_frames=17',
                   '-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
                   '-movflags','+faststart',pending],stdin=sp.PIPE) as encoder:
        for key, end, count in groups:
            sp.run([*FF, '-ss', f'{(end-count)/24:.9f}', '-threads', '3', '-i', SOURCES[key],
                    '-map', '0:v:0', '-an', '-frames:v', str(count), '-f', 'rawvideo',
                    '-pix_fmt','yuv420p', '-threads', '1', 'pipe:1'], stdout=encoder.stdin, check=True)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('master encoding failed')
    video, audio = probe(pending)['streams']
    check_video(video)
    assert int(video['nb_frames']) == total and abs(float(audio['duration'])-total/24) < .001
    pending.replace(dest)
    print(dest.name, total, 'frames,', total/24, 'seconds')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('name', nargs='?', default='APEX Racing')
    edit(OUT / (parser.parse_args().name + '.mp4'))
