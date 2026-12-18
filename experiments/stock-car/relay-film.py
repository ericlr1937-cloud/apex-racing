"""APEX / 入巷. Alternate four-take cuts: --passage (回环) and --sunset (穿光)."""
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


def solar_cut(s, t, stereo, cut=15):
    """One rising pressure wave, a two-frame intake, then the track opens up."""
    t = t - (cut - 15)
    # Follow the camera off the gravel, leaving the low note suspended under
    # the cut. The two stereo channels share the same filter and gain curves.
    low = np.column_stack([s.colour(x, 30, 320) for x in stereo.T])
    close = s.contour(t, [(14.43,0),(14.67,.35),(14.81,.91),(14.9,1),(15,1),(15.022,0)])
    stereo += (low - stereo)*close[:,None]
    stereo *= s.contour(t,[(14.58,1),(14.76,.79),(14.91,.077),(14.987,.067),(15.018,1)])[:,None]
    # The exhaust transient and pedal strike line up with the first frame
    # after the cut. Short reflections from the left stand and pit wall.
    q = s.clock(.47)
    drop = np.sin(s.TAU*(56*q + 119*.051*(1-np.exp(-q/.051))))
    gear = s.air(q,490,4800)*np.exp(-95*q) + .79*s.air(q,94,790)*np.exp(-41*q)
    bolt = (.19*gear+.247*np.tanh(drop*1.33)*np.exp(-8.8*q))*s.envelope(q,.001,.04)
    s.add(cut,bolt)
    s.add(cut+.036,bolt*.18,-.82)
    s.add(cut+.059,bolt*.13,.74)


def mix(passage=False, sunset=False) -> bytes:
    s = SimpleNamespace(**runpy.run_path(str(ROOT/'film-score.py')))
    t = s.clock(20 if passage else 12)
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
    if passage:
        for at, root, chord in [
            (12.5, 22, [50,53,57,65]), (15, 29, [53,60,64,69]), (17.5, 26, [50,57,64,69])
        ]:
            s.pad(at-.26,chord,2.48,.043)
            s.bass(at,root,2.35,.086)
        for at, note in [(11.25,69),(11.875,72),(12.5,76),(13.125,77),(13.75,81),(14.375,84),
                         (15,81),(15.938,76),(16.25,77),(16.875,72),(17.5,69),(18.75,76)]:
            s.keys(at,note,.108)
        for at in (10.5,11.875,12.5,13.75,14.375,15,16.25,17.5,18.75):
            s.thump(at,.194,1,at in (10.5,15,18.75))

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
            if passage:
                gain = [(at,g) for at,g in gain if at<10]+[(10.22,.39),(10.51,.16),(10.92,0)]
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
        if passage:
            cobbles *= s.contour(t,[(10,1),(10.69,0)])
        s.add(0,tyre+grit*cobbles,.79*side,.08)
    s.sweep(3.49,.267,.093,True,.73)
    s.sweep(3.684,.311,.067,False,.83)
    s.sweep(8.10,.568,.061,True)
    s.sweep(8.39,.831,.083,False)
    if passage:
        # Lead each picture cut with the next surface. The gravel clicks stay
        # at the back axle, fading into the softer asphalt bed over the edit.
        for side in (-1,1):
            clicks = np.zeros(n)
            hits = s.rng.integers(int(10.1*s.SR),int(15.28*s.SR),750)
            clicks[hits] = s.rng.normal(size=len(hits))
            q = s.clock(.028)
            grit = s.conv(clicks,s.air(q,700,6700)*np.exp(-238*q))[:n]
            gravel = (grit*.022+s.air(t,160,2400)*.014)*s.contour(t,[
                (10.1,0),(10.65,.42),(11.9,.56),(13.2,.81),(14.73,1.52),(15.2,0)])
            asphalt = s.air(t,225,2700)*s.contour(t,[(14.82,0),(15.33,.023),(17.65,.019),(19.91,0)])
            s.add(0,gravel+asphalt,side*.72,.14)
        for road, curve, level, pan in [
            (True,[(10,3890),(11.05,4670),(11.65,5430),(11.79,3770),(12.95,5180),
                   (13.33,5580),(13.45,4280),(14.73,4680),(15.42,3910)],
             [(10,0),(10.47,.37),(11.81,.51),(12.73,.78),(13.38,.99),(14.74,.72),(15.33,0)],
             [(10.2,0),(11.7,.11),(12.8,-.15),(14.2,.19),(15,0)]),
            (False,[(14.47,7710),(15.17,8680),(16.16,11740),(16.25,8710),(16.83,11910),
                    (16.91,9340),(17.65,11690),(17.72,9910),(18.82,11400),(19.03,9990),(20,11130)],
             [(14.47,0),(14.94,.41),(15.4,.91),(16.11,1.07),(16.23,.51),(16.41,1),
              (16.92,.64),(17.09,.92),(17.72,.57),(17.88,.72),(18.67,.45),(19.39,.25),(20,.016)],
             [(15,0),(16.27,.16),(17.75,-.12),(18.77,0),(19.96,.13)])
        ]:
            if sunset:
                if road:
                    level = [(a,g) for a,g in level if a<14]+[(14.31,.83),(14.66,.48),(14.94,0)]
                else:
                    curve = [(14.47,10830),(14.93,11830),(15.018,9380),(15.62,11250),
                             (15.82,11760),(15.91,9020),(16.64,11720),(16.72,9410),
                             (17.51,11690),(17.61,9800),(18.82,11400),(19.03,9990),(20,11130)]
                    level = [(14.61,0),(14.91,.065),(15,.26),(15.047,.95),(15.78,1.11),
                             (15.9,.57),(16.07,1.02),(16.55,1.13),(16.72,.58),(16.87,.99),
                             (17.49,.9),(17.61,.52),(17.79,.85),(18.62,.38),(19.28,.22),(20,.016)]
                    pan = [(15,0),(15.64,-.04),(16.56,.27),(17.64,-.1),(18.73,0),(20,0)]
            rpm=s.contour(t,curve)*(1+.003*s.air(t,5,44))
            pulse, phase=s.pulse_train(rpm,8 if road else 6,not road)
            angle=s.TAU*phase
            throat=.85*np.tanh(pulse*1.19)+.18*np.sin(angle)+(.21 if road else .068)*np.sin(angle*.5)
            throat+=(.055 if road else .206)*np.sin(2*angle)+.126*s.air(t,85,1780)
            signal=s.colour(throat,39,3880 if road else 6350)*s.contour(t,level)*(.324 if road else .274)
            s.add(0,signal,s.contour(t,pan),.186)
            for side in (-1,1):
                s.add(.062+side*.021,s.colour(signal,140,2300)*.126,side*.88,.28)
        s.sweep(9.64,.96,.059,True)
        if sunset:
            s.sweep(14.07,.81,.109,True,1.3)
            s.sweep(15.01,.91,.085,False,1.36)
            s.sweep(16.36,.71,.051,False)
        else:
            s.sweep(14.62,.45,.061,True)
        s.sweep(17.49,1.1,.056,False)
    stereo = s.mix[:n]
    for ch in (0,1):
        q = s.clock(1.71)
        impulse = s.air(q,190,4850)*np.exp(-4.9*q)*s.envelope(q,.023,.24)
        stereo[:,ch] += .46*s.conv(s.send[:n],impulse/np.linalg.norm(impulse))[:n]
        stereo[:,ch] = s.colour(stereo[:,ch],32,16900)
    if sunset:
        solar_cut(s,t,stereo)
    master = np.tanh(1.69*stereo*s.envelope(t,.033,.46)[:,None])
    master *= .79/np.max(np.abs(master))
    assert np.isfinite(master).all()
    print('Stereo RMS dBFS', 20*np.log10(s.rms(master)), 'correlation', np.corrcoef(master.T)[0,1])
    return master.astype('<f4').tobytes()


def finish(rushes: Path, output: Path, passage: bool=False, sunset: bool=False) -> None:
    passage = passage or sunset
    takes = [('pit',90),('arcade',162),('ridge',108),('flyby',120)] if passage else [('straight',90),('lane',198)]
    title='APEX / 回环 / Full Circle' if passage else 'APEX / 入巷 / Into the Lane'
    if sunset:
        takes = takes[:2]+[('summit',108),('slipstream',120)]
        title = 'APEX / 穿光 / Through the Sun'
    credit=CREDIT
    if passage:
        credit=credit.replace('Into the Lane',title.split(' / ')[-1])+' Leszkikrov 4X4 by clarabox and CryHam (CC0), adapted by APEX.'
    encode(rushes,output,takes,title,credit,lambda: mix(passage,sunset))


def encode(rushes, output, takes, title, credit, soundtrack, fade=0):
    args = ['ffmpeg','-v','error','-y']
    total=sum(frames for _,frames in takes)
    for name, frames in takes:
        source = rushes/(name+'.mp4')
        if source.resolve()==output.resolve():
            raise ValueError('Keep the rushes and output separate')
        track = json.loads(sp.check_output(['ffprobe','-v','error','-of','json','-show_streams',str(source)]))['streams'][0]
        assert (int(track['nb_frames']),track['r_frame_rate'],track['width'],track['height'])==(frames,'24/1',1920,1080)
        args += ['-i',str(source)]
    # The change of set happens in-camera. No crossfade or blended spokes.
    count=len(takes)
    clips=''.join(f'[{i}:v]' for i in range(count))
    tail=f',fade=t=out:start_frame={total-fade-1}:nb_frames={fade}' if fade else ''
    args += ['-f','f32le','-ar','48000','-ac','2','-i','pipe:0',
             '-filter_complex',clips+f'concat=n={count}:v=1:a=0,settb=1/24,setpts=N{tail}[out]',
             '-map','[out]','-map',f'{count}:a','-map_metadata','-1','-metadata','title='+title,
             '-metadata','comment='+credit,'-r','24','-c:v','libx264','-crf','15','-threads','6',
             '-preset','fast','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709',
             '-colorspace','bt709','-color_range','tv',
             '-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0',
             '-c:a','aac','-b:a','256k',
             '-movflags','+faststart',str(output)]
    sp.run(args, input=soundtrack(), check=True)
    info = json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(output)]))
    video, audio = info['streams']
    assert (int(video['nb_frames']), video['avg_frame_rate'], video['width'], video['height']) == (total,'24/1',1920,1080)
    assert all(video[k]=='bt709' for k in ['color_space','color_transfer','color_primaries'])
    assert audio['channels']==2 and audio['sample_rate']=='48000'
    assert all(abs(float(stream['duration'])-total/24)<.02 for stream in (video,audio))
    assert info['format']['tags']['comment']==credit
    sp.run(['ffmpeg','-v','error','-xerror','-i',str(output),'-f','null','-'],check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('rushes',type=Path)
    parser.add_argument('output',type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--passage',action='store_true')
    mode.add_argument('--sunset',action='store_true')
    finish(**vars(parser.parse_args()))
