"""Crosswind effects for both scores. Times are seconds in the 24 fps edit.

Road speeds and microphone positions follow chasing-light.ts. Gear choices,
acoustics and engine timbres are sound design, not vehicle measurements.
"""
from pathlib import Path
import subprocess as sp

import numpy as np


RECORDINGS = Path(__file__).resolve().parent / 'recordings'
CREDIT = (
    ' Additional Freesound recordings, edited and mixed by APEX (CC0): '
    'small crowd cheering by HowardV https://freesound.org/people/HowardV/sounds/264377/ , '
    'GameSoundCon 2024 crowd by Shane Vincent (ShangusBurger) '
    'https://freesound.org/people/ShangusBurger/sounds/763932/ , '
    'Toronto wet street by TRP https://freesound.org/people/TRP/sounds/616807/ . '
    'Road engines synthesized by APEX.'
)
WHEEL = 31.5 + 67/24
FRONT = 31.5 + 108/24
ROOF = 31.5 + 164/24
AWNING = 31.5 + 218/24


def field(s, name, offset, seconds, low, high, width=0):
    raw = sp.check_output(['ffmpeg','-v','error','-i',str(RECORDINGS/f'{name}.mp3'),
                           '-ss',str(offset),'-t',str(seconds),'-ar',str(s.SR),'-ac','2','-f','f32le','-'])
    pair = np.frombuffer(raw,dtype='<f4').reshape(-1,2)
    assert len(pair)==round(seconds*s.SR)
    mid = pair.mean(axis=1)
    if width:
        # Narrow the binaural applause to retain a useful mono fold-down.
        pair = mid[:,None]+width*(pair-mid[:,None])
        x = np.column_stack([s.colour(ch,low,high) for ch in pair.T])
    else:
        x = s.colour(mid,low,high)
    return x/s.rms(x)


def gallery_and_bay(s):
    start = 20.16
    t = start+s.clock(11.55)
    bay = t-24.5
    coast = t-20.5
    road = 29+25*coast+1.37*coast**2
    distance = 175+30*bay+.8*bay**2
    # The two engines only cross a stationary microphone in the spectator shot.
    kerb = s.contour(t,[(26.34,0),(26.4,1),(28.34,1),(28.41,0)])
    for ferrari in (True,False):
        ratio = 1 if ferrari else 1.132
        gap = distance+(ratio-1)*(distance-310)-270
        radius = np.hypot(gap,10.44 if ferrari else 13.66)
        speed = (30+1.6*bay)*ratio
        doppler = 343/(343+speed*gap/radius)
        if ferrari:
            # The shot cuts from the headlamp to the rear at 22.5 s.
            # Match the gear across the jump in road speed at the bay cut.
            speed = np.where(bay<0,25+2.74*coast,speed)
            gearing = np.where(bay<0,246,210)
            shifts = (23.41,28.05)
            level = s.contour(t,[(20.16,0),(20.5,.136),(22.42,.178),(22.57,.202),
                                 (24.44,.156),(24.57,.061),(28.32,.055),(28.43,.158),
                                 (29.7,.08),(29.83,.028),(31.18,0)])
            bearing = -.26
        else:
            gearing = 170
            shifts = (27.96,)
            level = s.contour(t,[(24.41,0),(25.61,.037),(28.31,.059),(28.44,.127),
                                 (29.74,.195),(30.8,.151),(31.29,.104),(31.6,0)])
            bearing = .42
        level = level*(1-kerb)+kerb*2.39/radius
        pan = bearing*(1-kerb)-.86*kerb*gap/radius
        dry = engine(s,t,speed*gearing*(1+kerb*(doppler-1)),level,pan,
                     '458' if ferrari else 'M4',shifts)
        wake = s.air(t,70,870)+.47*s.air(t,1100,5900)
        s.add(start,.21*wake*level,pan,.11)
        if ferrari:
            # The seaward side is open between piers 5.46 m apart. Opposite
            # wall and roof are continuous until the last pier (light-gallery.ts).
            near = np.exp(-.5*(((road+4.5+2.73)%5.46-2.73)/.74)**2)
            roof = s.contour(road,[(144,1),(151,0)])
            echo = s.colour(dry,110,4900)*roof
            for delay,scale,side in [(.028,.34,.83),(.034,.41*near,-.88),(.051,.21,.23),
                                     (.064,.15*near,-.65),(.092,.09,.68)]:
                s.add(start+delay,echo*scale,side,.34)
            s.add(start,.024*near*roof*wake,-.79,.3)
    # Wind across the water, then cheers from groups on opposite pavements.
    for side in (-1,1):
        wind = s.air(t,75,570)+.29*s.air(t,950,3600)
        s.add(start,wind*s.contour(t,[(23.92,0),(24.6,.026),(26.35,.02),
                                      (26.44,.009),(28.34,.01),(28.47,.028),(31.42,0)]),side*.9)
        at = 24.22
        q = at+s.clock(7.2)
        group = field(s,264377,1 if side<0 else 9.2,7.2,245,5600)
        cheer = s.contour(q,[(24.22,0),(25.1,.014),(26.3,.016),(26.42,.066),(26.96,.064),
                             (27.42,.023),(27.74,.042),(28.27,.065),(28.43,.021),
                             (29.39,.012),(30.34,.025),(31.42,0)])
        s.add(at,group*cheer,side*.69,.16)


def change(s, at, level, pan, turbo):
    q = s.clock(.36)
    clunk = s.air(q,95,670)*np.exp(-44*q)+.64*s.air(q,660,3310)*np.exp(-95*q)
    if turbo:
        clunk += .53*s.air(q,1640,6550)*(1+.43*np.sin(125*q))*np.exp(-10*q)
    s.add(at,clunk*level*s.envelope(q,.002,.056),pan,.19)


def engine(s,t,rpm,level,pan,model,shifts):
    # The same ignition phase drives exhaust pulses and induction harmonics.
    # Gear ratio changes persist, the torque interruption lasts only a few frames.
    ferrari = model=='458'
    turbo = model=='M4'
    for at in shifts:
        change(s,at,.55*np.interp(at,t,level),np.interp(at,t,pan) if np.ndim(pan) else pan,turbo)
        window = t-at
        rpm *= s.contour(window,[(0,1),(.076 if ferrari else .135,.69 if turbo else .78)])
        level = level*s.contour(window,[(-.015,1),(.018,.31),(.081,.55),(.147,1)])
    rpm *= 1+.0033*s.air(t,6,37)+.0016*np.sin(81*t)
    pulse,phase = s.pulse_train(rpm,6 if turbo else 8,ferrari)
    a = s.TAU*phase
    note = .75*np.tanh(1.21*pulse)
    if ferrari:
        # Tight, even eight-cylinder exhaust, with a bright upper register.
        note += .27*np.sin(a)+.19*np.sin(2*a+.32)+.14*np.sin(3*a)+.08*np.sin(5*a)
    elif turbo:
        # Lower inline-six register and compressor under load.
        note += .32*np.sin(a/3)+.2*np.sin(a/2)+.16*np.sin(a)+.071*np.sin(2*a)
        note += .11*s.air(t,1250,3250)+.034*np.sin(s.TAU*np.cumsum(490+.256*rpm)/s.SR)
    else:
        # Off-road V8, uneven low orders and little top end.
        note += .35*np.sin(a/4)+.28*np.sin(a/2)+.12*np.sin(.75*a+1.1)
        note *= 1+.16*np.sin(a/8)
    note += .13*s.air(t,115,620)+.143*s.air(t,410,3290)*(1+.57*np.sin(a))
    note = s.colour(note,42,5900 if ferrari else 3100 if turbo else 2390)
    dry = note*level/s.rms(note)
    s.add(t[0],dry,pan,.14)
    return dry


def rain_street(s):
    start = 31.11
    t = start+s.clock(12.59)
    u = t-31.5
    speed = 11.75+.32*u
    distance = 11+11.75*u+.16*u**2
    gap = distance-157
    radius = np.hypot(gap,4.85)
    stationary = s.contour(t,[(AWNING-.04,0),(AWNING+.04,1)])
    # Wheel radius and spin convention are shared with club-rig.ts / crosswind.ts.
    rpm = 60*speed/(s.TAU*.3485)*15.7
    rpm *= 1+stationary*(343/(343+speed*gap/radius)-1)
    close = s.contour(t,[(WHEEL-.045,0),(WHEEL+.035,1),(FRONT-.035,1),(FRONT+.045,0)])
    level = s.contour(t,[(start,0),(31.56,.144),(34.24,.104),(34.36,.17),(35.96,.168),
                         (36.05,.093),(38.24,.151),(ROOF+.02,.062),(AWNING,.052)])
    level = (level*(1-stationary)+stationary*1.07/radius)*s.contour(t,[(43.31,1),(43.7,0)])
    pan = (-.26*close+.05)*(1-stationary)+stationary*.87*gap/radius
    dry = engine(s,t,rpm,level,pan,'M4',(34.91,))
    wall = s.colour(dry,137,3100)
    for delay,gain,side in [(.032,.25,.73),(.049,.19,-.89),(.078,.13,.8),(.129,.09,-.61)]:
        s.add(start+delay,wall*gain,side,.23)
    # TRP's Toronto recording has two different wet passes, with steady rain
    # in between. Keep their top end and let the synthetic M4 carry the bass.
    rain = field(s,616807,11.9,12.59,610,11200,.85)
    wet = s.contour(t,[(31.11,0),(31.52,.031),(34.25,.021),(36.03,.018),(ROOF,.024),
                       (AWNING,.025),(AWNING+.13,.041),(42.28,.016),(43.36,.029),(43.7,0)])
    for ch,side in enumerate((-1,1)):
        s.add(start,rain[:,ch]*wet,side*.92,.06)
        tread = s.air(t,122,680)*(1+.26*np.sin(distance/.3485))+.53*s.air(t,930,5900)
        s.add(start,tread*(.137*level+.024*close),side*.73,.11)
    # The arch is at camera right. The two rising jets are heard close up,
    # before the hard cut back to the front of the car.
    q = s.clock(FRONT-WHEEL+.06)
    spray = field(s,616807,25.31,len(q)/s.SR,540,10600)
    s.add(WHEEL-.03,.079*spray*s.envelope(q,.064,.082),.41,.115)
    # The awning camera is at the 157 m mark. Put the centre of the second
    # audible pass at the crossing, independent of the preceding music accent.
    pass_at = 31.5+(-11.75+np.sqrt(11.75**2+4*.16*146))/(2*.16)
    q = s.clock(2.94)
    hiss = field(s,616807,6.46,2.94,740,8520)
    s.add(pass_at-1.74,.079*hiss*s.envelope(q,.43,.38),.86*np.tanh((q-1.74)*2.7),.11)


def mountain(s):
    start = 47.55
    t = start+s.clock(21.94)
    # Both mountain cameras share one road clock. Differentiate the cubic
    # speed ramps used by stageDistance, including the five-second crest offset.
    speed = np.full_like(t,14.4)
    for a,b,dv in [(38.58,40.98,-5.17),(42.17,44.55,5.78),(44,46,-5),
                   (52,54,7),(56.79,57.38,-3)]:
        u = np.clip((t-12-a)/(b-a),0,1)
        speed += dv*u*u*(3-2*u)
    volume = s.contour(t,[(47.55,0),(48.1,.108),(50.71,.163),(50.88,.202),(52.69,.126),
                          (54.8,.169),(55.44,.162),(55.62,.087),(58,.046),(62.39,.023),
                          (62.55,.161),(65,.142),(66.86,.172),(68.51,.114),(69.49,0)])
    pan = s.contour(t,[(48,.02),(50.87,.29),(52.62,.13),(54.8,-.16),(57,-.28),(62.54,0),(67,.14)])
    dry = engine(s,t,speed*354,volume,pan,'4x4',())
    ridge = s.colour(dry,95,1700)
    for side in (-1,1):
        s.add(start+(.143 if side>0 else .227),.16*ridge,.82*side,.31)
        # Random pebble strikes, with the close rear arch exposed from
        # 50.833 to 52.75 s. Thin out the strikes as the drone pulls away.
        strikes = np.zeros_like(t)
        idx = s.rng.integers(0,len(t),5800)
        strikes[idx] = s.rng.normal(size=len(idx))*np.sqrt(speed[idx]/14.4)
        q = s.clock(.029)
        stone = s.air(q,650,6230)*np.exp(-440*q)+.48*s.air(q,130,730)*np.exp(-173*q)
        rattle = s.conv(strikes,stone)[:len(t)]
        gravel = s.contour(t,[(47.55,0),(48,.019),(50.78,.023),(50.88,.046),(52.73,.037),
                              (52.84,.018),(55.44,.013),(55.7,.005),(58,0),(62.44,0),
                              (62.58,.028),(65,.017),(67,.021),(69.49,0)])
        s.add(start,gravel*(rattle/s.rms(rattle)+.74*s.air(t,150,1600)),side*.68,.12)
        breeze = s.air(t,80,467)+.29*s.air(t,725,3140)
        gust = s.contour(t,[(47.55,0),(48,.013),(55.4,.012),(57,.029),(61.9,.019),
                            (62.54,.032),(66,.016),(68.7,.029),(69.49,0)])
        s.add(start,gust*breeze*(1+.15*s.air(t,1,4)),side*.89,.17)


def circuit(s,cues):
    # Split the ensemble recording between the start and finish. The short
    # load drops in the 96 Hz race telemetry trigger mechanical shift sounds.
    for at,offset,seconds,levels in [
        (cues.bite-.51,.86,4.59,[(0,0),(.42,.015),(.83,.059),(2.48,.038),(2.87,.006),(4.59,0)]),
        (82.82,5.47,6.18,[(0,0),(2.18,.021),(2.67,.037),(3.44,.066),(4.7,.053),(6.18,0)])
    ]:
        crowd = field(s,763932,offset,seconds,185,6300,.49)
        gain = s.contour(s.clock(seconds),levels)
        for ch in (0,1):
            s.add(at,gain*crowd[:,ch],2*ch-1,.14)
    for run in cues.runs:
        start = run['start']
        _,load = np.asarray(run['notes'][0]).T
        for i in np.flatnonzero(np.diff(load)<-240)+1:
            at = start+i/cues.hz+(17 if start else 0)
            change(s,at,.106,-.18,False)


def dub(s,cues):
    # Keep the two inherited 911 passages, the grid and the race. Remove the
    # replaced takes from the reverb send too, to avoid a second engine under
    # the new close-ups.
    t = s.clock(len(s.mix)/s.SR)
    keep = s.contour(t,[(20.13,1),(20.49,0),(43.34,0),(43.59,1),
                        (47.64,1),(48.04,0),(69.39,0),(69.49,1)])
    s.mix *= keep[:,None]
    s.send *= keep
    gallery_and_bay(s)
    rain_street(s)
    mountain(s)
    circuit(s,cues)
