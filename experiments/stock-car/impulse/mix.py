"""APEX Impulse. Run python3 -B experiments/stock-car/impulse/mix.py.

The timeline is 24 fps. Each source in cut.json starts at frame zero.
The stems are linear, pre-master stereo. The WAV mix includes master gain.
NumPy, Node with this project's dependencies, and ffmpeg are required.
"""
import json
from pathlib import Path
import runpy
import subprocess as sp
from types import SimpleNamespace

import numpy as np


HERE = Path(__file__).resolve().parent
SRC = HERE.parent
MEDIA = SRC.parents[1] / 'output' / 'stock-car'
OUT = MEDIA / 'Impulse' / 'sound'
SR = 48000
SPF = SR // 24


def load(name):
    return SimpleNamespace(**runpy.run_path(str(SRC / (name + '.py'))))


s = load('film-score')
tour = load('grand-tour')
wind = load('crosswind-sound')
assert s.SR == SR

CREDITS = (
    'Race start and braking at the first turn, excerpts by rfhache, '
    'https://freesound.org/people/rfhache/sounds/60051/ and '
    'https://freesound.org/people/rfhache/sounds/44289/ '
    '(CC BY 4.0 https://creativecommons.org/licenses/by/4.0/). '
    'Edited, filtered and remixed by APEX. Original music and synthesized effects by APEX.'
) + wind.CREDIT


def room(bus, tail, amount):
    """Overlap-add the mono send into two different reflection patterns."""
    q = bus.clock(tail)
    for channel in range(2):
        ir = bus.air(q, 176, 4780) * np.exp(-6*q/tail) * bus.envelope(q, .017, .19)
        ir *= amount/np.linalg.norm(ir)
        for i in range(0, len(bus.send), 65536):
            wet = bus.conv(bus.send[i:i+65536], ir)
            dest = bus.mix[i:i+len(wet), channel]
            dest += wet[:len(dest)]
    bus.send.fill(0)


def crosswind():
    """Recover dry race sound against Crosswind's original 96 Hz telemetry."""
    dry, send = tour.effects()
    bus = tour.session()
    bus.mix[:] = dry
    bus.send[:] = send
    cues = SimpleNamespace(**json.loads(sp.check_output(
        ['node', SRC / 'chasing-light-cues.mjs', '--score'])))
    wind.dub(bus, cues)
    room(bus, 1.08, .29)
    return bus.mix.astype('f4')


def decode(path):
    data = sp.check_output(['ffmpeg', '-v', 'error', '-i', path, '-vn',
                            '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'])
    return np.frombuffer(data, '<f4').reshape(-1, 2)


# E minor. Keep the two high voices moving independently over the ostinato.
# Each tuple contains the bass, desk voicing, and a piano call or answer.
CHORDS = {
    'e': (28, (47, 52, 55, 62, 66), (64, 71, 74, 78)),
    'g': (31, (47, 50, 55, 62, 69), (79, 78, 74, 71)),
    'c': (24, (48, 52, 55, 59, 62), (76, 74, 71, 67)),
    'a': (33, (45, 52, 55, 60, 64), (72, 71, 67, 64)),
    'd': (26, (45, 50, 54, 57, 64), (69, 74, 76, 78)),
    'b': (23, (47, 51, 54, 57, 63), (66, 71, 75, 78)),
    'f': (30, (45, 50, 54, 57, 62), (74, 69, 66, 69)),
}


def bar(at, span, key, power, lift=0):
    """A dotted reply on piano. Change from half-time to full drums at speed."""
    root, chord, theme = CHORDS[key]
    tick = span/16
    s.pad(at-.36, chord[:4], span-.21, .027 if power else .037)
    tour.strings(s, at-.08, root+12, span, .034, -.31, True)
    tour.strings(s, at+.04, chord[-1], span-.16, .025, .32)
    s.bass(at, root, .92*span, .083)
    for j, offset in enumerate((0, 6, 12, 14)):
        if not power and j % 2:
            continue
        if j == 3 and power < .83:
            continue
        note = theme[j] + (12 if lift and theme[j] < 71 else 0)
        when = at + offset*tick + .009*j/4
        level = (.118 if power else .157)*(1, .86, .75, .63)[j]
        s.keys(when, note, level, .22*(-1)**j)
        if lift:
            tour.strings(s, when-.042, note-12, tick*(5.9 if j < 2 else 2.25),
                         .044 if not j else .035, -.17)
    if not power:
        return
    # Interlocking cello and viola. Bow changes do not fire on every kick.
    for j, off in enumerate((0, 3, 6, 8, 10, 13)):
        note = (chord[0]-12, chord[0], chord[1], chord[0]-12, chord[2], chord[1])[j]
        when = at + off*tick + s.rng.uniform(-.006, .005)
        vol = (.067 if j in (0, 2, 3) else .053)*power
        tour.strings(s, when-.012, note, .205, vol, -.22 if j % 2 else .12, True)
        if power >= .8 and j % 2:
            s.keys(when+.003, note+12, .054*power, .43, True)
    for j in ((0, 6, 8, 11) if power >= .76 else (0, 8)):
        s.thump(at + j*tick, power*(.262 if j == 0 else .205), .97 if j % 4 == 0 else 1.23)
    for j in ((4, 12) if power > .7 else (8,)):
        when = at + j*tick
        s.strike(when, power*.145, .91, .09)
        s.strike(when+.009, power*.081, 1.28, -.35)
        q = s.clock(.39)
        s.add(when+.006, power*.076*s.air(q, 840, 8660)*np.exp(-19*q)
              * s.envelope(q, .002, .1), .22, .74)
    if power > .8:
        for j in (2, 5, 7, 10, 13, 14):
            s.strike(at+j*tick+.003, .052 if j % 2 else .071, 1.19+.015*j,
                     .48 if j % 2 else -.31, True)


def phrase(start, stop, harmony, levels, lift=False):
    """Resolve each four- or eight-bar phrase on the picture's action beat."""
    assert len(harmony) == len(levels)
    times = np.linspace(start, stop, len(harmony)+1)
    for i, (key, power) in enumerate(zip(harmony, levels)):
        bar(times[i], times[i+1]-times[i], key, power, lift)


def copy_dry(dry, at, first, stop, gain=1., handles=.09):
    """J/L cuts in the source handles. Never stretch a gear change."""
    n = round((stop-first)*SR)
    delta = round(at*SR)-round(first*SR)
    fade = round(handles*SR)
    start = max(0, -delta, round(first*SR)-fade)
    end = min(len(dry), len(s.mix)-delta, round(first*SR)+n+fade)
    q = np.arange(start, end)/SR
    level = s.contour(q-first, gain) if isinstance(gain, list) else gain
    env = s.envelope(q-q[0], 2*handles, 2*handles)
    s.mix[start+delta:end+delta] += dry[start:end]*(env*level)[:, None]


def runner(at, points):
    """Pitch is a designed V6 cue. Rapid upshifts interrupt the exhaust."""
    times, rpm, level, pan = np.array(points).T
    t = s.clock(times[-1]-times[0])
    for i in np.flatnonzero(np.diff(rpm) < -1500):
        if times[i+1]-times[i] < .17:
            wind.change(s, at+times[i], level[i]*.32, pan[i], True)
    tour.old.motor(s, at+times[0], t, *(np.interp(t+times[0], times, x)
                    for x in (rpm, level, pan)), 'gp', True)


def flyby(at, offset, rate, gain, side, wet=False):
    """Centre the loudest 10 ms of a real pass on the car's closest frame."""
    t = s.clock(5.5)
    raw = wind.field(s, 44289, offset, 5.5, 109, 5290)
    note = np.interp(rate*t, t, raw)
    peak = np.argmax(np.mean(note.reshape(-1, 480)**2, axis=1))*.01
    dt = t-peak
    pan = side*.84*np.tanh(dt*4.38)
    level = s.contour(dt, [(-2, 0), (-.85, .3), (-.28, .88), (0, 1),
                           (.59, .51), (1.87, .09), (2.24, 0)])
    s.add(at-peak, note*gain*level*s.envelope(t, .13, .4), pan, .32)
    q = s.clock(2.9)
    dt = q-1.39
    wake = s.air(q, 48, 487) + .41*s.air(q, 880, 5090)
    if wet:
        wake += .84*wind.field(s, 616807, 6.79, 2.9, 540, 11600)
    envelope = np.exp(-((dt-.05)/.205)**2) + .27*np.exp(-((dt-.34)/.54)**2)
    s.add(at-1.39, .092*wake*envelope*s.envelope(q, .01, .31),
          side*.89*np.tanh(4.41*dt), .24)


def underpass(at):
    # The 458 carries through the first gallery. The open-wheel car
    # approaches on the left, crosses the cut and disappears into sunlight.
    runner(at, [(-2.33, 8140, 0, -.13), (-1.9, 8780, .197, -.16),
                (-.93, 11140, .241, -.09), (-.85, 9080, .124, -.09),
                (-.47, 10120, .219, -.12), (.02, 10740, .076, -.84),
                (.84, 12100, .115, -.63), (.92, 9500, .087, -.52),
                (1.26, 10100, .123, -.5), (1.59, 10500, .139, -.32),
                (2.19, 11260, .268, -.06),
                (2.94, 11920, .232, .13), (3.18, 12000, .271, .03),
                (3.26, 9720, .077, .04), (3.44, 10210, .243, .14),
                (4.67, 11630, .19, .25), (5.31, 12180, 0, .35)])
    t = s.clock(6.42)
    amp = s.contour(t, [(0, 0), (.24, .162), (1.64, .21), (2.23, .148),
                        (2.78, .073), (3.55, .041), (4.95, .028), (6.42, 0)])
    right = s.contour(t, [(0, .13), (1.93, .28), (2.11, .73), (3.6, .76),
                          (4.26, .55), (5.65, .19), (6.42, .12)])
    v8 = (5210+410*t)*s.contour(t, [(3.93, 1), (4.31, .955), (4.94, .93)])
    wind.engine(s, t+at-2.07, v8, amp, right, '458', (at+1.81,))
    for side in (-1, 1):
        q = s.clock(5.31)
        distance = 16+27*q+.44*q*q
        pillars = np.exp(-(((distance+4.5+2.73) % 5.46 - 2.73)/1.04)**2)
        gust = s.air(q, 86, 493) + .47*s.air(q, 780, 5240)
        s.add(at, .032*(1+.58*pillars)*gust*s.envelope(q, .36, 1.42), side*.86, .53)


def spray(at):
    # Two cars, one unbroken spray bed. Listen from the rider, the tyre,
    # the adjacent car, then the distant roof and the stationary awning.
    runner(at, [(-.47, 8060, 0, -.38), (.13, 8910, .193, -.18),
                (1.27, 11010, .232, -.15), (1.36, 8610, .065, -.12),
                (1.72, 9350, .197, -.07), (2, 9600, .183, -.09),
                (2.12, 9830, .144, -.41), (3.48, 11160, .147, -.28),
                (3.6, 11220, .091, -.74), (4.43, 11840, .246, -.38),
                (4.6, 11540, .29, -.08), (4.92, 11080, .196, .42),
                (5.51, 10010, .134, .71), (5.67, 10240, .062, .38),
                (7.05, 11440, .05, .35), (7.22, 11270, .067, -.84),
                (8.14, 11810, .16, -.51), (8.25, 11160, .219, 0),
                (8.49, 9390, .128, .69), (9.52, 9200, 0, .9)])
    t = s.clock(6.88)
    amp = s.contour(t, [(0, 0), (.48, .066), (2.6, .041), (3.8, .11),
                        (4.8, .114), (5.92, .042), (6.88, 0)])
    wind.engine(s, t+at-.31, 4660+311*t, amp, .53, 'M4', (at+4.79,))
    q = s.clock(10.42)
    drops = wind.field(s, 616807, 13.68, 10.42, 624, 11700, .84)
    water = s.contour(q-.48, [(-.48, 0), (.08, .042), (1.91, .034), (2.07, .076),
                              (3.47, .071), (3.64, .023), (4.57, .057), (5.53, .038),
                              (5.72, .016), (7.07, .033), (8.3, .029), (9.36, .039), (9.94, 0)])
    # Integrate the exact wet run distance from sprint.ts. A damp patch of
    # tread returns once per revolution even during the gear interruption.
    u = q-.48
    spin = (6+15.6*u+.193*u*u)/.36  # preparePortrait in mclaren.ts
    for ch, side in enumerate((-.83, .83)):
        tread = s.air(q, 98, 650)*(1+.34*np.sin(spin+.43*ch))
        s.add(at-.48, water*(.55*tread+.75*drops[:, ch]), side, .11)
    q = s.clock(1.95)
    jet = wind.field(s, 616807, 25.04, 1.95, 790, 11900)
    # A tyre throws a short pulse as its contact patch enters deeper water.
    # Both axles follow the same two puddles as the vertex shader in wet.ts.
    splash = np.zeros_like(q)
    for pos, amount in [(46.2, 1), (54.5, .59)]:
        for axle, power in [(-1.9, .51), (1.65, 1)]:
            hit = ((15.6**2+4*.193*(pos+axle-6))**.5-15.6)/.386
            dt = (q+1.83-hit-.017)
            splash += amount*power*np.exp(-np.square(dt/np.where(dt<0,.049,.11)))
    s.add(at+1.83, (.023+.109*splash)*jet*s.envelope(q, .12, .21), -.38, .11)
    s.sweep(at+4.29, .9, .069, False, 1.58)
    flyby(at+8.25, .24, .72, .048, 1, True)


def street_details(at):
    for j in range(4):
        t = s.clock(.143)
        feather = s.air(t, 175, 740)+.49*s.air(t, 1480, 6130)
        s.add(at+27/24+.153*j, .023*feather*s.envelope(t, .048, .089), -.42-.11*j)
    # Front curtain and spring return form one release before the pass.
    for dt, pitch, level in [(0, 1810, .102), (.014, 570, .135), (.071, 871, .079)]:
        t = s.clock(.043)
        click = np.sin(s.TAU*pitch*t)+.87*s.air(t, 1820, 8620)
        s.add(at+185/24+dt, level*click*s.envelope(t, .0008, .011)*np.exp(-127*t), .23, .18)


def chase(at):
    """One uninterrupted crank per car through braking, the pass and run-out."""
    t = s.clock(460/24)
    f = t*24
    speed = s.contour(f, [(0, 170), (48, 188), (74, 141), (96, 102),
                          (106, 94), (115, 99), (150, 136), (166, 145), (194, 158), (250, 180),
                          (320, 220), (380, 250), (460, 285)])
    # Smooth ratio changes and ignition cuts, with separate shift schedules.
    for orange in (True, False):
        # The red car lifts first. The pursuing car holds the high note
        # for another 16 frames before braking.
        lift = 49 if orange else 33
        v = speed if orange else s.contour(f, [(0, 170), (32, 181), (51, 146),
                   (78, 110), (88, 95), (109, 107), (141, 130), (176, 145), (250, 176),
                   (320, 215), (380, 244), (460, 278)])
        rpm = v*67
        torque = np.ones_like(f)
        pan = s.contour(f, ([(0, 0), (65, .4), (111, .42), (171, -.29), (180, -.63),
                             (220, -.19), (284, -.06), (334, -.39), (370, -.25)]
                            if orange else [(0, -.08), (53, -.52), (100, -.43), (170, .29),
                                            (181, .02), (210, .09), (290, .45), (370, .62)]))
        level = s.contour(f, [(0, .204), (38, .21), (67, .167), (107, .112),
                              (124, .093), (150, .21), (171, .106), (176, .162),
                              (213, .159), (219, .184), (266, .214), (319, .189),
                              (360, .222), (372, .207), (376, .129), (383, .228),
                              (392, .083), (412, .039), (460, .012)])
        if not orange:
            level *= s.contour(f, [(0, .48), (38, .81), (62, .88), (149, .96), (175, 1.28),
                                   (216, .73), (271, .42), (313, .91), (348, .81),
                                   (375, .54), (386, .83), (460, .48)])
        torque *= s.contour(f-lift, [(-3, 1), (0, .51), (5, .46), (12, .58), (56, .65), (66, 1)])
        # 16 corrects the steering, feathers the throttle and checks the
        # mirror. 81 waits in the wake, moves right, then shifts up.
        if orange:
            # Hold a continuous overrun note underneath each gear change.
            # 81 accelerates as its rear tyre leaves the apex.
            torque *= s.contour(f, [(39, 1), (49, .94), (88, 1.03), (99, .88),
                                    (106, .85), (110, 1.5), (116, 2.26), (120, 2.21), (125, 1)])
            level *= s.contour(f, [(176, 1), (191, .5), (206, .48), (215, 1.03),
                                   (237, 1.24), (265, .97), (283, .8), (302, 1.18), (326, 1)])
        else:
            torque *= s.contour(f, [(29, 1), (38, .87), (81, .94), (98, .76),
                                    (109, .73), (125, 1)])
            torque *= s.contour(f, [(184, 1), (188, .27), (194, .2), (201, .45),
                                    (205, .34), (217, .66), (244, 1)])
            rpm *= s.contour(f, [(184, 1), (195, .94), (204, .92), (224, 1)])
            skid = s.air(t, 615, 1480)+.4*s.air(t, 1480, 2940)
            s.add(at, .014*skid*np.exp(-((f-189)/3.6)**2), .3, .13)
        friction = s.air(t, 188, 1169) + .38*s.air(t, 3140, 5650)
        brake = s.contour(f-lift, [(-2, 0), (4, .028), (17, .041), (43, .025), (64, 0)])
        s.add(at, friction*brake, pan, .18)
        for frame, ratio in [(61, 81), (85, 101), (134, 78), (211, 65),
                             (285 if orange else 258, 56), (317, 48), (384, 42)]:
            p = frame+(0 if orange else (-16 if frame<100 else 6))
            u = np.clip((f-p)/1.83, 0, 1)
            rpm += u*u*(3-2*u)*(v*ratio-rpm)
            torque *= s.contour(f-p, [(-.4, 1), (.5, .39), (2.8, 1)])
            if frame < 100:
                # Catch the rising revs before the ratio settles, then
                # close quickly. The pursuing car answers 16 frames later.
                blip = s.contour(f-p, [(.32, 0), (1.32, 1), (2.15, .86), (4.7, 0)])
                torque += (1.47 if orange else .98)*blip
            wind.change(s, at+p/24, (.058 if orange else .031)*(1.76 if frame<100 else 1), np.interp(p, f, pan), True)
        for start, peak, stop, width in [(126, 150, 174, 6.74), (374, 383, 460, 12.8)]:
            centre = peak+(0 if orange else (-10 if peak==150 else 2))
            gap = (f-centre)/24*v/3.6
            bearing = gap/np.hypot(gap, width)
            mic = s.contour(f, [(start-2, 0), (start+1, 1), (stop-1, 1), (stop+2, 0)])
            rpm /= 1+mic*v/3.6/343*bearing
            pan = pan*(1-mic)+.81*bearing*mic
        tour.old.motor(s, at, t, rpm, level*torque, pan, 'gp', True)
    # Separate the two cars at the first road-side microphone.
    q = s.clock(.92)
    pulse = np.exp(-((q-.402)/.091)**2)
    pass_air = .066*s.air(q, 98, 709)+.042*s.air(q, 1600, 6800)
    s.add(at+140/24-.402, pass_air*pulse, .86*np.tanh((q-.402)*18), .15)
    runner(at+140/24, [(-.44, 11800, 0, -.86), (-.21, 12640, .113, -.7),
                         (-.02, 12100, .165, -.03), (.081, 10170, .166, .43),
                         (.16, 9890, .074, .76), (.37, 9910, 0, .85)])
    flyby(at+150/24, .53, .86, .05, 1)
    # A faint scrub on the asphalt just inside the painted edge.
    q = s.clock(.27)
    for j, off in enumerate([99.8,103.8]):
        bumps = .38+.62*np.sin(2*np.pi*(12.8*q-2.3*q*q))**4
        rubber = s.air(q, 62, 237) + .28*s.air(q, 496, 1580)
        impact = .04*bumps*rubber
        s.add(at+off/24-.028, impact*s.envelope(q, .005, .21), -.33-.09*j, .12)
    runner(at+153/24, [(-.08, 8250, 0, .08), (.12, 9180, .039, .34),
                         (.53, 11700, .105, .59), (.61, 9820, .038, .61),
                         (.99, 11040, 0, .39)])
    flyby(at+383/24, 7.5, 1., .079, 1)
    cheers = wind.field(s, 763932, 4.93, 6, 152, 7100, .76)
    env = s.contour(s.clock(6), [(0, 0), (1.7, .018), (2.86, .042),
                                 (3.24, .067), (4.19, .075), (5.91, .036), (6, 0)])
    for i, side in enumerate((-.88, .88)):
        s.add(at+460/24-6, env*cheers[:, i], side, .26)
        air = s.air(t, 61, 515)+.37*s.air(t, 780, 5030)
        s.add(at, air*(speed/220)*.036*s.contour(f, [(0, 0), (5, 1), (59, .95),
              (64, .45), (121, .4), (151, 1.4), (173, .65), (222, .89), (355, 1),
              (382, 1.2), (399, .23), (460, 0)]), side, .09)


def location(shots, cue, dry):
    # Each contiguous take runs uninterrupted, including the two reaction
    # inserts where the microphone moves behind a visor instead of cutting.
    for a, b, frame in [(0, 6, 0), (7, 8, 462), (13, 18, 588)]:
        first = frame/24
        end = 36 if b==18 else (shots[b][1]+shots[b][2])/24
        assert abs(cue[b+1]-cue[a]-(end-first)) < .0001
        level = {
            0: [(0, 1.44), (3.42, 1), (3.56, .23), (4.43, .31), (4.54, 1),
                (5.22, .94), (5.46, .31), (5.61, .96), (7.96, 1), (8.08, 1.24)],
            7: .87, 13: [(0, .68), (2.03, .55), (4.81, .52), (6.75, .96)],
        }[a]
        copy_dry(dry, cue[a], first, end, level)
    # The red car pulls alongside on the right 25 frames after the
    # rear tracking cut. Retain the original gearbox and add the rival.
    runner(cue[5], [(-.26, 10180, 0, .9), (.04, 11130, .043, .86),
                    (.53, 11910, .108, .79), (.84, 12200, .151, .69),
                    (1.07, 11690, .158, .55), (1.41, 11160, .104, .36),
                    (1.49, 9360, .034, .34), (1.74, 9640, .069, .24),
                    (2.11, 10140, .053, .16), (2.28, 10310, 0, .12)])
    q = s.clock(1.82)
    rush = .047*s.air(q, 55, 464)+.019*s.air(q, 970, 4980)
    s.add(cue[5]+.03, rush*np.exp(-((q-.94)/.29)**2), .72, .15)
    underpass(cue[10])
    # Maintain the open-wheel engine from the flypast to the rainy
    # boulevard. At the kerb it passes from frame right to frame left.
    runner(cue[13], [(-.12, 11970, 0, .1), (.08, 12140, .09, .09),
                     (.34, 12330, .096, .1), (.42, 9710, .04, .09),
                     (.65, 9980, .107, .1), (1.79, 11200, .117, .18),
                     (1.94, 12020, .155, .68), (2.54, 12930, .231, .33),
                     (2.73, 11940, .296, .01), (2.89, 10650, .231, -.37),
                     (3.35, 10360, .12, -.73), (3.83, 10610, .083, -.7),
                     (4.03, 11360, .222, -.05), (4.74, 12290, .233, -.04),
                     (4.82, 9740, .075, -.04), (5.03, 10110, .221, -.07),
                     (5.86, 11080, .151, -.24), (6.86, 11810, .078, -.42),
                     (7.12, 11590, .046, -.51), (9.66, 10760, .041, -.51),
                     (10.09, 9120, .023, -.48), (11.36, 8480, .067, -.42),
                     (11.64, 8650, 0, -.35)])
    # At the marina 16 is first past the kerb, already drawing away
    # when we cut to the side camera. Isolate the new engine's noise seed.
    seed = s.rng.bit_generator.state
    s.rng.bit_generator.state = np.random.default_rng(1616).bit_generator.state
    runner(cue[13], [(-.07, 10800, 0, -.22), (.27, 11590, .060, -.27),
                    (1.07, 12500, .069, -.25), (1.45, 12960, .091, .55),
                    (1.736, 12080, .139, .02), (1.94, 10510, .082, -.74),
                    (2.49, 10800, .022, -.7), (3.78, 11420, .053, -.41),
                    (4.31, 11900, .041, -.30), (4.82, 12500, .058, -.19),
                    (4.9, 9960, .023, -.18), (5.51, 10210, .041, -.14),
                    (6.31, 11330, .031, .06), (6.94, 11620, 0, .13)])
    s.rng.bit_generator.state = seed
    # Short reflection underneath the steel deck, including the car before 81.
    for sec, spread, strength in [(4.96, .17, .13), (5.51, .18, .24)]:
        n = round((cue[13]+sec-spread)*SR)
        q = s.clock(2*spread)
        dry_pass = s.mix[n:n+len(q)].mean(axis=1)
        echo = strength*s.colour(dry_pass, 125, 3250)*np.sin(np.pi*q/(2*spread))**2
        s.add(n/SR+.031, echo, -.19, .03)
        s.add(n/SR+.048, .69*echo, .37, .02)
    spray(cue[19])
    street_details(cue[19])
    runner(cue[25], [(-.46, 7630, 0, .28), (.09, 8950, .208, .11),
                     (1.42, 11520, .249, -.21), (1.51, 9020, .091, -.22),
                     (1.78, 9660, .175, -.25), (2.2, 10300, .154, -.16),
                     (2.34, 10460, .047, -.04), (3.97, 11730, .059, .09),
                     (4.21, 11900, .091, .05), (5.91, 10510, .037, .01),
                     (6.1, 10410, .016, -.47), (7.23, 11900, .112, -.51),
                     (7.64, 10800, .205, .11), (7.91, 8910, .094, .74),
                     (8.66, 9060, .049, .78), (9.47, 9880, 0, .85)])
    # The red leader reappears across the river cut. Leave the piano
    # exposed over the pair on the riverside, then hear 81 answer.
    runner(cue[25], [(-.17, 10500, 0, -.32), (.16, 10970, .076, -.25),
                     (.81, 11820, .124, -.15), (.9, 9600, .04, -.14),
                     (1.11, 9780, .097, -.16), (2.16, 10800, .068, -.1),
                     (2.36, 11130, .021, .24), (3.78, 11440, 0, .27)])
    flyby(cue[28]+37/24, 7.57, .84, .076, 1)
    chase(cue[30])
    for a, b in [(1, 2), (27, 28), (33, 34), (34, 35)]:
        i, j = round(cue[a]*SR), round(cue[b]*SR)
        close = s.mix[i:j]
        t = s.clock(cue[b]-cue[a])
        hood = s.envelope(t, .099, .14)
        for channel in close.T:
            channel += hood*.81*(s.colour(channel, 74, 950)-channel)
        s.add(cue[a], .023*hood*(s.air(t, 106, 368)+.19*s.air(t, 950, 2710)), -.05)
        if a != 33:
            breath = s.air(t, 420, 1000)+.54*s.air(t, 1820, 3310)
            sweep = s.contour(t/t[-1], [(0, 0), (.24, .5), (.59, 1), (.83, 0)])
            s.add(cue[a], .017*breath*sweep*(1+.18*s.air(t, 2, 11)), .07, .041)
    for i, strength in [(5, .038), (6, .041), (8, .043), (12, .049), (17, .05),
                        (25, .042), (30, .067), (36, .063)]:
        s.sweep(cue[i]-.37, .425, strength, True, .97)
    room(s, 1.05, .31)


def music(cue):
    s.pad(-.73, (47, 52, 55, 62), 4.59, .04)
    s.bass(0, 28, 3.46, .072)
    for j, note in enumerate((64, 71, 74, 71, 75)):
        s.keys(.5+j, note, .115, .21*(-1)**j)
        s.thump(.5+j, .169, 1.15-.064*j)
        s.strike(.5+j, .097, .79+.067*j, .36*(-1)**j, True)
    s.pad(3.69, (47, 51, 54, 57), 1.19, .024)
    phrase(5.5, cue[6], 'ecgd', (1, .92, .86, .98))
    phrase(cue[6], cue[10], 'abc', (.62, .55, .87))
    phrase(cue[10], cue[17], 'egdcab', (.96, .94, .79, .52, .8, .86), True)
    phrase(cue[17], cue[19], 'ec', (.53, .29))
    phrase(cue[19], cue[25], 'gdaeb', (.76, .4, .89, 0, .35))
    phrase(cue[25], cue[30], 'ecgab', (.65, 0, 0, 0, .43))
    phrase(cue[30], cue[36], 'egdcab', (.91, .28, .32, .97, .93, .97), True)
    line = cue[30]+383/24
    bar(cue[36], line-cue[36], 'e', 1.09, 1)
    s.pad(line-.52, (47, 52, 55, 66), 2.76, .046)
    s.bass(line, 28, 2.4, .103)
    for j, note in enumerate((79, 78, 76)):
        s.keys(line+.32+.64*j, note, .147, .23*(-1)**j)
    for at in (5.5, cue[6], cue[10], cue[17], cue[19], cue[25],
               cue[30], cue[36], line):
        s.sweep(at-.61, .649, .051, True, 1.07)
        s.thump(at, .197, .85, True)
    room(s, 1.89, .44)
    t = s.clock(cue[-1])
    gain = s.contour(t, [(0, .83), (3.43, .78), (3.56, .51), (4.48, .68),
                         (5.4, .47), (5.55, .69), (14.1, .79), (21, .83),
                         (24, .69), (26, .87), (28.1, .63), (30.02, .86),
                         (33.09, .8), (33.28, .63), (36.1, .72), (37.6, .79),
                         (39.7, .58), (41.08, .77), (42.26, .61), (43.17, .92),
                         (45.33, .48), (45.95, .52), (47.16, .79), (50.16, 1.09),
                         (51.27, .75), (53.07, .42), (54.77, .31), (55.47, .86),
                         (56.77, .78), (58.05, .65), (58.38, .32), (60.9, .36), (61.8, .63),
                         (62.94, .41), (64, .63), (64.49, .15), (65.5, .23),
                         (65.81, .56), (66.35, .43), (67.18, .27), (67.52, .95), (68.64, .84),
                         (69.5, .83), (72.51, .6), (74, .91)])
    gain *= s.contour(t-cue[30], [(.25, 1), (1.44, .54), (2.48, .43), (3.79, .48),
                                   (4.1, .33), (4.51, .33), (4.96, .57), (5.25, 1)])
    s.mix *= gain[:, None]


def print_audio(name, data):
    assert np.isfinite(data).all()
    peak = np.max(np.abs(data))
    print(name, 'samples', len(data), 'peak', round(20*np.log10(peak), 2),
          'RMS', round(20*np.log10(s.rms(data)), 2),
          'correlation', round(np.corrcoef(data.T)[0, 1], 3), flush=True)
    codec = 'pcm_s24le' if name == 'mix' else 'pcm_f32le'
    if name == 'mix':
        assert peak < .91
    sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2',
            '-i', '-', '-metadata', 'comment=' + CREDITS, '-c:a', codec,
            OUT / (name + '.wav')], input=data.astype('<f4').tobytes(), check=True)


def render():
    shots = json.loads((HERE / 'cut.json').read_text())
    cue = np.cumsum([0]+[row[2] for row in shots])/24
    assert len(shots) == 38 and round(cue[-1]*24) == 1822
    OUT.mkdir(exist_ok=True, parents=True)
    dry = crosswind()
    n = round(cue[-1]*SR)
    s.mix.resize((n, 2), refcheck=False)
    s.send.resize(n, refcheck=False)
    location(shots, cue, dry)
    field = s.mix.copy()
    print_audio('location', field)
    s.mix.fill(0)
    music(cue)
    print_audio('music', s.mix)
    t = s.clock(cue[-1])
    master = s.mix+field
    # Let the gallery decay before the hard cut back to the pack.
    breath = s.contour(t-cue[30], [(-.49, 1), (-.21, .38), (-.105, .16),
                                    (-.026, .11), (.014, 1)])
    gain = breath*s.envelope(t, .071, 1.16)
    print_audio('mix', .826*np.tanh(1.62*master*gain[:, None]))
    (OUT / 'credits.txt').write_text(CREDITS+'\n')


if __name__ == '__main__':
    render()
