#!/usr/bin/env python3
"""Render Last Light with the Shanghai car field. Requires NumPy and ffmpeg.

    python3 grid-score.py ../../output/stock-car/assets/shanghai-racing.aac

Requires Node and the same dependencies as build.mjs. replay-score.mjs follows
the edit and the driven path. Engine speeds are sound design, not telemetry.
"""
import argparse
import json
from pathlib import Path
import runpy
import subprocess
from types import SimpleNamespace

import numpy as np


def recordings(sr, output, cue):
    # rfhache, Brazil 2007, CC BY 4.0. See the source links in sources.mjs.
    def decode(name):
        path = Path(__file__).with_name('recordings') / (str(name) + '.mp3')
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ar', str(sr),
                              '-ac', '2', '-f', 'f32le', '-'], check=True, stdout=subprocess.PIPE)
        return np.frombuffer(raw.stdout, dtype='<f4').reshape(-1, 2)

    def place(dest, when, src, start, length, levels):
        a, b, n = (round(t*sr) for t in (when, start, length))
        envelope = np.interp(np.arange(n)/sr, *zip(*levels))
        dest[a:a+n] += src[b:b+n] * envelope[:, None]

    grid, brake = decode(60051), decode(44289)
    film = np.zeros((48*sr, 2))
    # The recorded grid has a long, already revving plateau at 89–93 s.
    # Fade it down before the clutch bite. Put the break around 93.8 on
    # first movement. The distant brake recording tails out on the aerial.
    launch = [(0,0), (1,.035), (2.55,.09), (2.96,.025), (3,.055), (3.25,1.02),
              (5.6,1.05), (7.4,.85), (9.32,.47), (9.91,.065), (10.5,0)]
    place(film, cue.bite - 3, grid, 90.8, 10.5, launch)
    place(film, 25.94, brake, .65, 2.65, [(0,0), (.55,.29), (1.7,.146), (2.37,.132), (2.65,0)])

    live = np.zeros((24*sr, 2))
    place(live, 2 + cue.bite - cue.release, grid, 90.8, 10.5, launch)
    place(live, 12.6, brake, 0, 6.9, [(0,0), (.65,.74), (2.8,.8), (5,.64), (6.9,0)])
    place(live, 18, brake, 7.56, 6, [(0,0), (.8,.66), (2,.76), (4,.52), (6,0)])
    note = ('Brazil 2007 F1 recordings by rfhache, https://freesound.org/people/rfhache/sounds/60051/ '
            'and https://freesound.org/people/rfhache/sounds/44289/ - CC BY 4.0 '
            'https://creativecommons.org/licenses/by/4.0/ - excerpts edited and mixed by APEX')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '2',
                    '-i', '-', '-c:a', 'libmp3lame', '-b:a', '224k', '-metadata', 'comment=' + note,
                    str(output.with_name('shanghai-start.mp3'))],
                   input=np.tanh(live).astype('<f4').tobytes(), check=True)
    return film


def render(output):
    # Rebuild the original music stem, leaving the other film's effects out.
    s = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name('film-score.py'))))
    controls = subprocess.check_output(['node', str(Path(__file__).with_name('replay-score.mjs'))])
    cue = SimpleNamespace(**json.loads(controls))
    s.music()
    music = s.mix.copy()
    s.mix.fill(0)
    s.send.fill(0)
    sr = s.SR
    rng = s.rng

    def voice(grid, start, end, volume, pan, cabin=False, fly=False):
        t = s.clock(end - start)
        seconds = start + t
        controls = np.asarray(cue.notes[grid])
        when = np.arange(len(controls)) / cue.hz
        rpm = np.interp(seconds, when, controls[:,0]) * (1 + .012 * np.sin(4.2 * grid))
        gain = np.interp(seconds, when, controls[:,1]) / 1000 * s.contour(seconds, volume)
        if fly:
            z = (seconds - cue.stripe) / .098
            travel = z / np.sqrt(1 + z*z)
            pan = -.93 * travel
            rpm /= 1 + .202 * travel
            gain *= (1 + z*z)**(-.34)
        rpm *= 1 + .0042*s.air(t, 5, 46) + .002*np.sin(t*82)
        raw, phase = s.pulse_train(rpm, 6, False)
        firing = s.TAU * phase
        x = .83*np.tanh(raw*1.42) + .16*np.sin(firing/6) + .19*np.sin(firing/2)
        x += .23*np.sin(firing) + .084*np.sin(firing*2) + .046*np.sin(firing*3.19)
        x += .12*s.air(t, 135, 3500)*(1 + .47*np.sin(firing)) + .12*s.air(t, 85, 420)
        x = s.colour(x, 42, 1620 if cabin else 7150)
        if cabin:
            x += .15*np.sin(firing/3) + .06*np.sin(firing * 3.26)
        dry = x * gain * s.envelope(t, .047, .083)
        s.add(start, dry, pan, .082 if cabin else .19)
        if not cabin:
            for delay, side, level in [(.043, -.87, .24), (.091, .8, .17), (.134, -.61, .075)]:
                s.add(start + delay, dry * level, side)

    # Foreground pole car, then the two cars that remain in shot into T1.
    # Each voice keeps its own phase across cuts. The last starter is in pit lane.
    for i in range(19):
        start = [0, 3.94, 5.94, 7.94, 10][i] if i < 5 else 12.6 + .19*(i-5)
        side = (-1)**i
        pan = side * (.14 if not i else rng.uniform(.33, .82))
        strength = .229 / (1 + .245*i)
        volume = [(start, .065 if i else .088), (7,.183), (10.9,.15), (13,.147),
                  (15.51,.122), (16.04,.059), (cue.bite,.15), (16.3,.192),
                  (18,.187), (19.91,.181), (20.13,.325 if i == 2 else .106), (23,.138)]
        curve = [(at, level * strength / .2) for at, level in volume[1:] if at > start]
        voice(i, start, 23.06 if i < 6 else 20.14, [volume[0], *curve], pan)

    # A closed onboard perspective. Cut to the air above the circuit, then
    # alternate the two exhaust notes as the red car comes alongside.
    voice(2, 22.95, 26.06, [(23,.263), (24.96,.267), (26,.216)], .01, cabin=True)
    for i, pan in ((0,.04), (1,.45), (2,-.47), (3,-.67), (5,.69)):
        voice(i, 25.95, 32.08, [(26,.079), (28.4,.086), (28.55,.172 if i==2 else .073),
              (29.95,.156 if i==2 else .07), (30.05,.211 if i==1 else .074), (32,.109)], pan)
    voice(3, 31.94, 39.3, [(32,.207), (34.42,.158), (34.57,.135),
          (37.45,.128), (37.56,.238), (39.25,.181)], -.32)
    voice(5, 31.94, 39.3, [(32,.118), (34.5,.173), (37.45,.18), (39.25,.129)], .49)
    voice(0, 39.19, 41.28, [(39.25,.149), (40.46,.201), (cue.wheel,.169),
          (41.14,.142), (41.25,.07)], -.22)
    voice(2, 39.19, cue.wheel+.04, [(39.25,.104), (40.5,.057)], .47)
    voice(0, 41.22, 42.95, [(41.25,.415), (cue.stripe,.51), (42.875,.376)], 0, fly=True)
    voice(0, 42.81, 47.68, [(42.875,.13), (44.42,.123), (44.75,.068), (47.68,0)], -.16)

    for side in (-1, 1):
        t = s.clock(48)
        crowd = s.contour(t, [(0,.008), (12,.013), (15.9,.017), (16.4,.039), (19,.017),
                              (23,.004), (26,.012), (41.4,.017), (42.19,.052), (44,.026), (48,0)])
        s.add(0, crowd*(s.air(t, 310, 880)+.35*s.air(t, 910, 2090)), .9*side, .32)
        t = s.clock(1.6)
        spin = np.sin(s.TAU*np.cumsum(935 + 136*t + 43*s.air(t, 8, 115))/sr)
        s.add(cue.bite, (.024*spin + .048*s.air(t, 750, 2400))*s.envelope(t,.074,1.24), .59*side)
        t = s.clock(48)
        road = .029*s.air(t, 74, 510) + .013*s.air(t, 590, 4760)
        speed = np.array(cue.notes[2])[:,2] / 800
        wind = np.interp(t, np.arange(len(speed))/cue.hz, speed)
        near = s.contour(t, [(16,0),(19,.63),(22.96,.74),(23.06,1.4),(25.94,1.4),
                             (26.1,.26),(28.5,.29),(29,.83),(34.5,.72),(37.5,.59),(39.19,1),(39.28,.63),(40.5,0)])
        s.add(0, road * wind * near, .87*side)
    s.thump(cue.bite, .227, .93, True)
    s.sweep(cue.stripe - .22, .81, .089)
    for ch in range(2):
        t = s.clock(2.53)
        ir = s.air(t, 185, 4910)*np.exp(-4.1*t)*s.envelope(t,.055,.3)
        wet = s.conv(s.send, ir/np.linalg.norm(ir))[:len(s.send)]
        s.mix[:, ch] = s.colour(s.mix[:, ch] + .41*wet, 30, 16900)
    field = recordings(sr, output, cue)
    t = s.clock(48)
    bed = s.contour(t, [(0,.87), (6.8,.81), (8.1,.54), (11,.57), (15.5,.23), (15.97,.07),
            (cue.bite,.06), (17.1,.43), (22.94,.65), (23.12,.28), (25.92,.28), (26.4,.71),
            (32,.64), (36,.49), (39.2,.37), (39.65,.6), (41.12,.41), (41.86,.12), (42.2,.34), (42.9,.92)])
    dry = s.contour(t, [(0,1), (15.4,1), (16.02,.63), (cue.bite,1), (16.5,.77),
            (19,.67), (22,.79), (23,1), (26,1), (28,.94), (30,1), (48,1)])
    mix = music*bed[:,None] + s.mix*dry[:,None] + field
    master = np.tanh(1.49*mix) * s.envelope(s.clock(48),.073,1.33)[:,None]
    master *= .8/np.max(np.abs(master))
    assert np.isfinite(master).all() and master.shape == (sr * 48, 2)
    # ADTS directly, so export.ts can skip one encoder priming unit and
    # remux 2,250 complete AAC frames without resampling or re-encoding.
    encoded = subprocess.run([
        'ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '2', '-i', '-',
        '-c:a', 'aac', '-profile:a', 'aac_low', '-b:a', '320k', '-f', 'adts', '-',
    ], input=master.astype('<f4').tobytes(), stdout=subprocess.PIPE, check=True).stdout
    p = 0
    for _ in range(2251):
        assert encoded[p:p+3] == bytes((255,241,76))
        size = (int.from_bytes(encoded[p+3:p+6], 'big') >> 5) & 8191
        assert size > 7
        p += size
    assert p == len(encoded)
    output.write_bytes(encoded)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    render(parser.parse_args().output)
