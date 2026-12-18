"""Last Light. Stereo music stem for a 2880-frame cut. Python 3 / NumPy.

    python3 -B experiments/stock-car/last-light-score.py output/stock-car/LastLight/score.wav

Original F# minor instrumental. 120 bpm, 12 frames per beat. All instruments
are generated here or in film-score.py. No reference audio or sampled loops.
"""
import argparse
from functools import lru_cache
from pathlib import Path
import runpy
from types import SimpleNamespace
import wave

import numpy as np

s = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name('film-score.py'))))
N = s.SR * 120
s.mix.resize((N, 2), refcheck=False)
s.send.resize(N, refcheck=False)
rng = s.rng
pi = np.pi

# Low string and upper voicings. Leave the third out of the dominant until
# the last stroke of the bar. Most of the movement is between adjacent frets.
shapes = {
    'f': (30, [57, 61, 64, 68]),  # F#m9
    'd': (26, [57, 61, 64, 66]),  # Dmaj9
    'a': (33, [56, 59, 61, 64]),  # Amaj9
    'b': (35, [57, 62, 64, 66]),  # Bm11
    'e': (28, [56, 59, 61, 66]),  # E6/9
    'c': (37, [56, 59, 61, 66]),  # C#7sus
}


@lru_cache(None)
def pickup(note, length, muted, side):
    """Two overdubs. Model the pick point, magnetic pickup, string stiffness
    and progressive damping of upper partials under the heel of the hand."""
    t = s.clock(length)
    f = s.hz(note) * (1 + side*.0018)
    touch = .166 + .03*side
    # Slight overshoot on the lower strings and vibrato after the attack.
    bend = .00049*(1-np.exp(-36*t)) - (.0012 if muted else .00022)*t*t
    bend += .00023*np.sin(29*t+side)*np.minimum(1, 3*t)
    phase = 2*pi*f*(t+bend)
    x = np.zeros_like(t)
    for k in range(1, min(int(6600/f), 18)+1):
        w = np.sin(pi*k*touch)*np.sin(pi*k*(.34-.04*side))/(k**1.27)
        damping = (2.25+(.21 if muted else .285)*k**1.6)*(4.2 if muted else 1)
        x += w*np.cos(k*phase*(1+.000022*k*k))*np.exp(-damping*t)
    x += .112*s.air(t, 1100, 5900)*np.exp(-112*t)
    x = s.colour(np.tanh(1.92*x), 103, 3400)
    return x*s.envelope(t, .001, min(length*.33, .16))


def pluck(at, note, gain, pan, length=1.5, muted=False, echo=False):
    x = pickup(note, length, muted, 1 if pan>0 else -1)*gain
    s.add(at, x, pan, .18 if muted else .46)
    if echo:
        for delay, scale, side in [(.373,.32,-.79),(.753,.17,.79),(1.131,.08,-.66)]:
            s.add(at+delay, x*scale, side, .68)


def hook(frame, gain, shift=-12, space=1, answer=False):
    # The same three + one notes recur over different bass notes. The
    # short last answer turns into the first chord of the next phrase.
    phrase = [
        (0, 66, .75, 1), (.761, 69, .5, .84), (1.535, 64, 1.25, .91), (3.26, 61, .75, .78)
    ]
    if answer:
        phrase = [(.27, 61, .25, .84), (.735, 64, .5, .67), (1.46, 66, 1.5, 1)]
    for beat, key, duration, velocity in phrase:
        at = frame/24 + beat*.5*space
        pluck(at, key+shift, gain*velocity, -.21, duration, echo=True)
        pluck(at+.023, key+shift, gain*velocity*.51, .52, duration)


def brush(at, chord, gain, side, up, ringing=False):
    strings = chord[1:] if up else chord[:3]
    for j, note in enumerate(reversed(strings) if up else strings):
        ts = at+.0064*j
        pluck(ts, note, gain*(1-.11*j), side, 1 if ringing else .25, not ringing)
    t = s.clock(.064)
    s.add(at, s.air(t, 1950, 5400)*s.envelope(t,.003,.06)*gain*.22, side, .1)


def snare(at, gain):
    t = s.clock(.375)
    phase = 2*pi*(183*t+.46*(1-np.exp(-97*t)))
    skin = np.sin(phase)+.45*np.sin(phase*1.69)+.27*np.sin(phase*2.24)
    wires = .53*s.air(t, 720, 8300)+.29*s.air(t, 310, 1600)
    x = skin*np.exp(-30*t) + wires*np.exp(-19*t)
    s.add(at, x*gain*s.envelope(t,.001,.12), -.06, .39)
    s.add(at+.016, wires*gain*.42*np.exp(-34*t)*s.envelope(t,.001,.11), .54, .65)


def hat(at, gain, open_hat):
    t = s.clock(.3125 if open_hat else .125)
    sheen = s.air(t, 5600, 13900)+.23*s.air(t, 2400, 5600)
    x = sheen*gain*s.envelope(t,.00062,.075)*np.exp((-16 if open_hat else -53)*t)
    s.add(at, x, rng.uniform(.23,.56), .15)
    s.add(at+.014, x*.22, -.61)


def groove(frame, chords, levels, half=False):
    assert len(chords) == len(levels)
    for i, (shape, level) in enumerate(zip(chords, levels)):
        at = frame/24 + i*2
        root, chord = shapes[shape]
        last = i == len(chords)-1
        kicks = (0, 6, 10) if i%2==0 else (0, 3, 8, 11)
        if half:
            kicks = (0, 10) if i%2 else (0, 6)
        if last:
            kicks = (0, 6)
        for j in kicks:
            pos = at+j/8 + (j%2)*.013
            s.thump(pos, (.43 if j==0 else .35)*level, 1.052)
        for j in ([8] if half else [4,12]):
            snare(at+.012+j/8, level*rng.uniform(.157,.175))
        if not half and (i%2 or last):
            snare(at+1.389, .049*level)
            snare(at+1.894, .032*level)
        for j in range(0, 16, 4 if half else 2):
            vel = .024 if j%4==0 else .044
            if not last or j<12:
                hat(at+.125*j+rng.uniform(-.003,.007), vel*level, j==14 and i%2)
                if j in (2,10) and not half:
                    hat(at+.125*(j+1)+.011, .014*level, False)
        # The bass player anticipates beat four, leaving space for the snare.
        pattern = [(0,0,.51),(6,0,.21),(9,12,.13),(11,0,.32),(14,7,.16)]
        if half or last:
            pattern = [(0,0,.69),(6,0,.33),(10,7,.27)]
        elif i%2:
            pattern = [(0,0,.29),(3,0,.19),(6,7,.18),(8,0,.27),(11,12,.16),(14,0,.18)]
        for j, offset, duration in pattern:
            pos = at+j/8+.026+(j%2)*.012
            s.bass(pos, root+offset, duration, (.254 if not offset else .16)*level)
            pluck(pos-.006, root+offset+12, .098*level, -.05, .25, True)
        strokes = [3, 7, 10, 14] if i%2==0 else [2, 6, 9, 10, 15]
        if half or last:
            strokes = [3, 10]
        for j in strokes:
            ts = at+j/8 + rng.uniform(-.006,.003) + (j%2)*.014
            brush(ts, chord, level*(.052 if j%2 else .074), -.62, j%2)
            if j in (6,10,14):
                brush(ts+.021, chord, level*.046, .67, not j%2, last and j==10)


def wash(frame, shape, length, level):
    root, chord = shapes[shape]
    s.pad(frame/24-.33, [root+12, chord[1]-12, chord[2], chord[3]], length, level)


def compose():
    # Hesitation, ignition and the first sight of the orange helmet.
    hook(9, .142)
    wash(6,'f',4,.022)
    groove(54, 'ffdbfec', [.61,.73,.77,.83,.93,.91,.78], half=True)
    hook(108, .119, space=1.5, answer=True)
    wash(150,'d',3.86,.031)
    wash(258,'f',1.74,.023)
    hook(342, .136)
    # A continuous guitar part from the old 911 through both coastal passes.
    groove(402,'ffbde', [.94,1,.95,1,.87])
    hook(453,.13,answer=True)
    hook(552,.122,shift=0)
    wash(543,'d',2.46,.027)
    groove(642,'ffdaeb', [1,1,1.03,1,.96,.93])
    hook(642,.174)
    hook(738,.148,answer=True)
    hook(834,.139,shift=-14)
    wash(738,'d',3.7,.022)
    # Two restrained bars. The spray occupies the next unscored downbeat.
    groove(930,'bc', [.74,.6], half=True)
    wash(930,'b',3.44,.027)
    pluck(1017/24, 56, .119, .24, echo=True)
    wash(1114,'f',4.1,.024)
    groove(1152,'ffaded', [.9,.96,1,.96,.87,.76])
    hook(1152,.172)
    hook(1296,.148,answer=True)
    # The arch closes around a single note. Open into the valley, then
    # leave the subdivision to the train until both vehicles have cleared.
    s.bass(60, 37, 3.4, .121)
    pluck(60, 56, .17, -.25, 1.5, echo=True)
    wash(1440,'c',3.38,.021)
    wash(1548,'d',3.95,.044)
    wash(1644,'f',3.69,.037)
    groove(1548,'ddff', [.93,.87,.74,.47], half=True)
    hook(1548,.126,shift=0,space=1.5)
    wash(1752,'b',4.37,.014)
    wash(1872,'e',3.34,.031)
    pluck(1884/24, 59, .129, .23, echo=True)
    pluck(1902/24, 61, .136, -.24, echo=True)
    # Back on the grid. A fourth above the opening over the minor subdominant.
    groove(1956,'dbffbdeffc', [.97,1,1.07,1,.99,1,1.04,1.08,1.02,.88])
    for frame, key in [(1956,'d'),(2052,'f'),(2148,'b'),(2292,'f')]:
        wash(frame,key,3.74,.032)
        hook(frame,.176,shift=-7 if key=='b' else -12,answer=frame in (2052,2148))
    # The river. Thin down to the pick and the space around it, then wait
    # through focus and exposure. Resolve the motif as the print appears.
    groove(2446,'ddfe', [.85,.75,.61,.4], half=True)
    wash(2446,'d',3.94,.046)
    wash(2542,'f',3.45,.028)
    hook(2446,.154,space=2)
    pluck(2582/24, 64, .134, -.18, echo=True)
    wash(2782, 'f', 3.81, .033)
    s.bass(2794/24, 30, 3.42, .157)
    for frame, key, vel in [(2794,66,.173),(2812,69,.134),(2827,64,.123),(2842,61,.154)]:
        pluck(frame/24, key, vel, -.2 if key%2 else .25, 1.5, echo=True)


def write(path):
    for side in range(2):
        t = s.clock(2.25)
        ir = s.air(t, 224, 4860)*s.envelope(t,.034,.33)*np.exp(-3.5*t)
        wet = s.conv(s.send, ir/np.linalg.norm(ir))[:N]
        s.mix[:,side] = s.colour(s.mix[:,side]+.39*wet, 27, 15500)
    s.mix[:] *= s.envelope(s.clock(120),.067,1.12)[:,None]
    assert np.isfinite(s.mix).all()
    # Preserve headroom for the separate engine and location mix.
    s.mix[:] *= .74/np.max(np.abs(s.mix))
    print('Music RMS dBFS', round(20*np.log10(s.rms(s.mix)), 2),
          'stereo correlation', round(np.corrcoef(s.mix.T)[0,1],3))
    with wave.open(str(path), 'wb') as out:
        out.setparams((2, 3, s.SR, N, 'NONE', 'PCM'))
        for block in np.split(s.mix, 120):
            dither = rng.random(block.shape)-rng.random(block.shape)
            data = np.rint(block*8388607+dither).astype('<i4')
            out.writeframes(data.view('u1').reshape(-1,4)[:,:3].tobytes())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    compose()
    write(args.output)
