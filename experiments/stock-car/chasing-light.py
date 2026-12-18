"""APEX / 逐光. Mix and assemble the 72-second film from crosscut.cjs render chasing."""
import argparse
import json
from pathlib import Path
import runpy
import subprocess as sp
from types import SimpleNamespace

import numpy as np


ROOT = Path(__file__).resolve().parent
relay = SimpleNamespace(**runpy.run_path(str(ROOT / 'relay-film.py')))
reel = json.loads((ROOT / 'chasing-light.json').read_text())
duration = reel['lights']['end'] / 24
sun = reel['flare']['cuts'][0] / 24


def music(s):
    # D minor. The same three notes appear above the start, then broaden
    # into half time on the water. Leave the last half bar to the engines.
    chords = {
        26: [50, 57, 64, 65], 22: [53, 57, 62, 69], 29: [53, 60, 64, 69],
        24: [55, 60, 62, 67], 19: [50, 55, 58, 65], 21: [52, 57, 61, 64],
    }
    s.pad(-.85, [45, 50, 57, 64], 4.94, .031)
    s.bass(0, 26, 4.35, .074)
    for i in range(5):
        s.strike(.50+i, .082, .82+i*.074, .36*(-1)**i, True)
        s.thump(.50+i, .14, 1.12-i*.07)
    # Short bars at the wheel wipe, the headlamp and the handover to gravel.
    for start, end, progression, pulse in [
        (5.5, 14.25, [26,22,29,24], .8), (14.25, 20.5, [26,22,19], .73),
        (20.5, 24.5, [29,24], .96), (24.5, 31.5, [22,29,26], .33),
        (31.5, 36, [19,21], .66), (36, 44, [26,26,22,24], 1),
        (44, 52.5, [19,22,29,21], .71), (52.5, 60.5, [26,22,29,24], 1.),
        (60.5, 65.5, [19,22], .88), (65.5, 69.5, [29,24], .98),
        (69.5, 72, [26], 0),
    ]:
        for i, root in enumerate(progression):
            at = start+2*i
            length = end-at if i == len(progression)-1 else 2
            chord = chords[root]
            s.pad(at-.32, chord, length-.18, .036 if pulse > .4 else .046)
            s.bass(at, root, length-.08, .086)
            s.thump(at, .177 if i else .231, 1, i == 0)
            if not pulse:
                continue
            for j, off in enumerate([0,.375,.75,1,1.375,1.75,2,2.375,2.75]):
                beat = at + off
                if off >= length or 50.3 < beat < sun or 13.44 < beat < 14.25:
                    continue
                s.keys(beat, chord[[0,1,2,3,2,1][j%6]], .084*pulse, .39*(-1)**j, True)
                s.bass(beat, root + 12, .155, .067*pulse)
                if j % 6 in (2, 4):
                    s.thump(beat, .143*pulse, 1.12)
                if j % 6 == 3:
                    s.strike(beat, .099*pulse, .87, -.13)
                if pulse > .7:
                    s.strike(beat+.124, .046*pulse, 1.06, .57*(-1)**j, True)
    for at, pitches, step in [
        (.5,[69,76,77],1), (6.5,[69,76,77,81,79,76,74],.75),
        (14.25,[69,76,77,81,76,74],1), (20.5,[72,76,81,79],.75),
        (24.5,[77,76,72,69,74],1.5), (32,[67,74,77,76],1.),
        (36,[69,76,77,81,76,74,72,69],.875), (44,[67,69,77,76,72,76,81],1),
        (sun,[69,76,77,81,84,81,79,76,74,72],.75), (60.5,[67,74,77,81,76],1),
        (65.5,[72,76,81,79,76],.75), (69.5,[74],1),
    ]:
        for j, note in enumerate(pitches):
            s.keys(at+j*step, note, .106, .11*(-1)**j)


def recording(s, name, at, offset, seconds, levels):
    raw = sp.check_output(['ffmpeg','-v','error','-ss',str(offset),'-i',
                           str(ROOT/'recordings'/f'{name}.mp3'),'-t',str(seconds),
                           '-ar',str(s.SR),'-ac','2','-f','f32le','-'])
    wave = np.frombuffer(raw, dtype='<f4').reshape(-1,2)
    t = s.clock(seconds)
    assert len(wave) == len(t)
    pos = round(at*s.SR)
    gain = s.contour(t,levels) * s.envelope(t,.086,.28)
    s.mix[pos:pos+len(t)] += wave * (gain / s.rms(wave))[:,None]


def motor(s, start, t, rpm, level, pan, kind, trackside=False):
    gp = kind == 'gp'
    rpm *= 1+.0037*s.air(t,5,43)+.0018*np.sin(74*t)
    pulse, phase = s.pulse_train(rpm, 8 if kind == 'trail' else 6, gp)
    a = s.TAU*phase
    x = .84*np.tanh(1.26*pulse) + .21*np.sin(a) + (.097 if gp else .21)*np.sin(.5*a)
    x += (.19 if gp else .083)*np.sin(2*a) + .065*np.sin(3*a) + .11*s.air(t,91,531)
    x += .144*s.air(t,142,2770)*(1+.52*np.sin(a))
    dry = s.colour(x,39,6740 if gp else 3960)*level*s.envelope(t,.021,.076)
    if gp and not trackside:
        cabin = s.contour(start+t,[(7.95,0),(8.035,1),(10.46,1),(10.55,0),
                                   (63.45,0),(63.535,1),(65.43,1),(65.5,0)])
        dry += cabin*(s.colour(dry,58,1460)-dry+.14*np.sin(a/3)*level*s.envelope(t,.04,.08))
    s.add(start,dry,pan,.125 if gp else .21)
    walls = s.colour(dry,104,3100)
    delays = [.014,.022,.038,.061,.097] if kind == 'alley' else [.042,.076,.129]
    for i, delay in enumerate(delays):
        s.add(start+delay, walls*(.27 if kind=='alley' else .168)*.76**i, .86*(-1)**i, .24)


def pack(s, cues, touring=False):
    # Source 60051 breaks at 93.8 s. Align that transient to first motion,
    # after the driver's reaction. 44289 carries two different trackside beds.
    recording(s,60051,cues.bite-5,88.8,13,[(0,.015),(4.77,.052),(4.93,.011),
                                         (5.26,.094),(7.2,.081),(8.2,.028),(12.9,0)])
    recording(s,44289,52.49,.65,6.9,[(0,.035),(.72,.072),(3.4,.049),(5,.021),(6.9,.059)])
    recording(s,44289,59.04,7.56,6,[(0,.05),(1,.065),(3,.026),(5.9,.014)])
    recording(s,60051,65.47,102.7,6.5,[(0,.017),(2.6,.04),(3.15,.083),(4,.05),(6.45,0)])
    for run in cues.runs:
        start = run['start']
        t = s.clock(run['end']-start)
        seconds = start+t
        for i, notes in enumerate(run['notes']):
            times = np.arange(len(notes))/cues.hz
            speed, load = np.array(notes).T
            rpm = np.interp(t,times,speed)*(1+.013*np.sin(5.61*i))
            gain = np.interp(t,times,load)*.001
            pan = (-1)**i * (.32+.09*i)
            if start == 0:
                vol = .22/(1+.53*i)
                gain *= vol*s.contour(t,[(0,.3),(3.46,.48),(3.52,1.02),(4.48,.97),(4.55,.61),
                    (5.48,.29),(5.72,.99),(7.98,.89),(8.05,.28),(10.48,.28),(10.6,1),(13.78,.76),(14.25,.25)])
                if i == 2:
                    gain += s.contour(t,[(7.95,0),(8.04,.226),(10.43,.226),(10.52,0)])
                    pan = .01
            elif start == sun:
                gain *= s.contour(t,[(0,.9),(.4,1),(3.1,.86),(4.8,.55),(5.03,.24),
                                    (7.15,.52),(7.29,1),(8.94,.94),(9.04,.43),(10.96,.49),(11.04,.31)])
                gain *= .237 if i == 0 else .142 if i == 5 else .057
                if i == (5 if touring else 3):
                    close = .205 if touring else .24
                    gain += s.contour(t,[(10.96,0),(11.045,close),(12.92,close),(13,.11)])
                    pan = 0
            else:
                # The elevated last camera is fixed over the straight. Front
                # pair first, the other cars trailing by their own distances.
                passby = [3.06,3.32,3.47,3.58,3.69,3.13] if touring else [2.95,3.25,3.38,3.49,3.61,3.01]
                delta = (t-passby[i])/.146
                movement = delta/np.hypot(1,delta)
                distant = s.contour(t,[(2.88,0),(2.96,1)] if touring else [(2.43,0),(2.52,1)])
                rpm /= 1+.174*movement*distant
                gain *= ((1-distant)*(.209 if i in (0,5) else .046)
                         +distant*(.219 if i in (0,5) else .098)*(1+delta**2)**(-.36))
                pan = pan*(1-distant)-.77*movement*distant
            motor(s,start,t,rpm,gain,pan,'gp',touring and start==sun)


def roads(s):
    # The incoming engine is already present before each visual handover.
    for kind, curve in [
        ('alley', [(13.6,3200,0,0),(14.3,3530,.191,.07),(15.55,4680,.238,.28),
                   (16.62,5850,.28,.14),(16.77,4190,.129,.05),(17.44,4760,.205,0),
                   (18.35,5420,.265,-.29),(19.37,4550,.22,-.16),(20.61,5770,0,0)]),
        ('coast', [(20.14,5310,0,0),(20.48,5760,.214,0),(21.32,6410,.252,-.33),
                   (21.46,4550,.122,-.2),(22.36,5440,.315,.13),(23.97,6220,.239,.15),
                   (24.12,4960,.139,-.14),(25.42,5650,.26,-.35),(26.92,6490,.29,-.42),
                   (27.11,4530,.071,.16),(28.85,5330,.056,0),(29.06,5360,.208,.28),
                   (30.18,6080,.245,.11),(31.19,5140,.19,-.13),(31.65,4480,0,0)]),
        ('alley', [(31.04,3860,0,0),(31.65,4910,.201,.16),(32.92,5530,.257,.25),
                   (33.47,5970,.271,.32),(33.99,4660,.319,-.44),(34.98,5650,.17,-.12),
                   (35.42,4120,.096,.02),(36.33,5710,0,0)]),
        ('trail', [(35.44,2470,0,0),(36.15,3520,.148,0),(37.86,4990,.236,.18),
                   (38.68,5450,.277,.37),(38.87,3740,.14,.25),(39.44,3980,.299,.11),
                   (40.72,4520,.236,-.15),(41.04,3950,.189,-.26),(43.37,5720,.29,.29),
                   (43.56,4200,.084,.31),(45.45,5370,.076,-.32),(45.57,5190,.228,0),
                   (46.72,5890,.239,0),(46.9,4070,.111,0),(47.97,4970,.251,.07),
                   (49.47,6110,.262,.38),(49.68,4760,.121,.12),(50.92,5830,.269,-.18),
                   (51.49,5460,.216,0),(52.48,6120,0,0)]),
    ]:
        start = curve[0][0]
        t = s.clock(curve[-1][0]-start)
        times, *controls = np.array(curve).T
        motor(s,start,t,*(np.interp(start+t,times,c) for c in controls),kind)
    for side in [-1,1]:
        t = s.clock(duration)
        road = s.contour(t,[(0,.002),(5.53,.006),(6.34,.024),(12,.027),(14.24,.011),
                            (15.78,.026),(20,.021),(22,.03),(24.6,.018),(27,.01),(29,.019),
                            (33.75,.032),(36,.013),(39,.027),(43.6,.011),(45.5,.019),(51.95,.006),
                            (52.51,.027),(60,.02),(63.48,.011),(63.58,.027),(68,.034),(71.59,0)])
        s.add(0,road*(s.air(t,118,1490)+.34*s.air(t,910,4770)),.84*side,.16)
        t = s.clock(17.1)
        clicks = np.zeros(len(t))
        clicks[s.rng.integers(0,len(t),4980)] = s.rng.normal(size=4980)
        q = s.clock(.012)
        gravel = s.conv(clicks,s.air(q,730,7250)*np.exp(-620*q))[:len(t)]
        gain = s.contour(t,[(0,0),(.84,.012),(3.33,.034),(5.57,.016),(8.08,.008),(11.8,.018),(15.3,.024),(17,0)])
        s.add(35.33,gain*(gravel/s.rms(gravel)+.62*s.air(t,175,1730)),.71*side,.19)
    for at in [8,14.25,20.5,24.5,33.91,36,45.5,52.5,59.75,65.5,68.51]:
        s.sweep(at-.38,.39,.061,True,.92)
        s.sweep(at-.065,.58,.078)
    s.sweep(51.44,.94,.097,True,1.3)


def mix():
    s = SimpleNamespace(**runpy.run_path(str(ROOT/'film-score.py')))
    t = s.clock(duration)
    s.mix.resize((len(t),2),refcheck=False)
    s.send.resize(len(t),refcheck=False)
    cues = SimpleNamespace(**json.loads(sp.check_output(['node',str(ROOT/'chasing-light-cues.mjs'),'--score'])))
    music(s)
    pack(s,cues)
    roads(s)
    for ch in range(2):
        q = s.clock(1.71)
        impulse = s.air(q,190,4850)*np.exp(-4.9*q)*s.envelope(q,.023,.24)
        s.mix[:,ch] += .42*s.conv(s.send,impulse/np.linalg.norm(impulse))[:len(t)]
        s.mix[:,ch] = s.colour(s.mix[:,ch],31,16900)
    relay.solar_cut(s,t,s.mix,sun)
    master = np.tanh(1.66*s.mix*s.envelope(t,.105,1.31)[:,None])
    assert np.isfinite(master).all()
    master *= .79/np.max(np.abs(master))
    print('RMS dBFS',20*np.log10(s.rms(master)),'correlation',np.corrcoef(master.T)[0,1],flush=True)
    return master.astype('<f4').tobytes()


def finish(rushes, output):
    title = 'APEX / 逐光 / Chasing Light'
    credit = relay.CREDIT.replace('Into the Lane','Chasing Light').replace(
        '44289/ (excerpt,','44289/ and https://freesound.org/people/rfhache/sounds/60051/ (excerpts,')
    credit += (' Leszkikrov 4X4 by clarabox and CryHam (CC0), adapted by APEX. '
               'Original APEX F26 field, waterfront, coastal gallery and mountain pass. '
               'Staged action, independent of the championship.')
    takes = [(name, spec['end']-spec['cuts'][0]) for name,spec in reel.items()]
    relay.encode(rushes,output,takes,title,credit,mix,fade=17)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('rushes',type=Path)
    parser.add_argument('output',type=Path)
    finish(**vars(parser.parse_args()))
