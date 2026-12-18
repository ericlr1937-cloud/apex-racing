#!/usr/bin/env python3
"""APEX / Last Frame. Run python3 last-frame-sound.py OUTPUT_DIR [--deliver REVIEW_DIR].

Renders score.wav and air.wav, each 432 frames at 24 fps, 48 kHz stereo PCM.
Requires NumPy and ffmpeg. No downloads. The internal synth is sound design,
not recorded vehicle telemetry. Sources and CC0 notes in recordings/crosswind.md.
"""
import argparse
import json
from pathlib import Path
import runpy
import shutil
import subprocess
from types import SimpleNamespace
import wave

import numpy as np


ROOT = Path(__file__).resolve().parent
CREDIT = (
    'Last Frame, original music and synthesized effects by APEX. '
    'CC0 crowd excerpts, filtered and mixed: HowardV, small crowd cheering, '
    'https://freesound.org/people/HowardV/sounds/264377/ and '
    'Shane Vincent (ShangusBurger), GameSoundCon 2024 crowd, '
    'https://freesound.org/people/ShangusBurger/sounds/763932/'
)
fx = SimpleNamespace(**runpy.run_path(str(ROOT / 'crosswind-sound.py')))
s = SimpleNamespace(**runpy.run_path(str(ROOT / 'film-score.py')))
T = s.clock(18)
s.mix.resize((len(T), 2), refcheck=False)
s.send.resize(len(T), refcheck=False)


def stem(build, room=.32):
    s.mix.fill(0)
    s.send.fill(0)
    build()
    for channel in (0, 1):
        t = s.clock(1.86)
        impulse = s.air(t, 170, 4240)*np.exp(-4.08*t)*s.envelope(t, .029, .24)
        tail = s.conv(s.send, impulse/np.linalg.norm(impulse))[:len(T)]
        s.mix[:,channel] += room*tail
    return s.mix.copy()


def tick(at, freq, strength, pan=0, sustain=.011, room=.07):
    # Resonances in the camera body, lens detents, and metal paddle.
    t = s.clock(8*sustain)
    a = s.TAU*freq*t
    body = (.64*np.sin(a) + .37*np.sin(2.45*a) + .28*np.sin(3.73*a))*np.exp(-t/sustain)
    edge = (.6*s.air(t, 460, 2600) + .63*s.air(t, 3140, 9600))*np.exp(-3*t/sustain)
    s.add(at, strength*(body+edge)*s.envelope(t, .00036, sustain), pan, room)


def shutter():
    # The curtain opens on frame 318. Its rebound and spring have a much
    # lower pitch and level, all in a single 155 ms mechanical event.
    tick(13.25, 427, .49, -.04, .012)
    tick(13.254, 1550, .198, .13, .008)
    tick(13.281, 684, .138, .03, .007)
    tick(13.327, 268, .308, -.07, .015)
    t = s.clock(.155)
    spring = s.air(t, 1730, 7210) + .7*s.air(t, 290, 900)
    s.add(13.253, spring*.065*s.envelope(t, .029, .101), .08)


def operator():
    # A ratcheted thumb dial, then the shorter travel of autofocus.
    for i, at in enumerate((.46, .536, .599, .655, .708, .781, 1.43, 1.52, 11.428, 11.524)):
        tick(at, (685, 737, 708)[i%3], .124 if i in (0, 5, 7, 9) else .087, .28, .008)
    for at, seconds in ((.34, .62), (1.29, .36), (11.24, .47), (14.6, .43)):
        t = s.clock(seconds)
        hand = s.air(t, 152, 490) + .51*s.air(t, 1290, 6100)
        s.add(at, hand*.024*s.envelope(t, .117, .23), .25)
    t = s.clock(.37)
    motor = np.sin(s.TAU*np.cumsum(s.contour(t, [(0, 430), (.07, 690), (.33, 360)]))/s.SR)
    s.add(11.455, .019*(motor+.71*s.air(t, 980, 4820))*s.envelope(t, .046, .051), .1)
    t = s.clock(.09)
    s.add(11.938, .083*np.sin(1952*s.TAU*t)*s.envelope(t, .0037, .046), 0, .26)
    # Hold the breath through final framing. Release as we lower the camera.
    for at, length, attack, level in ((11.75, .84, .42, .041), (14.63, 1.17, .19, .029)):
        t = s.clock(length)
        breath = s.air(t, 490, 1020)+.67*s.air(t, 1580, 1990)+.46*s.air(t, 3140, 6500)
        s.add(at, level*breath*s.envelope(t, attack, length-attack)*(1+.082*s.air(t, 3, 32)), 0, .06)


def gull(at, length, freq, level, pan):
    t = s.clock(length)
    lift = s.contour(t/length, [(0,.74), (.12,1.02), (.19,1.04), (.4,.92), (.83,.76), (1,.61)])
    phi = s.TAU*freq*np.cumsum(lift*(1+.011*s.air(t, 4, 87)))/s.SR
    call = np.sin(phi)+.51*np.sin(2*phi)+.34*np.sin(3*phi)+.19*s.air(t, 994, 3680)
    s.add(at, level*call*s.envelope(t, .068, length*.77), pan, .76)


def shore():
    level = s.contour(T, [(0,1), (2.24,.72), (2.32,1.08), (4.41,.74), (4.51,.09),
                          (7.44,.05), (7.55,1), (9.21,.89), (9.32,.26), (11.25,.52),
                          (11.84,.19), (13,.12), (14.46,.87), (14.66,1.22), (17.82,.89)])
    for side in (-1, 1):
        wave_phase = T*(.32+.03*side)+.061*s.air(T, .16, .65)
        tide = (.5+.5*np.sin(s.TAU*wave_phase))**2
        wind = s.air(T, 83, 420)*(.92+.18*s.air(T, .2, 1.17))
        foam = s.air(T, 645, 3340)+.42*s.air(T, 3210, 7680)
        s.add(0, (.021*wind+(.006+.015*tide)*foam)*level, .87*side)
    for call in ((.103,.64,1090,.028,-.55), (.97,.34,1167,.021,-.34),
                 (2.53,.72,960,.014,.74), (7.61,.43,1260,.051,-.35),
                 (7.86,.55,981,.045,.69), (8.13,.41,1256,.033,-.68),
                 (8.94,.38,992,.017,.93), (15.63,.62,1090,.025,.63),
                 (16.45,.42,1167,.022,.56)):
        gull(*call)
    # Short groups of paired wing strokes. The much finer leaf transients
    # start at the wake of each pass and scatter across the microphone.
    for onset, side in ((7.54,-1), (7.69,1), (7.76,-1)):
        for i in range(6):
            t = s.clock(.135)
            wing = s.air(t, 164, 838)+.74*s.air(t, 1390, 5780)
            s.add(onset+i*.185, .054*wing*s.envelope(t,.032,.102)*.83**i, side*(.32+.113*i))
    for i in range(92):
        t = s.clock(s.rng.uniform(.017,.094))
        leaf = s.air(t, 1820, 9160)*s.envelope(t,.006,.066)
        s.add(s.rng.uniform(8.45,9.32), leaf*s.rng.uniform(.009,.032), s.rng.uniform(-1,1))
    for at, name, offset, pan, curve in (
            (2.36,264377,1,-.54,[(0,0),(.58,.009),(1.87,.016),(2.19,0)]),
            (7.54,264377,9.2,.61,[(0,0),(.56,.014),(1.57,.046),(2.12,0)]),
            (13.49,763932,2.12,-.38,[(0,0),(.42,.048),(.88,.036),(1.74,.016),(3.46,0)])):
        t = s.clock(curve[-1][0])
        crowd = fx.field(s,name,offset,t.size/s.SR,292,3800)
        s.add(at, crowd*s.contour(t,curve),pan,.41)


def engines():
    # Camera changes between roadside, chase car and cabin. Both cars pass
    # the first microphone separately. At the second they are almost level.
    t = T
    x = t-2
    roadside = s.contour(t, [(7.42,0),(7.54,1),(9.21,1),(9.32,0)])
    photo = s.contour(t, [(11.18,0),(11.3,1)])
    stationary = roadside+photo
    cabin = s.contour(t, [(4.41,0),(4.52,1),(7.44,1),(7.52,0)])
    for bmw in (False,True):
        d = 32+22*x+.63*x*x
        speed = 22+1.26*x
        if bmw:
            d += 2.95*(t-13.25)+.115*(t-13.25)**2+.44*np.minimum(t-6.8,0)
            speed += 2.95+.23*(t-13.25)+.44*s.contour(t,[(6.75,1),(6.9,0)])
            # The 2->3 shift drops 7200 to 5000 rpm in 150 ms.
            rpm = speed*s.contour(t,[(6.75,7200/29.88),(6.9,5000/29.6635)])
            torque = s.contour(t,[(6.745,1),(6.765,.105),(6.852,.17),(6.9,.81),(6.978,1)])
            close = s.contour(t,[(0,.009),(2.24,.018),(2.43,.054),(4.42,.072),
                                 (4.61,.168),(6.25,.203),(6.72,.157),(7.11,.197),
                                 (9.25,.149),(11.25,.167)])
            bearing = .12-.26*cabin
        else:
            rpm = speed*s.contour(t, [(9.92,251),(10.012,196)])
            torque = s.contour(t, [(9.91,1),(9.939,.24),(10,.36),(10.034,1)])
            close = s.contour(t,[(0,.007),(2.24,.014),(2.38,.041),(4.43,.079),
                                 (4.56,.032),(6.25,.048),(6.71,.022),(7.3,.045),
                                 (9.25,.105),(11.15,.153)])
            bearing = -.48+.84*cabin
        # Switch fixed microphone locations only when the chase mic is
        # fully in charge. A moving interpolation would fake a third pass.
        gap = d-np.where(t<10,200,365)
        radius = np.hypot(gap, 5.7 if bmw else 8.8)
        doppler = 343/(343+speed*gap/radius)
        pan = (1-stationary)*bearing+(photo-roadside)*.87*gap/radius
        level = (1-stationary)*close+stationary*(1.77 if bmw else 1.99)/radius
        level *= s.contour(t, [(4.71,1),(5.46,.81),(6.13,1),(7.21,1),(7.74,.86),
                               (8.43,1),(9.03,1),(9.38,.89),(10.62,1),(11.24,1),
                               (11.56,.54),(11.9,.21),(12.49,.13),
                               (12.72,.78),(13.16,1),(14.52,.86),(15,.53),(18,.23)])
        base = fx.engine(s,t,rpm*(1+stationary*(doppler-1)),level*torque,pan,
                         'M4' if bmw else '458',())
        # Short low-mid cabin reflections. Air blast and tyre scrub keep
        # moving through the torque interruption.
        wall = s.colour(base,125,1980)
        s.add(.0063,wall*cabin*.27,.82)
        s.add(.0121,wall*cabin*.22,-.74)
        s.add(.053,wall*(1-cabin)*.22,-pan*.69,.24)
        air = s.air(t,52,440) + .46*s.air(t,897,5120)
        s.add(0, air*level*(.31+.48*stationary),pan*.83,.12)
    tick(6.75,774,.41,.37,.015)
    tick(6.823,918,.172,.37,.008)
    fx.change(s,6.753,.108,.2,True)
    s.thump(6.886,.17,1.37)
    fx.change(s,9.93,.083,-.44,False)


def score():
    # A rubbed bass and struck strings. Three + three + two subdivisions in
    # each 54-frame bar. The camera dial becomes the syncopated top line.
    beat = 2.25/8
    def wire(at,note,vel,pan,length=1.2):
        t = s.clock(length)
        phi = s.TAU*s.hz(note)*t+.095*(1-np.exp(-34*t))
        string = np.zeros_like(t)
        for n,a in ((1,1), (2,.53), (3,.19), (4,.26), (6,.084), (9,.062)):
            partial = phi*n*(1+.00026*n*n)
            string += a*(np.sin(partial)+.43*np.sin(partial*1.0027))*np.exp(-(1.5+n*.64)*t)
        string += .43*s.air(t,780,4550)*np.exp(-93*t)
        s.add(at,vel*string*s.envelope(t,.0039,.23),pan,.64)
    chords = ((38,57,64,65), (34,53,60,62), (31,50,57,58), (33,52,59,62))
    for bar,(root,a,b,c) in enumerate(chords):
        start = 2.25*(bar+1)
        if bar==2:
            start += .5625
        s.bass(start,root,1.33,.133)
        s.bass(start+beat*3,root+12,.38,.084)
        s.pad(start-.48,(root+12,a,b),1.59,.043)
        for i,note,strength,pan in ((0,c,.105,.23),(2,b,.057,-.34),(3,a,.096,-.2),
                                    (5,b,.061,.49),(6,c,.073,.08)):
            if bar==2 and i>=5:
                continue
            wire(start+beat*i+s.rng.uniform(-.009,.011),note,strength,pan)
        for i in ((0,3,6) if bar!=2 else (0,3)):
            s.thump(start+beat*i,.133 if not i else .096,1.26 if i!=3 else 1.54)
        for i in (1,2.5,4,4.5):
            s.strike(start+beat*i,.032,1.24+i*.084,(-.6 if i<3 else .5),True)
    wire(1.4,69,.075,.3)
    wire(1.82,64,.061,-.35)
    s.pad(13.93,(50,57,64,66),2.47,.041)
    s.bass(14.53,38,2.37,.108)
    for at,note,level,pan in ((14.54,66,.107,.28),(15.39,64,.07,-.23),
                              (15.95,57,.073,-.41),(16.22,69,.062,.18)):
        wire(at,note,level,pan,1.97)


def write(path, raw):
    filtered = np.column_stack([s.colour(ch,31,16700) for ch in raw.T])
    out = np.tanh(1.43*filtered*s.envelope(T,.084,.92)[:,None])
    out *= .77/np.max(np.abs(out))
    assert out.shape == (864000,2) and np.isfinite(out).all()
    print(path.name, 'rms dBFS', round(20*np.log10(s.rms(out)),2),
          'correlation',round(np.corrcoef(out.T)[0,1],3))
    with wave.open(str(path),'wb') as f:
        f.setparams((2,3,s.SR,len(T),'NONE','PCM'))
        samples = np.rint(8388607*out).astype('<i4')
        f.writeframes(samples.view('u1').reshape(-1,4)[:,:3].tobytes())


def render(root):
    root.mkdir(parents=True,exist_ok=True)
    cars = stem(engines)
    coast = stem(shore)
    human = stem(operator)
    click = stem(shutter,.14)
    music = stem(score,.57)
    # Blackout is a cut in perspective. Silence everything but the dry
    # shutter, including all reflection tails, before returning to the kerb.
    gate = s.contour(T,[(13.18,1),(13.247,0),(13.5,0),(13.537,1)])[:,None]
    rests = s.contour(T,[(6.47,1),(6.69,.06),(6.98,.06),(7.34,1),
                         (10.98,1),(11.39,0),(13.91,0),(14.64,1)])[:,None]
    write(root/'air.wav',(.83*cars+1.25*coast+human)*gate+click)
    write(root/'score.wav',(.682*cars+coast+human)*gate+.91*music*rests+click)


def credits(title, sound):
    """The two Quays films share these cars and backgrounds."""
    return (
        'APEX / '+title+'. Fictional scene. BMW M4 CSL 2023 by Black Snow (AshishB2000) '
        'https://sketchfab.com/models/26d05968e63b4fc28205cbb9abb0ea41 and '
        'Ferrari 458 Italia by vicent091036 https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6 '
        'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . '
        'APEX adapted paint, wheels, drivers, instruments, paddles, lighting and motion. '
        'CC0 environment sources include Poly Haven, ambientCG and Robert Ramsay. ' + sound
    )


def deliver(root, out):
    """Pair either mix with identical encoded picture and check every stream."""
    out.mkdir(parents=True,exist_ok=True)
    stem = 'APEX-Last-Frame'
    note = credits('Last Frame', CREDIT)
    for mix,label in [('score','Original score'),('air','Trackside sound')]:
        movie = out/(stem+('-Air' if mix=='air' else '')+'.mp4')
        subprocess.run(['ffmpeg','-v','error','-y','-i',root/'lastFrame.mp4','-i',root/(mix+'.wav'),
                        '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','256k',
                        '-metadata','comment='+note,'-metadata','title=APEX / Last Frame — '+label,
                        '-metadata:s:a:0','handler_name='+label,'-movflags','+faststart',movie],check=True)
        streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames',
                         '-show_streams','-of','json',movie]))['streams']
        v,a=streams
        assert [v[k] for k in ('width','height','r_frame_rate','nb_read_frames','color_space')]==[
            1920,1080,'24/1','432','bt709']
        assert (a['sample_rate'],a['channels'])==('48000',2)
        assert all(abs(float(track['duration'])-18)<.001 for track in streams)
        subprocess.run(['ffmpeg','-v','error','-xerror','-i',movie,'-f','null','-'],check=True)
        print('Verified',movie)
    shutil.copyfile(root/'100-0471.jpg',out/(stem+'-0471.jpg'))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--deliver',type=Path)
    args=parser.parse_args()
    render(args.output)
    if args.deliver:
        deliver(args.output,args.deliver)
