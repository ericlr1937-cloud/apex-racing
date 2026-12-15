#!/usr/bin/env python3
"""APEX, 48-second stereo mix. Run with Python 3.10+ and NumPy.

    python3 film-score.py /path/to/score.wav

All notes, impulses, reflections and motors are generated locally. Cue times
are in seconds. Four beats per bar at 120 BPM, twelve frames per beat.
"""
import argparse
import wave
from pathlib import Path
import numpy as np

SR, DURATION = 48000, 48
TAU = 2 * np.pi
rng = np.random.default_rng(2707)
mix = np.zeros((SR * DURATION, 2))
send = np.zeros(len(mix))


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def contour(t, points):
    return np.interp(t, *zip(*points))


def envelope(t, attack, release):
    return np.sin(0.25 * TAU * np.minimum(1, np.minimum(t / attack, (t[-1] - t) / release))) ** 2


def rms(x):
    return np.sqrt(np.mean(x * x))


def colour(x, low, high):
    """Zero phase band shaping, soft edges to avoid ringing."""
    f = np.fft.rfftfreq(len(x), 1/SR)
    gain = (1 + (low / np.maximum(0.1, f)) ** 4) * (1 + (f / high) ** 6)
    return np.fft.irfft(np.fft.rfft(x) / np.sqrt(gain), n=len(x))


def air(t, low, high):
    x = colour(rng.normal(size=len(t)), low, high)
    return x / max(rms(x), 1e-8)


def conv(x, h):
    n = 1 << (len(x) + len(h) - 2).bit_length()
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(h, n), n)


def add(at, x, pan=0., room=0.):
    i = round(at * SR)
    take = slice(max(0, -i), min(len(x), len(mix)-i))
    out = slice(max(0, i), min(len(mix), i + len(x)))
    if isinstance(pan, np.ndarray):
        pan = pan[take]
    angle = (pan + 1) * TAU / 8
    mix[out, 0] += x[take] * np.cos(angle)
    mix[out, 1] += x[take] * np.sin(angle)
    if room:
        send[out] += x[take] * room


def hz(note):
    return 440 * (2 ** ((note - 69) / 12))


def pad(at, notes, duration, volume):
    """Two independent bowed desks with slow, uncorrelated tuning drift."""
    t = clock(duration + 1.35)
    for i, note in enumerate(notes):
        for side in (-1, 1):
            f = hz(note) * (1 + side * rng.uniform(.001, .0034))
            pitch = TAU*f*t + rng.uniform(0, TAU)
            pitch += .46*np.sin(TAU*rng.uniform(.3, .68)*t)
            pitch += .09*np.sin(TAU*rng.uniform(4.8, 5.6)*t)
            tone = np.sin(pitch) + .37*np.sin(2*pitch) + .17*np.sin(3*pitch) + .095*np.sin(5*pitch)
            amp = .84 + .16*np.sin(TAU*rng.uniform(.09, .43)*t)
            tone *= amp * volume * envelope(t, min(duration*.52, 1.45), 1.6)
            add(at + rng.uniform(-.08, .02), tone / (1 + .13*i), .64*side, .38)


def keys(at, note, volume, pan=0., muted=False):
    t = clock(.49 if muted else 2.78)
    f = hz(note)
    x = TAU*f*t + .035*np.sin(27*t)
    damp = 5.2 if muted else 1
    tone = sum(a*np.sin(x*r)*np.exp(-speed*t*damp) for r, a, speed in
               [(1, 1, 1.83), (2.002, .34, 2.9), (3.007, .21, 4.3), (5.013, .06, 6.4), (7.01, .027, 8)])
    tone += .095 * air(t, 640, 3600) * np.exp(-90*t)
    tone *= volume * envelope(t, .004, .18)
    add(at, tone, pan, .53)
    if not muted:
        for delay, scale, side in [(.375, .225, .54), (.75, .115, -.56), (1.125, .061, .58)]:
            add(at + delay, tone*scale, side, .65)


def bass(at, note, length, volume):
    t = clock(length)
    x = TAU*(hz(note)*t + .035*(1-np.exp(-98*t)))
    body = np.sin(x) + .44*np.sin(2*x) + .25*np.sin(3*x)*np.exp(-3.2*t)
    body += .26*np.sin(5*x) * np.exp(-14*t)
    add(at, np.tanh(body*1.43) * volume * envelope(t, .015, min(.2, length*.34)))


def sweep(at, length, volume, reverse=False, bright=1.):
    t = clock(length)
    phase = t / length
    peak = .94 if reverse else .28
    env = np.where(phase < peak, phase / peak, (1-phase) / (1-peak))**1.8
    for side in (-1, 1):
        wind = air(t, 100, 520*bright) + .42*air(t, 900, 5300*bright)*env
        add(at, wind*env*volume, side*(phase*1.8-.9), .35)


def thump(at, volume, scale=1., impact=False):
    t = clock(2.1 if impact else .53)
    bend = .18 if impact else .036
    phase = TAU * scale * (43*t + 105*bend*(1-np.exp(-t/bend)))
    body = np.sin(phase) + .28*np.sin(2*phase)*np.exp(-9*t)
    body = np.tanh(1.36*body) * np.exp(-(2.86 if impact else 9.7)*t)
    body += .34 * air(t, 260, 2700) * np.exp(-92*t)
    add(at, body * volume * envelope(t, .0015, .084), 0., .19 if impact else .05)
    if impact:
        tail = air(t, 75, 410) + .33*air(t, 980, 6100)
        add(at, volume*.26*tail*np.exp(-3.2*t)*envelope(t, .012, .5), -.08, .78)


def strike(at, volume, pitch=1., pan=0., metal=False):
    t = clock(.41)
    phase = TAU*pitch*(167*t+.69*(1-np.exp(-112*t)))
    body = (np.sin(phase)+.43*np.sin(1.64*phase))*np.exp(-20*t)
    skin = air(t, 900, 5600)*np.exp(-17*t)
    if metal:
        skin = .72*air(t, 3200, 9700)*np.exp(-44*t)
        body = .55*sum(np.sin(phase*n) for n in (4.3, 7.5, 11.6))*np.exp(-74*t)
    add(at, (body + skin*.56)*volume*envelope(t, .001, .13), pan, .55)


def pulse_train(rpm, cylinders, high):
    """Alternating cylinder banks drive short, damped exhaust responses.

    Fractional sample firing times keep pitch clean while cranking and under
    load. Bank imbalance and fine crank-speed variations break exact loops.
    """
    phase = np.cumsum(rpm) * cylinders / (120*SR)
    events = np.arange(1, int(phase[-1]))
    samples = np.interp(events, phase, np.arange(len(phase)))
    engine = np.zeros(len(phase))
    response_t = clock(.068)
    weights = rng.uniform(.8, 1.19, cylinders)
    for bank in (0, 1):
        position = samples[bank::2] + rng.normal(0, 1.15, len(samples[bank::2]))
        idx = np.floor(position).astype(int)
        amp = weights[events[bank::2] % cylinders] * rng.uniform(.86, 1.14, len(idx))
        pulse = np.zeros_like(engine)
        np.add.at(pulse, idx, amp*(1-(position-idx)))
        np.add.at(pulse, idx+1, amp*(position-idx))
        t = response_t
        impulse = .15*air(t, 300, 5700) * np.exp(-410*t)
        for f, gain, decay in [(90,.74,120), (170,.68,140), (293,.42,165), (480,.28,205),
                               (795,.23,230), (1270,.17,320), (2430,.108,350), (3880,.057,450)]:
            pitch = f * (1 + .157*bank) * (1.26 if high else 1)
            impulse += gain*np.sin(TAU*pitch*t)*np.exp(-decay*t)
        engine += conv(pulse, impulse*envelope(t, .00012, .009))[:len(engine)] * (1-.27*bank)
    return engine, phase


def motor(at, curve, volume, cylinders=6, fly=0, cabin=False):
    t = clock(curve[-1][0]-at)
    absolute = at + t
    times, values, gain = np.array(curve).T
    rpm = np.interp(absolute, times, values)
    amp = np.interp(absolute, times, gain)
    pan = .042*np.sin(6*t)
    if fly:
        centre = 27 if at < 30 else 40.82
        distance = (absolute-centre)/.112
        movement = distance / np.sqrt(1+distance**2)
        rpm = rpm / (1 + .153*movement)
        pan = fly*.86*movement
        amp *= (1+distance**2)**(-.32)
    rpm *= (1 + .004*air(t, 5, 36) + .0015*air(t, 28, 140))
    if at <= 12.2:
        rpm *= 1+.042*air(t, 3, 22)*np.clip(1.34-t, 0, 1)
    raw, phase = pulse_train(rpm, cylinders, cylinders==8)
    firing = TAU*phase
    engine = .84*np.tanh(raw*1.26) + .22*np.sin(firing) + .143*np.sin(firing*.5)
    engine += .084*np.sin(firing*1.5 + .3*np.sin(40*t))
    engine += .12*air(t, 100, 2550) * (1 + .43*np.sin(firing))
    engine += .116*air(t, 90, 440)
    engine = colour(engine, 37, 1480 if cabin else 6850)
    if cabin:
        engine += .156*np.sin(firing/3) + .046*np.sin(firing*4.076)
    amp *= volume*envelope(t, .025, .066)
    add(at, amp*engine, pan, .135 if cabin else .28)
    for side, offset, level in [(1, .018, .17), (-1, .033, .14), (-1, .092, .082), (1, .122, .067)]:
        add(at+offset, level*amp*engine, side*.81)


def sound_design():
    # Air above the city, low mechanical resonance indoors, return to the roof.
    for at, length, level in [(-1, 5.44, .011), (3.68, 8.26, .008), (41.31, 6.69, .015)]:
        t = clock(length)
        for side in (-1, 1):
            airbed = air(t, 67, 310) + .38*air(t, 690, 3210)
            add(at, level*airbed*envelope(t, .6, 1.5), side*.8)
    for at, length, vol in [(3.45,.96,.065),(7.66,.68,.052),(9.66,.51,.044),(11.5,.6,.045),
                            (21.72,.45,.072),(25.6,.58,.057),(26.6,.95,.13),(27.78,.5,.075),
                            (31.7,.54,.056),(35.45,.78,.095),(40.5,.91,.125)]:
        sweep(at, length, vol)
    # Ignition switch, starter drive, splutter, then the throttle blip.
    for at, vol, pitch in [(12,.12,.67),(12.067,.065,1.4),(12.31,.077,.84),(12.79,.064,.64)]:
        strike(at, vol, pitch, -.18, True)
    t = clock(.58)
    starter = .31*air(t, 72, 1320) + .14*np.sin(TAU*(472*t + 114*t*t) + 2*np.sin(82*t))
    add(12.29, starter*.24*(.75+.23*np.sin(66*t))*envelope(t,.022,.06),-.14,.28)
    motor(12.54, [(12.54,370,.32),(12.8,880,.62),(12.94,1600,.85),(13.38,1050,.53),
                  (13.76,955,.49),(14.05,1150,.45),(14.37,3750,.92),(14.83,2140,.39),
                  (15.26,4850,1),(15.7,4200,.86),(15.96,4820,1),(16.17,2940,.93),
                  (16.55,3250,.78),(18,5040,.94),(19.46,6640,1),(19.55,5750,.17),
                  (19.69,4210,.54),(19.81,4420,.92),(21.99,6320,.98),(22.08,6350,.28)], .215)
    motor(21.96, [(21.96,6270,.76),(22.96,6850,1),(23.05,5820,.11),(23.17,4690,.58),
                  (23.24,4710,.93),(25.97,5930,.88),(26.13,6040,.51)], .202, cabin=True)
    for at in (19.5, 23., 29.94, 33.8, 37.49):
        strike(at,.105,.64,.135,True)
        thump(at+.023,.094,1.49)
        t = clock(.18)
        add(at+.044, air(t, 95, 840)*.068*np.exp(-28*t)*envelope(t,.003,.05),-.2,.44)
    motor(25.71, [(25.71,5840,.61),(26.97,6220,1),(28.29,6710,.61)], .327, fly=1)
    motor(27.91, [(27.91,9400,.61),(28.4,10120,.77),(29.9,12800,.85),(29.99,10560,.17),
                 (30.08,9700,.79),(31.98,13100,.94),(32.14,11380,.18)], .196, cylinders=6)
    motor(31.94, [(31.94,6850,.44),(33.75,8500,.91),(33.87,6550,.21),(34,6110,.77),
                  (36.12,7880,.74)], .198, cylinders=8)
    motor(35.94, [(35.94,5440,.64),(37.45,6830,1),(37.55,5900,.16),
                  (37.67,4500,.93),(39.98,6110,1),(40.11,6190,.11)], .221)
    motor(39.81, [(39.81,6030,.57),(40.8,6440,1),(41.52,6770,.82),(42.65,5020,.21)], .354, fly=-1)
    # Road, tyre scrub, air and wet spray. Opposite sides are decorrelated.
    t = clock(26.3)
    pressure = contour(t, [(0,0),(.6,.42),(5.95,1),(6.04,.39),(10,.48),(10.8,.99),
                           (11.32,.45),(12.3,1),(15.92,1),(16.08,.71),(20.1,1),(25.2,1),(26.3,0)])
    for side in (-1, 1):
        wind = .026*air(t, 89, 640)+.014*air(t,750,5700)
        add(16, pressure*wind*envelope(t,.34,.6),side*.91)
        rain_t = clock(4.34)
        rain = air(rain_t, 650, 8100)*.026 + air(rain_t, 120, 1550)*.021
        add(31.83, rain*envelope(rain_t,.28,.33), side*.83)
        for _ in range(94):
            drop_t = clock(.038)
            drop = np.sin(TAU*rng.uniform(1450,4500)*drop_t)*np.exp(-240*drop_t)
            add(rng.uniform(32,36), drop*rng.uniform(.006,.046)*envelope(drop_t,.0004,.005),side)
    t = clock(.94)
    squeal = np.sin(TAU*np.cumsum(940+170*t+37*air(t,10,91))/SR)
    add(16.01, (.023*squeal+.048*air(t, 860,2790))*envelope(t,.09,.62),.14,.35)


def music():
    # A rising ninth over D minor returns as the final open voicing.
    chords = {
        'd': (26, [50,57,65,76]), 'b': (22, [53,58,62,69]), 'f': (29, [48,57,65,67]),
        'c': (24, [48,55,62,64]), 'g': (31, [50,58,65,69]), 'a': (21, [52,57,62,67]),
    }
    for at, name, duration in [(0,'d',4),(4,'b',4),(8,'f',2),(10,'c',1.25),(14,'a',2)]:
        root, notes = chords[name]
        pad(at, notes, duration, .026)
        bass(at, root+12, duration, .067)
    for at, note in [(.44,69),(1.5,76),(2.25,77),(3,74),(4.5,69),(6,72),(7.25,65),
                     (8.5,67),(9.5,69),(10,64),(10.75,62),(42,69),(42.75,76),(43.5,77),(44,74)]:
        keys(at, note, .083, rng.uniform(-.28, .28))
    for i in range(16):
        held = 38 if i<8 else 34
        bass(4+i*.5, held, .32, .057+i*.002)
        if i%4 == 2:
            strike(4+i*.5, .035+i*.002, .76)
    for k, name in enumerate('dbfcgab cdfbc'.replace(' ','')):
        start = 16+2*k
        root, notes = chords[name]
        pad(start, notes, 1.89, .024 if k < 8 else .029)
        for j, offset in enumerate([0, .375, .75, 1., 1.5, 1.75]):
            when = start+offset
            bass(when, root+(12 if j in [1,5] else 0), .2 if j in [2,4,5] else .33, .138 if j==0 else .103)
            keys(when+.013, notes[[0,1,2,1,3,2][j]], .058 if k not in (3,4) else .038,
                 .37*(-1)**j, muted=True)
        for offset in ([0,.75,1.5] if k%2==0 else [0,.5,1.375,1.75]):
            thump(start+offset, .208 if offset==0 else .159)
        strike(start+1, .125, .89, -.06)
        strike(start+1.027, .065, 1.23, .32, True)
        for j in range(1,16,2 if k>5 else 4):
            strike(start+j*.125, rng.uniform(.021,.053), rng.uniform(1,1.72), .4*(-1)**(j//2), True)
    for at in [0,4,8,12.83,16,22,28,32,36,40.82,42,46]:
        thump(at,.195 if at not in (0,4,46) else .13,.81,True)
    for at in [8,12,16,22,26,28,32,36,40.82,42]:
        sweep(at-1.6,1.61,.054,True)
    pad(41.8, [50,57,62,65,76], 4.5,.031)
    bass(42,26,4.7,.109)
    keys(46,50,.128)


def render(output):
    music()
    sound_design()
    for ch in (0, 1):
        t = clock(2.53)
        ir = air(t, 186, 4840)*np.exp(-3.9*t)*envelope(t,.054,.36)
        wet = conv(send, ir/np.linalg.norm(ir))[:len(send)]
        mix[:, ch] += .44*wet
        mix[:, ch] = colour(mix[:,ch], 28, 17100)
    mix[:] *= envelope(clock(DURATION),.073,1.33)[:,None]
    master = np.tanh(mix*1.45)
    master *= .78 / np.max(np.abs(master))
    assert np.isfinite(master).all()
    print("Per-channel RMS dBFS", 20*np.log10(np.sqrt(np.mean(master**2, axis=0))))
    print("Stereo correlation", np.corrcoef(master.T)[0,1])
    with wave.open(str(output), 'wb') as wav:
        wav.setparams((2, 3, SR, DURATION*SR, 'NONE', 'PCM'))
        for block in np.split(master, DURATION):
            dither = rng.random(block.shape) - rng.random(block.shape)
            samples = np.rint(block*8388607 + dither).astype('<i4')
            wav.writeframes(samples.view('u1').reshape(-1,4)[:,:3].tobytes())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    render(parser.parse_args().output)
