#!/usr/bin/env python3
"""APEX 车库、雨街、廊桥和山路，24 fps 轨迹 -> 48 kHz / 24-bit 双声道，无配乐。

    python3 experiments/stock-car/wake-sound.py output/stock-car/Passage/wake.json output/stock-car/Passage/wake.wav

Wet street recording by TRP, https://freesound.org/people/TRP/sounds/616807/
(CC0, filtered and mixed). Other sounds are synthesized locally.
"""
import argparse
import json
import runpy
import subprocess
import wave
from itertools import groupby
from pathlib import Path
from types import SimpleNamespace

import numpy as np

HERE = Path(__file__).resolve().parent
s = SimpleNamespace(**runpy.run_path(str(HERE / "film-score.py")))
SR, FPS = s.SR, 24
SPF = SR // FPS
CUT = round(.018 * SR)

# Engine, road, microphone wind levels for each camera mount.
LEVELS = {
    "chase": (1.03, .92, .34), "wheel": (.62, 1.18, .49), "side": (1.03, .83, .28),
    "top": (1.16, .93, .11), "pass": (1.28, 1.14, .064), "cabin": (.57, .26, .105),
    "lamp": (.93, .85, .29), "driver": (.93, .76, .34), "reverse": (.87, .59, .24),
    "pillar": (1.13, .85, .14), "tow": (.74, .82, .39), "exit": (1.22, .92, .22),
    "ridge": (1.45, .71, .20), "bonnet": (.87, .92, .41), "mirror": (.81, .83, .33),
    "climb": (1.28, 1.02, .32), "sweep": (1.51, .75, .25),
}

GARAGE = {
    "lampA": (1.07, .32, .053), "lampB": (1.04, .42, .055), "bay": (1.16, .5, .064),
    "helmet": (.83, .54, .076), "wheel": (.89, 1.27, .096), "door": (1.12, .9, .15),
}

# Approximate horizontal viewing directions (s, x) from passage-launch.ts.
GARAGE_AIM = {
    "lampA": (.88, -.47), "lampB": (-.96, .27), "bay": (-.78, .63),
    "helmet": (-.34, .94), "wheel": (.096, .995), "door": (.94, .35),
}


def unit(x):
    return x / max(s.rms(x), 1e-8)


def ramp(x):
    return .5 - .5 * np.cos(np.pi * np.clip(x, 0, 1))


def wet_street(t):
    """Isolate tyre hiss from two real passes. Keep the stereo rain floor separate."""
    audio = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(HERE / "recordings" / "616807.mp3"),
        "-f", "f32le", "-ac", "2", "-ar", str(SR), "pipe:1"
    ])
    street = np.frombuffer(audio, "<f4").reshape(-1, 2)

    def strip(offset, length, channel, low, high, speed):
        clip = street[round(offset*SR):round((offset+length)*SR), channel]
        sample = unit(s.colour(clip, low, high))
        # Reduce the original passing car's envelope. The puddles and camera
        # distances on this road will supply a new one.
        points = np.arange(0, len(sample), SR//32)
        power = np.add.reduceat(sample**2, points) / (SR//32)
        sample /= np.interp(np.arange(len(sample)), points + SR//64, .4 + power)**.36
        # Overlap two passes of the clip. Change speed with a slightly varying
        # read head to keep the two cars and both sides of the mic independent.
        cursor = np.cumsum(speed)
        period = len(sample) - round(.48 * SR)
        pos = cursor % period
        w = ramp(pos / (len(sample)-period))
        return (np.interp(pos, np.arange(len(sample)), sample)*w
                + np.interp(pos+period, np.arange(len(sample)), sample)*(1-w))

    road = [strip(start, length, ch, 320, 8200, speed + .014*s.air(t, .4, 2.1))
            for ch, (start, length, speed) in enumerate([(24.19, 4.2, 1.14), (6.41, 3.12, 1.08)])]
    rain = np.stack([strip(12.3, 6, ch, 290, 9700, np.full(len(t), .96))
                     for ch in range(2)], axis=1)
    return road, rain


def motor(t, speed, blue, wet):
    # The M4's third-gear dash in passage-street.ts displays 204 rpm per m/s.
    # Other takes stay in second, using the ratios from flying-lap-plan.ts.
    ratio = 204 if wet else 7200 / 29.88
    rpm = speed * (ratio if blue else 251)
    rpm *= 1 + .0035*s.air(t, 3, 28) + .0015*s.air(t, 30, 120)
    raw, phase = s.pulse_train(rpm, 6 if blue else 8, not blue)
    pulse = np.sin(s.TAU*phase)
    load = np.clip((np.gradient(speed)*SR - .5) * .14, -.34, .34)
    body = unit(s.colour(np.tanh(1.4 * raw), 38, 1850 if blue else 3540))
    vent = unit(s.colour(raw, 680, 4300 if blue else 7150))
    vent += s.air(t, 450, 4200) * (.65 + .48*pulse)
    growl = s.air(t, 55, 400) * (1 + .38*np.sin(s.TAU*phase/(3 if blue else 4)))
    chest = unit(s.colour(raw, 39, 172))
    engine = .57*body + (.18 + .26*load)*vent + .52*growl + .34*chest
    return unit(engine) * (1 + load + .055*s.air(t, 2, 16))


def ignition(t, speed, blue):
    """Relay, starter drive and the first uneven combustions of a cold start."""
    switch, release = (2.2, 7.9) if blue else (.45, 5.35)
    catch = switch + (.38 if blue else .31)
    at = t - switch
    starter = ramp((at-.058)/.035)*ramp((catch+.062-t)/.1)
    shaft = s.TAU * np.cumsum(325 + 133*ramp(at/.36) + 51*np.sin(72*at))/SR
    sound = starter * (.63+.28*np.sin(72*at)) * (
        .24*np.sin(shaft) + .11*np.sin(2*shaft) + .32*s.air(t, 115, 1520))
    for moment, level in [(switch, .67), (switch+.047, .43), (release-.15, .38)]:
        u = s.clock(.062)
        tick = .81*s.air(u, 1720, 7300)*np.exp(-463*u) + s.air(u, 135, 930)*np.exp(-130*u)
        start = round(SR*moment)
        sound[start:start+len(u)] += level*tick*s.envelope(u, .0004, .01)

    # After the flare the clutch holds a small amount of slip, then the
    # engine locks to first gear. No false upshift in the garage.
    idle, flare = (927, 1860) if blue else (1140, 2230)
    elapsed = t - catch
    rpm = 260 + (flare-260)*ramp(elapsed/.22) - (flare-idle)*ramp((elapsed-.22)/.84)
    drive = ramp((t-release+.24)/.39)
    slip = 1630 + 467*ramp((t-release)/1.14)
    rpm += (slip-idle)*drive
    rpm += np.maximum(0, speed*(356 if blue else 374) - slip)
    rpm *= 1 + (.019-.014*drive)*s.air(t, 2, 27)
    raw, phase = s.pulse_train(rpm, 6 if blue else 8, not blue)
    pulse = np.sin(s.TAU*phase)
    body = unit(s.colour(np.tanh(1.46*raw), 44, 2840 if blue else 4290))
    bass = unit(s.colour(raw, 37, 168))
    exhaust = .63*body + (.46 if blue else .32)*bass + .36*s.air(t, 58, 400)
    exhaust += (.15 + .095*drive)*s.air(t, 423, 3270)*(1 + .54*pulse)
    attack = ramp((elapsed+.019)/.047)
    burst = .92*ramp((.83-elapsed)/.66)
    pressure = attack*(.43 + burst + .76*drive + .058*s.air(t, 5, 35))
    return sound + pressure*exhaust


def garage_taps(signal, send):
    """Early concrete returns and a short diffuse field behind the engines."""
    for ch in range(2):
        u = s.clock(.36)
        tail = s.air(u, 93, 3200)*np.exp(-18*u)*ramp((u-.008)/.033)
        response = .39*tail/np.linalg.norm(tail)
        for delay, gain in [(.012, .32), (.023, .25), (.042, .17), (.062, .12)]:
            response[round(SR*(delay+.0028*ch))] += gain
        signal[:, ch] += s.conv(send, response)[:len(send)]


def glass(t, plume):
    """Small water impacts on glass and softer, lower hits against the cowl."""
    out = np.zeros((len(t), 2))
    for rate, low, high, decay in [(5300, 1560, 8800, 470), (735, 460, 3600, 218),
                                    (106, 140, 1500, 110)]:
        for side in range(2):
            hits = s.rng.random(len(t)) < (rate / SR)*(.003 + plume)
            amplitudes = s.rng.lognormal(-.2, .59, hits.sum())
            strikes = np.zeros(len(t))
            strikes[hits] = np.minimum(amplitudes, 3.1)
            u = s.clock(.04)
            tap = s.air(u, low, high) * np.exp(-u*decay) * s.envelope(u, .00015, .01)
            sound = s.conv(strikes, tap)[:len(t)]
            sound /= max(s.rms(sound[plume > .8]), 1e-8)
            out[:, side] += sound
            out[10:, 1-side] += .42*sound[:-10]
    return out


def water(s_coord):
    # Same puddle edges and axle offsets as wake-mist.ts. Each axle follows
    # the same patch, independently of camera or a cut into the following car.
    value = 0
    for offset in (1.38, -1.40):
        p = s_coord + offset
        value += .5*ramp((p-29)/6)*ramp((55-p)/10)
    return value


def joints(t, station):
    # light-gallery.ts maps 390 m of deck from s = -66. Both axles cross
    # each expansion joint at their own times, even on a changing throttle.
    impulse = np.zeros(len(t))
    for axle in (1.38, -1.4):
        bay = np.floor((station + axle + 66 + 1.76 - 10.92) / 21.84)
        crossings = np.flatnonzero(np.diff(bay)) + 1
        impulse[crossings] = s.rng.uniform(.73, 1.15, len(crossings))
    u = s.clock(.13)
    contact = s.air(u, 95, 860)*np.exp(-66*u) + .77*s.air(u, 1600, 5800)*np.exp(-328*u)
    contact += .74*np.sin(s.TAU*89*u)*np.exp(-33*u)
    return s.conv(impulse, contact*s.envelope(u, .0007, .022))[:len(t)]


def gravel(t, speed):
    # A sparse low knock against the underbody over the much more frequent
    # impacts of small grit in the wheel wells, both driven by distance.
    track = np.zeros(len(t))
    for rate, low, high, decay, gain in [(28, 1420, 9300, 530, .19),
                                         (5, 380, 4560, 216, .21), (.78, 113, 980, 102, .12)]:
        hits = s.rng.random(len(t)) < speed*rate/SR
        stones = np.zeros(len(t))
        stones[hits] = np.minimum(2.5, s.rng.lognormal(-.12, .48, hits.sum()))
        u = s.clock(.05)
        strike = s.air(u, low, high)*np.exp(-decay*u)*s.envelope(u, .0003, .009)
        track += gain*unit(s.conv(stones, strike)[:len(t)])
    return track


def gallery(signal, under_roof):
    # A side-open gallery. The solid wall to the right has a stronger first
    # return. Gating the send lets the space decay after the roof ends.
    send = signal.mean(axis=1)*under_roof
    for ch in range(2):
        u = s.clock(.57)
        tail = s.air(u, 155, 3400)*np.exp(-12*u)*ramp((u-.031)/.071)
        response = .32*tail / np.linalg.norm(tail)
        for delay, gain in [(.028, .32), (.036, .24), (.061, .18), (.093, .13)]:
            response[round(SR*(delay+.006*(1-ch)))] += gain*(1 if ch else .63)
        signal[:, ch] += s.conv(send, response)[:len(send)]


def render(frames):
    times = np.array([frame["t"] for frame in frames])
    if (not len(times) or not 0 <= times[0] <= .5/FPS or
            not np.allclose(np.diff(times), 1/FPS, atol=1e-5)):
        raise ValueError("Expected consecutive 24 fps take frames")
    shots = {frame["shot"] for frame in frames}
    garage = "lampA" in shots
    wet = not garage and "cabin" in shots
    bridge, mountain = "pillar" in shots, "ridge" in shots
    levels = GARAGE if garage else LEVELS
    if sum((wet, bridge, mountain, garage)) != 1 or not shots <= levels.keys():
        raise ValueError(f"Unknown or mixed passage: {shots}")
    t = s.clock(len(frames) / FPS)

    def curve(key):
        return np.interp(t, times, [frame[key] for frame in frames])

    if wet:
        road, rain = wet_street(t)
        # Windshield surge in passage-street.ts.
        spray = ramp((t-1.81)/.61) * ramp((3.60-t)/.95)
        impacts = glass(t, spray)
    motors, tyres = [], []
    for i, key in enumerate(("v", "w")):
        speed = curve(key)
        station = curve("b" if i else "a")
        motors.append(ignition(t, speed, i) if garage else motor(t, speed, i, wet))
        rubber = .23*s.air(t, 195, 4100) + .48*s.air(t, 78, 480)
        if wet:
            pool = water(station)
            rubber += (.38 + .66*pool)*road[i] + .93*pool*s.air(t, 88, 460)
        elif bridge:
            rubber += 1.43*joints(t, station)
        elif mountain:
            rubber += gravel(t, speed) + .39*s.air(t, 60, 860)*(1 + .21*s.air(t, 3, 14))
        elif garage:
            # Brief compression of dry rubber when the car leaves its mark.
            roll = t - (7.9 if i else 5.35)
            contact = ramp(roll/.08)*ramp((.64-roll)/.46)
            rubber += 1.28*contact*s.air(t, 340, 2860)
            tyres.append(rubber*((speed / 17)**1.2 + .31*contact))
            continue
        tyres.append(rubber * (speed / 22)**1.25)
    wind = np.stack([.52*s.air(t, 45, 210) + .31*s.air(t, 225, 1220)
                     for _ in range(2)], axis=1)
    samples = np.arange(len(t))
    output = np.zeros_like(wind)
    roof = np.zeros(len(t))
    if garage:
        room_send = np.zeros(len(t))
    first = 0
    for shot, group in groupby(frames, key=lambda frame: frame["shot"]):
        end = first + len(list(group))
        start_sample, end_sample = first*SPF, end*SPF
        span = slice(max(0, start_sample-CUT), min(len(t), end_sample+CUT))
        x = samples[span]
        blend = ramp((CUT+x-start_sample)/(2*CUT)) * ramp((CUT+end_sample-x)/(2*CUT))
        block = np.zeros((len(x), 2))

        def mic(key):
            return np.interp(t[span], times[first:end], [f[key] for f in frames[first:end]])

        mx, my, ms = mic("camX"), mic("camY"), mic("camS")
        cabin = shot == "cabin" and wet
        engine_gain, tyre_gain, level = levels[shot]
        if bridge:
            roof[span] += blend*ramp((156-ms)/13)
        for i, (pos, lane) in enumerate([("a", "da"), ("b", "db")]):
            z = mic(pos)
            dz, dx = z-ms, mic(lane)-mx
            # Low-frequency height profile of crosscut-mountain.ts.
            ground = 1.36*np.sin(z*.061+.3) + .24*np.sin(z*.17) + .012*z if mountain else 0
            r = np.sqrt(dz**2 + dx**2 + (my-ground-.53)**2 + 1.05)
            if garage:
                view_s, view_x = GARAGE_AIM[shot]
                pan = (dx*view_s - dz*view_x) / r
            elif shot in ("side", "pillar", "top"):
                pan = -dz / r
            elif shot == "pass":
                pan = (-.94*dx - .34*dz) / r
            elif shot in ("mirror", "climb", "reverse", "lamp"):
                pan = -dx / r
            elif shot in ("ridge", "sweep"):
                pan = (.34*dx + .93*dz) / r
            else:
                pan = dx / r
            if cabin:
                pan = .22*pan
            gain = (4 / (r+2.5))**(.95 if shot == "pass" else .75)
            # Propagation delay changes pitch naturally on the stationary mic.
            # Keep both engines running across edits. Filter the whole vehicle
            # before the stereo paths diverge, then add the first reflections.
            local = slice(max(0, x[0]-SR//2), x[-1]+1)
            source = engine_gain*motors[i][local] + tyre_gain*tyres[i][local]
            if cabin:
                source = s.colour(source, 38, 1270 if i else 550)
            elif shot in ("top", "ridge", "sweep", "bay"):
                source = s.colour(source, 50, 4600)
            elif shot == "pillar":
                # Line of sight crosses the openings on the left. The solid
                # piers at x=-5.82 m roll off higher frequencies as they pass.
                crossing = ms + dz*(-5.82-mx)/dx
                offset = abs((crossing+4.5+2.73) % 5.46 - 2.73)
                occlusion = ramp((1.04-offset)/.75)
            index = np.arange(len(source))
            for ch, sign in enumerate((-1, 1)):
                direct = x - local.start - SR * (r/343 - .00029*pan*sign)
                result = np.interp(direct, index, source, left=0)
                if shot == "pillar":
                    result -= .82*occlusion*s.colour(result, 442, 16600)
                echo = (.0035 + .001*sign if cabin else .017 + .006*sign)
                if mountain:
                    echo = .113 + .028*sign
                if not garage:
                    result += .18*np.interp(direct - echo*SR, index, source, left=0)
                ray = gain * np.sqrt(.5 + .4*sign*pan) * result
                block[:, ch] += ray
                if garage:
                    room_send[span] += .5*ray*blend*ramp((32-z)/6)
        block += level*wind[span]
        if cabin:
            block += .02*rain[span]
            block += .10*impacts[span] + .17*rain[span]*spray[span, None]
        elif wet:
            block += (.041 + level*.11)*rain[span]
        output[span] += blend[:, None]*block
        first = end
    if bridge:
        gallery(output, roof)
    if garage:
        garage_taps(output, room_send)
    # Short safety fades for dropping this stem on a 24 fps feature timeline.
    output *= s.envelope(t, .012, .045)[:, None]
    return .865 * np.tanh(.146*unit(output))


def write_wav(path, signal):
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = np.rint(signal * 8388607).astype("<i4")
    with wave.open(str(path), "wb") as target:
        target.setparams((2, 3, SR, len(signal), "NONE", "PCM"))
        target.writeframes(pcm.view("u1").reshape(-1, 4)[:, :3].tobytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("take", type=Path)
    parser.add_argument("wav", type=Path)
    args = parser.parse_args()
    signal = render(json.loads(args.take.read_text()))
    if not np.isfinite(signal).all():
        raise ValueError("Invalid signal")
    write_wav(args.wav, signal)
    print(f"{args.wav}  {len(signal)} samples  {SR} Hz stereo")
