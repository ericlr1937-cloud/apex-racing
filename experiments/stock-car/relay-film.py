"""APEX / 入巷. Print the two 24 fps takes as a single 12 second tracking shot."""
import argparse
import json
import runpy
import subprocess as sp
from pathlib import Path
from types import SimpleNamespace

import numpy as np


ROOT = Path(__file__).resolve().parent
CREDIT = (
    "APEX / Into the Lane. 1975 Porsche 911 (930) Turbo by Lionsharp Studios "
    "https://sketchfab.com/3d-models/free-1975-porsche-911-930-turbo-8568d9d14a994b9cae59499f0dbed21e "
    "and F1 2025 McLaren MCL39 by shunqi "
    "https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34 "
    "(adapted meshes, wheels, driver, lights, textures and materials), and Brazil 2007 F1 recording "
    "by rfhache https://freesound.org/people/rfhache/sounds/44289/ (excerpt, edited and mixed), "
    "CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . "
    "Shanghai layout TUMFTM racetrack-database (LGPL 3.0), © OpenStreetMap contributors "
    "https://www.openstreetmap.org/copyright . Poly Haven, ambientCG and Robert Ramsay (CC0). "
    "Original alley, photography, score and additional synthetic sound by APEX."
)


def mix() -> bytes:
    s = SimpleNamespace(**runpy.run_path(str(ROOT/'film-score.py')))
    t = s.clock(12)
    n = len(t)

    # Six beats to the post. Sustain the high voice across the edit, resolving
    # the chord much later when the car has gone under the second gallery.
    for at, root, chord in [
        (0, 26, [50,57,64,65]), (2.5, 22, [53,57,62,69]), (5, 29, [53,60,64,69]),
        (7.5, 24, [55,60,62,67]), (10, 26, [57,62,64,69]),
    ]:
        s.pad(at-.32, chord, 2.18, .032)
        s.bass(at, root, 2.4, .078)
        if at != 10:
            for i, delta in enumerate([0, .469, .938, 1.25, 1.875, 2.188]):
                if 3.0 < at + delta < 4.53:
                    continue
                s.keys(at+delta, chord[[0,1,2,3,2,1][i]], .071, .43*(-1)**i, True)
                s.bass(at+delta, root+12, .19, .064)
    for at, note in [(0,69), (1.25,76), (2.1875,77), (3.125,81), (4.375,76), (5,74),
                     (6.25,72), (6.875,69), (7.5,67), (8.75,64), (9.6875,67), (10,69)]:
        s.keys(at, note, .103)
    for at in (0, 1.25, 2.5, 5, 6.25, 7.5, 8.75, 10):
        s.thump(at, .215, 1, at in (0, 10))

    # A short stereo trackside tail sits behind the synthesized close engine.
    raw = sp.check_output(['ffmpeg','-v','error','-ss','0.65','-t','3.24',
                           '-i',str(ROOT/'recordings/44289.mp3'),'-ar',str(s.SR),
                           '-ac','2','-f','f32le','-'])
    ambience = np.frombuffer(raw, dtype='<f4').reshape(-1,2)
    s.mix[:len(ambience)] += ambience * (.046 / max(.001, s.rms(ambience))) * (
        s.envelope(t[:len(ambience)], .06, 1.2)[:,None])

    # The falling race note meets the second harmonic of the flat-six. Wall
    # reflections enter before the upright, while the pit sound is still up.
    for gp in (True, False):
        if gp:
            curve = [(0,9040),(.8,11700),(.88,8850),(1.85,11190),(2.55,9890),
                     (3.12,8320),(3.75,7030),(4.4,6250)]
            gain = [(0,.6),(.72,1),(.81,.54),(.95,.97),(2.2,.93),(3.37,.53),(3.85,.23),(4.22,0)]
            pan = [(0,-.035),(2,.14),(3.75,0)]
        else:
            curve = [(3.1,3120),(3.75,3515),(4.5,3920),(5.52,5410),(5.71,5650),(5.84,4010),
                     (6.92,4840),(7.8,5100),(8.31,5620),(8.59,4860),(9.37,5780),
                     (9.51,4170),(10.52,5420),(11.35,6020),(11.52,4620),(12,4350)]
            gain = [(3.16,0),(3.45,.22),(3.83,.76),(4.54,1),(5.55,.79),(5.73,.37),(5.94,.68),
                    (6.87,.52),(7.6,.71),(8.35,1.06),(8.61,1.21),(9.29,.95),(9.47,.52),
                    (9.62,.81),(10.31,.63),(11.24,.28),(11.68,.18),(12,.07)]
            pan = [(3.1,0),(5,.13),(7,.23),(8.21,.32),(8.73,-.41),(9.72,-.2),(11.9,0)]
        speed = s.contour(t,curve) * (1+.0032*s.air(t,5,41))
        pulse, phase = s.pulse_train(speed,6,gp)
        x = s.TAU*phase
        tone = .83*np.tanh(pulse*1.15) + .17*np.sin(x) + (.08 if gp else .19)*np.sin(x*.5)
        tone += (.17 if gp else .10)*np.sin(2*x) + (.078 if gp else .042)*np.sin(3*x)
        tone += .14*s.air(t,85,1950) + .07*s.air(t,500,4200)*np.sin(x)
        wave = s.colour(tone,39,6200 if gp else 4530)*s.contour(t,gain)*(.254 if gp else .308)
        s.add(0,wave,s.contour(t,pan),.11 if gp else .24)
        if not gp:
            for i, delay in enumerate([.014, .022, .038, .061, .097]):
                s.add(delay, s.colour(wave,90,3200)*.29*.76**i, .84*(-1)**i, .29)

    # An uninterrupted tire bed carries the change in road texture. Two
    # short passes are synchronous with the steel edge and the rear quarter.
    for side in (-1,1):
        tyre = s.air(t,160,2650)*s.contour(t,[(0,.018),(2,.032),(3.74,.022),(4.46,.028),
                                            (6.7,.012),(8.49,.031),(9.81,.018),(12,.001)])
        grit = s.air(t,220,1380) * (.72+.28*s.air(t,26,110))
        cobbles = s.contour(t,[(3.25,0),(4.68,.019),(6.76,.011),(8.4,.02),(10,.014),(12,0)])
        s.add(0,tyre+grit*cobbles,.79*side,.08)
    s.sweep(3.49,.267,.093,True,.73)
    s.sweep(3.684,.311,.067,False,.83)
    s.sweep(8.10,.568,.061,True)
    s.sweep(8.39,.831,.083,False)
    stereo = s.mix[:n]
    for ch in (0,1):
        q = s.clock(1.71)
        impulse = s.air(q,190,4850)*np.exp(-4.9*q)*s.envelope(q,.023,.24)
        stereo[:,ch] += .46*s.conv(s.send[:n],impulse/np.linalg.norm(impulse))[:n]
        stereo[:,ch] = s.colour(stereo[:,ch],32,16900)
    master = np.tanh(1.69*stereo*s.envelope(t,.033,.46)[:,None])
    master *= .79/np.max(np.abs(master))
    assert np.isfinite(master).all()
    print('Stereo RMS dBFS', 20*np.log10(s.rms(master)), 'correlation', np.corrcoef(master.T)[0,1])
    return master.astype('<f4').tobytes()


def finish(rushes: Path, output: Path) -> None:
    args = ['ffmpeg','-v','error','-y']
    for name, frames in [('straight',90), ('lane',198)]:
        source = rushes/(name+'.mp4')
        if source.resolve()==output.resolve():
            raise ValueError('Keep the rushes and output separate')
        track = json.loads(sp.check_output(['ffprobe','-v','error','-of','json','-show_streams',str(source)]))['streams'][0]
        assert (int(track['nb_frames']),track['r_frame_rate'],track['width'],track['height'])==(frames,'24/1',1920,1080)
        args += ['-i',str(source)]
    # The change of set happens in-camera. No crossfade or blended spokes.
    args += ['-f','f32le','-ar','48000','-ac','2','-i','pipe:0',
             '-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0,settb=1/24,setpts=N[out]',
             '-map','[out]','-map','2:a','-map_metadata','-1','-metadata','title=APEX / 入巷 / Into the Lane',
             '-metadata','comment='+CREDIT,'-r','24','-c:v','libx264','-crf','15','-threads','6',
             '-preset','fast','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709',
             '-colorspace','bt709','-color_range','tv',
             '-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0',
             '-c:a','aac','-b:a','256k',
             '-movflags','+faststart',str(output)]
    sp.run(args, input=mix(), check=True)
    info = json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(output)]))
    video, audio = info['streams']
    assert (int(video['nb_frames']), video['avg_frame_rate'], video['width'], video['height']) == (288,'24/1',1920,1080)
    assert all(video[k]=='bt709' for k in ['color_space','color_transfer','color_primaries'])
    assert audio['channels']==2 and audio['sample_rate']=='48000'
    assert all(abs(float(stream['duration'])-12)<.02 for stream in (video,audio))
    assert info['format']['tags']['comment']==CREDIT
    sp.run(['ffmpeg','-v','error','-xerror','-i',str(output),'-f','null','-'],check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('rushes',type=Path)
    parser.add_argument('output',type=Path)
    finish(**vars(parser.parse_args()))
