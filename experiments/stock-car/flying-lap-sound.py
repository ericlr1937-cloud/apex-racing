#!/usr/bin/env python3
"""APEX / Flying Lap. python3 -B flying-lap-sound.py take.json OUTPUT_DIR

The two 48 kHz stereo prints use the same continuous race recording. Music,
engines, tyres and spot effects are synthesized locally. The two crowd takes
are CC0 excerpts documented in recordings/crosswind.md. Requires NumPy and
ffmpeg. No downloads. RPM and gear events come from the picture simulation.
"""
import argparse
import json
from pathlib import Path
import runpy
from types import SimpleNamespace
import wave

import numpy as np


old = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name('last-frame-sound.py'))))
s, fx = old.s, old.fx
SR, TAU = s.SR, s.TAU
CREDIT = old.CREDIT.replace('Last Frame', 'Flying Lap')


def smooth(x, start, stop):
    a = np.clip((x-start)/(stop-start), 0, 1)
    return a*a*(3-2*a)


class Take:
    def __init__(self, data):
        self.duration = data['frames']/data['fps']
        self.n = round(SR*self.duration)
        self.line = data['line']
        self.cuts = {cut['id']:cut['t'] for cut in data['cuts']}
        self.time = np.arange(round(self.duration*240)+1)/240
        rows = data['samples']
        self.samples = {key:np.array([row[key] for row in rows]) for key in rows[0]}
        assert len(rows) == data['frames'] and np.all(np.diff(self.samples['t']) > 0)

    def curve(self, name, delay=0):
        return np.interp(self.time-delay, self.samples['t'], self.samples[name])

    def shot(self, *names):
        times = list(self.cuts.values())+[self.duration+1]
        return sum(self.window(self.cuts[n], times[times.index(self.cuts[n])+1]) for n in names)

    def window(self, start, end):
        t = self.time
        return smooth(t, start-.09, start+.08)*(1-smooth(t, end-.09, end+.08))


def combustion(take, rpm, blue):
    """Build a continuous crank clock and one firing schedule per cylinder bank."""
    t = take.time
    count = 6 if blue else 8
    drift = np.convolve(s.rng.normal(size=len(t)), np.hanning(15), 'same')
    rate = rpm/60*(1+.0017*drift+.0013*np.sin(t*(81 if blue else 69)))
    turns = np.r_[0, np.cumsum((rate[1:]+rate[:-1])/480)]
    firing = np.arange(1, int(turns[-1]*count/2))
    sample = SR*np.interp(firing, turns*count/2, t)+s.rng.normal(0, 1.3, len(firing))
    weights = s.rng.uniform(.82, 1.16, count)
    amps = weights[firing % count]*s.rng.uniform(.81, 1.19, len(firing))
    banks = []
    for side in range(2):
        q = s.clock(.062)
        ir = .19*s.air(q, 310, 6300)*np.exp(-350*q)
        for freq, gain, decay in [(94,.6,112), (170,.66,138), (316,.5,173), (472,.38,204),
                                  (798,.29,233), (1260,.24,321), (2430,.15,390), (3980,.074,468)]:
            pitch = freq*(1+.146*side)*(1 if blue else 1.26)
            ir += gain*np.sin(TAU*pitch*q)*np.exp(-decay*q)
        ir *= s.envelope(q,.0001,.008)*(1-.32*side)
        banks.append((sample[side::2], amps[side::2], ir))
    return turns, banks


def exhaust(start, size, banks):
    """Include the previous block's tail, retaining fractional ignition times."""
    y = np.zeros(size)
    for times, amplitude, ir in banks:
        first = start-len(ir)
        events = slice(*np.searchsorted(times, [first, start+size]))
        phase = times[events]-first
        i = phase.astype(int)
        impulses = np.zeros(size+len(ir)+1)
        np.add.at(impulses, i, amplitude[events]*(1-(phase-i)))
        np.add.at(impulses, i+1, amplitude[events]*(phase-i))
        y += s.conv(impulses,ir)[len(ir):len(ir)+size]
    return y


def race_car(take, blue):
    t = take.time
    key = 'B' if blue else 'A'
    position = take.curve(key.lower())
    speed = take.curve('w' if blue else 'v')
    rpm = take.curve('rpm'+key)
    direction = 1 if blue else -1
    focus = take.shot('driver','paddle','charge') if blue else take.shot('mirror','bonnet','yellow')
    other = take.shot('mirror','bonnet','yellow') if blue else take.shot('driver','paddle','charge')
    cab = take.shot('driver','paddle','charge')
    wide = take.shot('bridge','cape','rooftops','buildings','east','lastTurn','hairpin','after')
    walls = take.shot('street','junction','buildings','tow','brakes')
    close = take.shot('wheel','abreast','duel')
    pan = direction*(.38+.09*np.sin(.76*t)+.2*close+.07*other-.26*focus)
    level = (.132 if blue else .126)+.052*focus-.052*other-.028*wide+.018*close
    # Fixed microphones follow the side and distance of the actual kerb
    # cameras. Keep the same mic across the shutter and the reverse angle.
    doppler = np.ones_like(t)
    rush = np.zeros_like(t)
    lane = take.curve('d'+key.lower())
    for shots, mark, offset in [
            (('birds',),207,-8.8), (('lens','exit'),374.2,10.4),
            (('street',),1172,-9.87), (('junction',),1422,9.6),
            (('tow',),2613,9.44), (('stripe',),3118,-10.4)]:
        weight = take.shot(*shots)
        gap = position-mark
        width = abs(offset-lane)
        radius = np.hypot(gap,width)
        bearing = np.sign(offset)*gap/radius
        doppler += weight*(343/(343+speed*gap/radius)-1)
        pan += weight*(.79*bearing+.08*direction-pan)
        rush += weight*width/radius
        level += weight*(.078+.105*width/radius-level)
    print_shot = smooth(t,take.cuts['print']-.25,take.duration)
    level *= 1-.76*print_shot
    doppler *= 1-.096*print_shot
    accel = np.convolve(np.gradient(speed)*240,np.hanning(61)/30,'same')
    load = smooth(accel,-4.5,3.6)
    brake = smooth(-accel,1.5,6.5)
    centre = (take.samples['a']+take.samples['b'])/2
    lateral = np.abs(np.interp(position,centre,take.samples['k']))*speed**2/9.81
    scrub = smooth(lateral+.12*brake,.76,1.19)
    level *= .83+.16*load+.046*(rpm/7500)
    shifts = np.diff(take.samples['gear'+key])
    for i in np.flatnonzero(shifts):
        at = take.samples['t'][i+1]
        gain = np.interp(at,t,level)
        side = np.interp(at,t,pan)
        up = shifts[i] > 0
        level *= s.contour(t-at,[(-.01,1),(.039,.87 if up else .94),(.10,.93),
                                 (.16,1.02 if up else 1.1),(.24,1)])
        fx.change(s,at,.63*gain,side,blue)
        if not up:
            q = s.clock(.26)
            spit = s.air(q,130,930)+.67*s.air(q,1050,4500)
            s.add(at+.045,spit*s.envelope(q,.008,.25)*gain*.32,side,.23)
    turns,banks = combustion(take,rpm*doppler,blue)
    print(key,'shifts',np.count_nonzero(shifts),'minimum direct gain before print',
          round(level[t<take.cuts['print']].min(),3),flush=True)

    # Short, overlapped blocks keep memory independent of the lap's FFT size.
    for start in range(0,take.n,2*SR):
        length = 98304
        q = np.arange(length)/SR
        now = q+start/SR
        def read(values):
            return np.interp(now,t,values)
        fade = smooth(q,0,.048) if start else 1
        fade *= 1-smooth(q,2,2.048)
        phase = TAU*read(turns)
        fire = phase*(3 if blue else 4)
        push = read(load)
        pulse = exhaust(start,length,banks)
        tone = .79*np.tanh(1.32*pulse)
        if blue:
            tone += .41*np.sin(phase)+.23*np.sin(fire/2)+.17*np.sin(fire)
            tone += .073*np.sin(2*fire)+.025*np.sin(15*phase+.23*np.sin(fire/3))
            tone += (.05+.086*push)*s.air(q,1370,3290)
        else:
            tone += .16*np.sin(phase)+.17*np.sin(fire/2)+.32*np.sin(fire)
            tone += (.18*np.sin(2*fire+.42)+.14*np.sin(3*fire)+.088*np.sin(5*fire))*(.54+.6*push)
        tone += .117*s.air(q,123,710)+.146*s.air(q,430,3430)*(1+.63*np.sin(fire))
        tone = s.colour(tone,48,3290 if blue else 5880)
        tone /= s.rms(tone)
        cabin, wide_shot = read(cab),read(wide)
        body = s.colour(tone,98,1610)
        tone += (.42*cabin+.26*wide_shot)*(body-tone)
        gain = fade*read(level)
        side = read(pan)
        at = start/SR
        s.add(at,tone*gain,side,.13)
        echo = body*gain
        s.add(at+.0073,echo*cabin*.26,.87)
        s.add(at+.0127,echo*cabin*.19,-.74)
        s.add(at+.041,echo*(.17+.2*read(walls)),-.68*side,.17)
        s.add(at+.079,echo*(.08+.11*read(walls)),.81*direction,.23)

        # Tyre tread and turbulent air follow wheel speed, not engine speed.
        spin = read(position)/.344
        pavement = s.air(q,124,760)*(1+.21*np.sin(spin))+.44*s.air(q,870,4900)
        wind = s.air(q,72,376)+.55*s.air(q,740,4870)
        velocity = read(speed)/51
        road = (.21*velocity+.08)*pavement+(.18*velocity+.42*read(rush))*wind
        s.add(at,gain*road,side*.82,.11)
        slip = read(scrub)*(.72+.26*np.cos(spin*.21)+.18*s.air(q,3,12))
        tyre = s.air(q,470,2460)+.64*s.air(q,1970,7180)
        squeal = TAU*np.cumsum(926+direction*77+169*slip+33*s.air(q,6,47))/SR
        tyre += .58*np.sin(squeal)+.26*np.sin(1.97*squeal)
        friction = slip*.208*tyre+.152*read(brake)*s.air(q,1460,6260)
        s.add(at,gain*friction,side+.09*direction,.17)


def trackside(take):
    # One short shutter stroke. No mute, no second shutter on the print.
    old.tick(13.25,506,.52,-.02,.012)
    old.tick(13.252,1630,.26,.11,.009)
    old.tick(13.276,338,.18,-.04,.009)
    q = s.clock(.113)
    s.add(13.251,.092*s.air(q,1700,8100)*s.envelope(q,.012,.099),.04)
    old.tick(6.75,774,.33,.36,.015)
    s.thump(6.885,.155,1.31)
    for at,length,note,level,pan in [(2.62,.65,1020,.026,.66),(7.615,.42,1250,.063,-.44),
                                     (7.91,.54,985,.049,.63),(8.18,.36,1257,.038,-.78),
                                     (21.54,.57,971,.031,.61),(26.85,.47,1142,.022,-.56)]:
        old.gull(at,length,note,level,pan)
    for side in (-1,1):
        for i in range(6):
            q = s.clock(.139)
            flap = s.air(q,187,851)+.62*s.air(q,1220,5810)
            s.add(7.61+.068*side+i*.175,.058*.84**i*flap*s.envelope(q,.03,.102),side*(.4+.1*i))
    for at,offset,length,peak,pan in [
            (0,3.3,3.8,.025,-.65),(7.54,9.2,2.04,.041,.62),(12.96,1.6,3.1,.042,-.48),
            (30.8,5.6,4.13,.046,.7),(37.81,12.2,3.05,.042,-.59),
            (44.12,.7,2.76,.033,.54),(49.4,10.63,3.41,.027,-.71),
            (59.84,2.3,3.42,.028,.55),(67.32,8.3,2.85,.041,.67),
            (take.line-1.13,5,5.52,.045,-.64)]:
        q = s.clock(length)
        group = fx.field(s,264377,offset,length,255,5390)
        s.add(at,peak*group*s.envelope(q,.41*length,.55*length),pan,.39)
    for at,offset,length,peak in [(13.34,.66,3.72,.027),(take.line-2.1,4.55,7.45,.061)]:
        pair = fx.field(s,763932,offset,length,195,6350,.64)
        q = s.clock(length)
        for ch in (0,1):
            s.add(at,peak*pair[:,ch]*s.envelope(q,2.38,length*.62),2*ch-1,.21)


def wire(at,note,volume,side,duration):
    """Felt hammer, two slightly detuned strings and sympathetic repeats."""
    q = s.clock(duration)
    x = TAU*s.hz(note)*q+.09*(1-np.exp(-32*q))
    tone = np.zeros_like(q)
    for n,level in ((1,1),(2,.47),(3,.26),(4,.16),(6,.081),(9,.048)):
        y = n*x*(1+.00022*n*n)
        tone += level*(np.sin(y)+.46*np.sin(y*1.0028))*np.exp(-(1.39+n*.49)*q)
    tone += .48*s.air(q,670,5370)*np.exp(-87*q)
    tone *= volume*s.envelope(q,.0036,.204)
    s.add(at,tone,side,.64)
    s.add(at+.397,.22*tone,-side,.49)


def music(take):
    # Six 54-frame bars set up the photographer's arc. From the exposure
    # onward let the pulse accelerate slightly, landing the tonic on the line.
    bars = round((take.line-13.5)/2.16)
    starts = np.r_[np.arange(6)*2.25,np.linspace(13.5,take.line,bars+1)]
    harmony = [
        (38,53,57,64,69), (34,53,58,62,65), (31,50,57,58,65), (36,52,55,62,67),
        (38,53,57,62,69), (41,53,57,60,67), (34,53,58,62,65), (33,52,57,59,64)]
    for i,at in enumerate(starts[:-1]):
        step = (starts[i+1]-at)/8
        root,low,mid,high,top = harmony[i%8]
        if i==len(starts)-2:
            root,low,mid,high,top = (33,52,57,61,69)
        # Leave room for paddle, wing beats, camera and the hairpin.
        sparse = i in (2,3,5) or 48<at<54
        chase = 31<at<48 or 64<at<take.line
        level = .75 if sparse else 1.08 if chase else .95
        s.pad(at-.24,(root+12,low,mid,high),step*6.7,.038*level)
        s.bass(at,root,step*(5.1 if sparse else 2.66),.142*level)
        if sparse:
            wire(at+.24,top,.084,-.36,1.66)
            continue
        for j in (3,6):
            s.bass(at+j*step,root+(12 if j==3 else 0),step*1.64,.103*level)
        motif = (top,high,mid,high,top) if i%2==0 else (high,low,mid,top,high)
        for j,note,pan,vel in zip((0,2,3,5,6),motif,(.32,-.41,-.24,.59,.23),(1,.54,.8,.59,.86)):
            wire(at+step*j+s.rng.uniform(-.007,.009),note,.109*vel*level,pan,1.33)
        if chase or i%4==1:
            s.keys(at+step*4,top+12,.076,.38)
            s.keys(at+step*7,high+12,.067,-.32)
        for j in ((0,3,4.5,6,7.5) if chase else (0,3,6)):
            s.thump(at+j*step,(.204 if j==0 else .133)*level,1.18 if j!=3 else 1.47)
        if i>=6:
            for j in (2,6) if chase else (4,):
                s.strike(at+j*step,.082,1.12,.16)
            for j in (1,2.5,4,5.5,7):
                s.strike(at+j*step,.043,1.21+.071*j,(-.62 if j<4 else .59),True)
    for at in (13.5,31.42,54.96,67.33,take.line):
        s.sweep(at-1.46,1.68,.029,True,.83)
    s.thump(take.line,.26,1.02,True)
    s.pad(take.line-.39,(50,57,64,66),3.95,.057)
    s.bass(take.line,38,3.12,.183)
    for offset,note,pan in ((0,69,.29),(.79,66,-.28),(1.33,64,.37),(2.11,57,-.39),(3.09,74,.24)):
        wire(take.line+offset,note,.126,pan,2.26)


def room(amount,tail):
    """Overlap-add the acoustic send in small blocks."""
    q = s.clock(tail)
    for ch in range(2):
        ir = s.air(q,164,4610)*np.exp(-6*q/tail)*s.envelope(q,.024,.17)
        ir *= amount/np.linalg.norm(ir)
        for start in range(0,len(s.send),65536):
            result = s.conv(s.send[start:start+65536],ir)
            dest = s.mix[start:start+len(result),ch]
            dest += result[:len(dest)]
    s.send.fill(0)


def write(path,take):
    power = 0
    peak = 0
    with wave.open(str(path),'wb') as f:
        f.setparams((2,3,SR,take.n,'NONE','PCM'))
        for start in range(0,take.n,SR):
            block = s.mix[start:min(take.n,start+SR)]
            t = (start+np.arange(len(block)))/SR
            edge = smooth(t,0,.027)*(1-smooth(t,take.duration-.87,take.duration))
            x = .865*np.tanh(1.42*block*edge[:,None])
            assert np.isfinite(x).all()
            peak = max(peak,np.max(np.abs(x)))
            power += (x*x).sum()
            pcm = np.rint(8388607*x).astype('<i4')
            f.writeframesraw(pcm.view('u1').reshape(-1,4)[:,:3].tobytes())
    print(path.name,'RMS',round(10*np.log10(power/(take.n*2)),2),
          'peak',round(20*np.log10(peak),2),'dBFS',flush=True)


def render(take,root):
    root.mkdir(parents=True,exist_ok=True)
    # A downshift on the very last frame can still send a delayed exhaust
    # transient. Only the exact picture duration is written to disk.
    s.mix.resize((take.n+SR,2),refcheck=False)
    s.send.resize(take.n+SR,refcheck=False)
    s.mix.fill(0)
    s.send.fill(0)
    race_car(take,False)
    race_car(take,True)
    trackside(take)
    room(.34,.94)
    write(root/'air.wav',take)
    # Open up the score over the water and at the slow turn. Return to
    # trackside level well before the final pass. No cut to the engine bus.
    ride = s.contour(take.time,[(0,.48),(2.3,.64),(4.3,.86),(13.7,.86),
        (17,.73),(19,.50),(21.3,.71),(31,.70),(43,.78),(47,.84),(49,.57),
        (51,.46),(54,.65),(59,.84),(64,.61),(69,.71),(74,.84),(80,.84),
        (82.8,.54),(take.duration,.38)])
    for i in range(0,take.n,SR):
        block = s.mix[i:min(take.n,i+SR)]
        block *= np.interp((i+np.arange(len(block)))/SR,take.time,ride)[:,None]
    music(take)
    room(.54,1.95)
    write(root/'score.wav',take)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('take',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    render(Take(json.loads(args.take.read_text())),args.output)
