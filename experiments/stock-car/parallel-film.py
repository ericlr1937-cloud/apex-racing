"""APEX / Three Lines. Cut the two crosscut.cjs rushes with the 24 fps Shanghai master."""
from pathlib import Path
import argparse
import json
import runpy
import subprocess as sp
from types import SimpleNamespace
import numpy as np

# In points are inclusive. Preserve motion through all eleven edits. The
# three wheel shots meet at the front hub, then open to full side profiles.
CITY, GP, PASS = range(3)
CUTS = [
    (CITY, 0, 48), (GP, 432, 480), (PASS, 48, 96),
    (CITY, 48, 66), (GP, 972, 990), (PASS, 0, 48), (CITY, 72, 96),
    (GP, 630, 678), (CITY, 96, 144), (GP, 1030, 1066), (PASS, 96, 144),
]
FRAMES = sum(end-begin for _, begin, end in CUTS)
assert FRAMES == 18*24
CREDIT = (
    "APEX / Three Lines. 1975 Porsche 911 (930) Turbo by Lionsharp Studios "
    "https://sketchfab.com/3d-models/free-1975-porsche-911-930-turbo-8568d9d14a994b9cae59499f0dbed21e "
    "and F1 2025 McLaren MCL39 by shunqi "
    "https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34 "
    "under CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . "
    "Meshes, wheel rigs, lights, textures and materials adapted by APEX. "
    "Leszkikrov 4X4 by clarabox / CryHam, Poly Haven, ambientCG and Robert Ramsay (CC0). "
    "Shanghai track data TUMFTM racetrack-database (LGPL 3.0), © OpenStreetMap contributors "
    "https://www.openstreetmap.org/copyright . Original score and synthetic sound by APEX."
)


def soundtrack() -> bytes:
    # Start with empty buses. Never concatenate the Shanghai music or record
    # a playback device. New exhaust impulses, Foley and music share a timer.
    s = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name('film-score.py'))))
    duration, rate = FRAMES/24, s.SR
    n = round(rate*duration)
    music = [(26,[50,57,64,65]), (22,[53,57,62,70]), (29,[53,60,65,69]),
             (24,[48,55,62,64]), (26,[50,57,64,65]), (22,[53,58,62,69]),
             (29,[53,57,65,72]), (24,[52,55,62,67]), (26,[50,57,64,76])]
    for i, (root, notes) in enumerate(music):
        start = 2*i
        s.pad(start-.21, notes, 2.1, .032)
        s.bass(start, root, 1.94, .078)
        if i in (3,8):
            continue
        for j, pulse in enumerate((0,.375,.75,1.25,1.5)):
            s.keys(start+pulse, notes[[0,1,2,1,3][j]], .075, .41*(-1)**j, muted=True)
            s.bass(start+pulse, root+12, .22, .074)
        s.thump(start, .21)
        s.thump(start+.75, .137)
        s.strike(start+1, .067, .84)
    for when, note in [(0,69),(1.5,76),(2,77),(3.5,74),(5.25,69),(6,62),(6.75,65),
                       (7.5,69),(9.5,76),(10.5,77),(12.5,81),(14.5,79),(16,76),(16.75,69)]:
        s.keys(when,note,.099)
    for hit in (6,6.75,7.5,9.5,10.5,12.5,14.5,16):
        s.thump(hit,.255,1 if hit != 16 else .85,hit in (6,10.5,16))
    s.sweep(5.3,.75,.08,True)
    s.sweep(9.97,.56,.061,True)
    s.sweep(15.35,.67,.056,True)

    def pass_by(at, end, vehicle, curve, level, pan, distant=False):
        t = s.clock(end-at)
        u = t/(end-at)
        rpm = s.contour(u,curve)*(1+.003*s.air(t,6,41))
        road = vehicle == CITY
        exhaust, phase = s.pulse_train(rpm, 8 if vehicle == PASS else 6, vehicle == GP)
        firing = s.TAU * phase
        wave = np.tanh(exhaust*1.2)+.22*np.sin(firing)+.16*np.sin(firing*.5)
        if vehicle == GP:
            wave += .21*np.sin(firing*2)+.11*np.sin(firing*3)
        wave += .16*s.air(t,89,1250) + .08*s.air(t,560,4800)*np.sin(firing)
        wave = s.colour(wave,48,1730 if distant else 6100)
        env = s.envelope(t,.158 if at else .044,.19)
        env *= s.contour(u, [(0,.58),(.4,1),(.83,.84),(1,.53)])
        if at >= 15.8:
            env *= (1-u)**1.33
        wave *= env*level
        s.add(at,wave,s.contour(u,[(0,pan[0]),(1,pan[1])]),.17)
        for k, delay in enumerate((.018,.046,.088) if road else (.015,.057)):
            s.add(at+delay, wave*(.27 if road else .14)*.73**k,(-1)**k*.82)
        for sign in (-1,1):
            tire = s.air(t,142,1790 if road else 3100)
            if vehicle == PASS:
                # Irregular gravel impacts arrive ahead of the picture.
                grit = np.zeros(len(t))
                idx = s.rng.integers(0,len(t),int(len(t)*.0038))
                grit[idx] = s.rng.normal(size=len(idx))
                tail = s.clock(.024)
                kernel = s.air(tail,620,6800)*np.exp(-230*tail)
                tire += .88*s.conv(grit,kernel)[:len(t)]
            s.add(at,env*tire*(.018 if not distant else .009),sign*.74)

    pass_by(0,2.13,CITY,[(0,3630),(.67,6140),(.72,4480),(1,5120)],.27,(-.38,.19))
    pass_by(1.84,4.1,GP,[(0,7960),(.36,11620),(.395,8310),(.89,11210),(1,9120)],.232,(.15,-.28))
    pass_by(1.94,3.83,GP,[(0,9010),(.58,11530),(.64,8260),(1,10020)],.121,(-.6,.53))
    pass_by(3.8,6.16,PASS,[(0,3030),(.45,4280),(.72,3640),(1,4530)],.265,(-.32,.31))
    pass_by(5.91,6.86,CITY,[(0,4820),(1,6290)],.29,(.17,-.1))
    pass_by(6.64,7.62,GP,[(0,10300),(1,11500)],.268,(-.08,.15))
    pass_by(7.38,9.66,PASS,[(0,4280),(.57,5160),(.64,3700),(1,4430)],.285,(.08,.27))
    pass_by(9.36,10.67,CITY,[(0,4520),(1,5950)],.26,(.22,.04))
    for i in range(3):
        pass_by(10.3+i*.09,12.69,GP,[(0,11070-i*357),(.6,7840+i*181),(1,8990+i*310)],
                .094,(-.68+.16*i,.37),True)
    pass_by(12.34,14.67,CITY,[(0,4330),(.49,6150),(.54,4210),(1,5330)],.248,(-.25,.04))
    pass_by(14.33,16.1,GP,[(0,9880),(.65,11140),(1,9260)],.217,(-.17,.27))
    pass_by(15.84,18,PASS,[(0,4790),(.6,3680),(1,3220)],.32,(.12,-.21))
    mix = s.mix[:n]
    for k in range(2):
        t = s.clock(1.81)
        ir = s.air(t,175,4550)*np.exp(-4.1*t)*s.envelope(t,.037,.25)
        mix[:,k] += .4*s.conv(s.send[:n],ir/np.linalg.norm(ir))[:n]
        mix[:,k] = s.colour(mix[:,k],31,16400)
    master = np.tanh(1.48*mix*s.envelope(s.clock(duration),.04,.49)[:,None])
    master *= .78 / np.max(np.abs(master))
    assert np.isfinite(master).all()
    print("Mix RMS dBFS",20*np.log10(s.rms(master)), "Stereo correlation", np.corrcoef(master.T)[0,1])
    return master.astype('<f4').tobytes()


def cut(rushes: Path, shanghai: Path, output: Path) -> None:
    files = (rushes/'city.mp4', shanghai, rushes/'mountain.mp4')
    assert output.resolve() not in (f.resolve() for f in files)
    args = ['ffmpeg','-v','error','-y']
    for source in files:
        args += ['-i',str(source)]
    args += ['-f','f32le','-ar','48000','-ac','2','-i','pipe:0']
    graph = [f'[{src}:v]trim=start_frame={start}:end_frame={end},settb=1/24,setpts=N,setsar=1[v{i}]'
             for i,(src,start,end) in enumerate(CUTS)]
    graph.append(''.join(f'[v{i}]' for i in range(len(CUTS)))+
                 f'concat=n={len(CUTS)}:v=1:a=0,fps=24,fade=out:s={FRAMES-9}:n=8[out]')
    args += ['-filter_complex',';'.join(graph),'-map','[out]','-map','3:a',
             '-map_metadata','-1','-metadata','title=APEX / 三条路 / Three Lines','-metadata','comment='+CREDIT,
             '-c:v','libx264','-crf','16','-threads','6','-preset','fast','-pix_fmt','yuv420p',
             '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv',
             '-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0',
             '-c:a','aac','-b:a','256k','-movflags','+faststart',str(output)]
    sp.run(args, input=soundtrack(), check=True)
    info = json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(output)]))
    video, audio = info['streams']
    assert (int(video['nb_frames']), video['avg_frame_rate'], video['width'], video['height']) == (FRAMES,'24/1',1920,1080)
    assert all(video[key]=='bt709' for key in ['color_space','color_transfer','color_primaries'])
    assert audio['channels']==2 and audio['sample_rate']=='48000'
    assert all(abs(float(stream['duration'])-FRAMES/24)<.02 for stream in (video,audio))
    assert info['format']['tags']['comment']==CREDIT
    sp.run(['ffmpeg','-v','error','-xerror','-i',str(output),'-f','null','-'],check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ['rushes','shanghai','output']:
        parser.add_argument(key,type=Path)
    cut(**vars(parser.parse_args()))
