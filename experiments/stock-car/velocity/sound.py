"""Print a continuous two-car mix at 48 kHz with microphone cuts, no time stretch."""
from pathlib import Path
import subprocess as sp
import sys,json
import numpy as np
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'impulse'))
import mix as studio

s=studio.s
SR=s.SR
end=708/24
N=708*2000
s.mix.resize((N,2),refcheck=False)
s.send.resize((N,),refcheck=False)
out=studio.MEDIA/'Velocity'
out.mkdir(exist_ok=True)
ticks=np.asarray(json.loads(sp.check_output(['node',str(HERE/'run.cjs')]))).T
fields=studio.wind.field
credit=('APEX Racing. Original F26, course, cinematography and music by APEX. '
        'F1 2025 McLaren MCL39 by shunqi https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34 '
        '(CC BY 4.0, adapted chassis, driver, materials, wheels and rigging). '
        'Microsoft Rocketbox avatars with Avatar Studio conversions and new tracking poses. '
        'Poly Haven environment assets and ambientCG textures (CC0). ')+studio.CREDITS.split('Toronto wet street')[0].rstrip(', ')+'.'
def engine(red):
    station,v,accel,lat=ticks[5:9] if red else ticks[1:5]
    gear=0
    shift=[]
    rev=[]
    for sec,w in zip(ticks[0],v):
        limits=[30,39,48.2,57,66.4,75.1,82]
        up=w>limits[gear]
        if up or (gear>0 and w<limits[gear-1]-2.5):
            gear+=1 if up else -1
            shift.append((sec,up))
        pitch=w*12850/limits[gear]
        if w<22:
            pitch=np.interp(sec,[0,.3,.78,1.48,1.95,2.3,2.81,3.25,3.36,3.79,4.37,5.27],
                            [5920,7220,6860,8590,9360,9780,10080,10550,6730,7030,8220,9450])
        rev.append(pitch*(1.019 if red else 1))
    # Sound follows wheel speed, starter cut, and shift transients. Two
    # separate Doppler trajectories at each stationary microphone.
    times=ticks[0]
    t=s.clock(end)
    def at(y):return np.interp(t,times,y)
    rpm=at(rev)
    gain=s.contour(t,[(0,.09),(.7,.123),(2.17,.13),(3.18,.084),(3.36,.235),(5.44,.17),
        (6.07,.2),(6.25,.128),(7.5,.149),(7.76,.24),(8.4,.216),(8.58,.074),(9.48,.096),(9.72,.145),
        (10.43,.173),(10.74,.242),(11.65,.27),(12.6,.228),(12.9,.151),(14.2,.164),(15.45,.149),
        (16.92,.228),(17.2,.134),(18.32,.147),(18.61,.219),(19.98,.193),(20.25,.109),
        (22.06,.122),(22.28,.248),(23.68,.198),(24.96,.202),(25.31,.235),(26.56,.18),
        (26.97,.151),(27.24,.081),(28,.061),(29.43,.013),(end,0)])
    if red:
        gain*=s.contour(t,[(0,.27),(5.88,.49),(8.15,.24),(8.73,.92),(10.29,.7),(10.83,.18),
            (13.69,.61),(15,.37),(17.41,.68),(18.64,.75),(20,.58),(22.28,.38),(23.95,.69),
            (25.19,.97),(26.78,.9),(27.42,.68),(29,.46)])
    pan=s.contour(t,[(0,.14),(3.1,-.08),(4.11,.29),(5,-.11),(6.78,.14),(7.5,.05),
        (10.7,0),(13.83,-.074),(15.34,-.28),(16.6,.07),(18.42,-.04),(19.3,.18),
        (20.44,.25),(22.76,.11),(23.43,-.37),(25.04,-.31),(25.24,.42),(26.65,.32),(29.5,.2)])
    if red:pan=-pan+.07
    for pos,dist,side,span in [(224,6,1,.66),(319,5,-1,.41),(700,8,-1,.7),(1196,6,1,1.2)]:
        closest=np.interp(pos,station,times)
        w=np.interp(closest,times,v)
        dt=t-closest
        zone=np.exp(-(dt/span)**4)
        velocity=dt*w/np.hypot(w*dt,dist)
        pan+=zone*(velocity*side*.83-pan)
        rpm/=1+zone*velocity*w/343
        gain*=1+zone*(1.26*(dist/np.hypot(w*dt,dist))**1.18-.32)
    for when,up in shift:
        dt=t-when
        amp=.29 if red else .78
        if up:
            gain*=1-.69*np.exp(-((dt+.013)/.028)**2)
            studio.wind.change(s,when-.018,.067*amp,.17 if red else -.13,True)
        else:
            rpm+=np.exp(-((dt-.032)/.064)**2)*815
            gain+=np.exp(-((dt-.028)/.057)**2)*.094*amp
            studio.wind.change(s,when,.055*amp,.14 if red else -.12,False)
    # Overlap the independent response renders to bound peak RAM usage.
    for start in [0,6,12,18,24]:
        a=round(max(0,start-.22)*SR)
        b=min(round((start+6+.22)*SR),N)
        local=s.clock((b-a)/SR)
        envelope=np.ones(b-a)
        if a:envelope*=np.sin(np.pi*.5*np.clip(local/.44,0,1))**2
        if b<N:envelope*=np.sin(np.pi*.5*np.clip((local[-1]-local)/.44,0,1))**2
        studio.tour.old.motor(s,a/SR,local,rpm[a:b].copy(),gain[a:b]*envelope,np.clip(pan[a:b],-.96,.96),'gp',True)
    if red:return
    for a in range(0,30,5):
        q=t[SR*a:SR*(a+5)]
        w=np.interp(q,times,v)
        whine=np.interp(q,times,np.abs(lat))
        roll=.017*s.air(q,80,490)+.008*s.air(q,830,4970)
        s.add(a,(roll*(w/51)**1.38+.0068*s.air(q,1450,3630)*(whine/19)**1.42)*s.envelope(q,.012,.017),-.3,.11)

def location():
    engine(False)
    engine(True)
    studio.tour.old.recording(s,60051,0,90.55,9.75,[(0,.018),(1.25,.046),(3.13,.031),(3.4,.087),(5.25,.062),(8.25,.009),(9.7,0)])
    for at,offset,rate,level,side in [(8.91,.31,1.02,.08,1),(10.42,7.05,1,.069,-1),(18.19,.61,.8,.082,-1),(27.061,7.45,.95,.109,1)]:
        studio.flyby(at,offset,rate,level,side)
    for at,offset,level in [(0,1.83,.018),(7.28,2.1,.058),(25.17,0,.049)]:
        q=s.clock(3.9)
        crowd=fields(s,264377,offset,len(q)/SR,235,9700,.76)
        env=level*s.envelope(q,.68,.99)
        for ch in range(2):s.add(at,crowd[:,ch]*env,.84*(2*ch-1),.18)
    # Intermittent phone-side crowd chatter, reflections between masonry
    # and an extra pair of short slapbacks under the rail beams.
    q=s.clock(2.45)
    s.add(7.59,fields(s,763932,.62,2.45,197,5800)*.044*s.envelope(q,.65,.81),.53,.19)
    for at,dur,amount in [(7.42,4.46,.075),(10.92,1.10,.214)]:
        q=s.clock(dur)
        i=round(SR*at)
        near=s.colour(s.mix[i:i+len(q)].mean(1),119,4030)*s.envelope(q,.23,.43)
        for dt,pan in [(.024,-.8),(.047,.76),(.085,-.49)]:s.add(at+dt,near*amount,pan,.33)
    studio.room(s,.83,.245)
    dry=s.mix.copy()
    s.mix.fill(0)
    return dry

def score():
    s.pad(.01,[40,47,54,64],2.19,.024)
    for k in range(5):
        s.strike(.18+k*.48,.039,1.43-k*.086,-.37+.17*k,True)
    s.sweep(1.87,1.35,.072,True)
    s.thump(3.25,.211,.95,True)
    studio.phrase(3.25,12.75,'ecgab',(.9,1.05,.81,.31,1.19))
    studio.phrase(12.75,16.98,'ce',(.22,.52))
    studio.phrase(16.98,27.06,'egdcab',(.98,.88,.47,.92,1.14,1.12),True)
    s.thump(27.063,.31,.79,True)
    s.keys(27.08,76,.125,-.15)
    s.pad(27.03,[40,47,54,64],1.35,.043)
    studio.room(s,1.57,.37)
    return s.mix.copy()

def print_mix(fx,music):
    data=(fx+.90*music)*s.envelope(s.clock(end),.115,.73)[:,None]
    assert len(data)==N and np.isfinite(data).all()
    pcm=.832*np.tanh(1.42*data)
    sp.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','pipe:0',
            '-c:a','pcm_s24le',out/'stereo.wav'],input=pcm.astype('<f4').tobytes(),check=True)
    print('dBFS rms, peak',20*np.log10([s.rms(pcm),np.max(np.abs(pcm))]))
if __name__=='__main__':
    print_mix(location(),score())
