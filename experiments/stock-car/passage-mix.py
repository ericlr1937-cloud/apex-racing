"""One Frame Left. Two synchronous stereo prints without dialogue. 2,000 samples per frame."""
from pathlib import Path
import runpy
from types import SimpleNamespace
import subprocess as sp
import sys
import numpy as np

if __name__=='__main__':
    root, lap = map(Path, sys.argv[1:3])
s = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name('film-score.py'))))
SR = s.SR
SPF = SR//24
N = SPF*2880
s.mix.resize((N, 2), refcheck=False)
s.send.resize(N, refcheck=False)
shutter = 2693/24
TAU = np.pi*2


def decode(path):
    data = sp.check_output(['ffmpeg','-v','error','-i',path,'-vn','-ac','2','-ar',str(SR),'-f','f32le','-'])
    return np.frombuffer(data, '<f4').reshape(-1, 2)


def ramp(t, a, b):
    return .5-.5*np.cos(np.pi*np.clip((t-a)/(b-a), 0, 1))


def window(t, a, b, rise, fall):
    return ramp(t,a-rise,a)*(1-ramp(t,b,b+fall))


def tick(at, level, pitch, pan, length=.024):
    t = s.clock(length)
    base = np.sin(TAU*pitch*t) + .44*np.sin(TAU*pitch*2.63*t)
    s.add(at,level*(base+.71*s.air(t,1450,8100))*np.exp(-4*t/length)*s.envelope(t,.0004,.002),pan)


def print_wav(name, samples, destination=None):
    assert len(samples)==N and np.isfinite(samples).all()
    samples *= s.envelope(s.clock(120), .048, .76)[:,None]
    dest = .879*np.tanh(samples/.879)
    sp.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-',
            '-c:a','pcm_s24le',(root if destination is None else destination)/(name+'.wav')],
            input=dest.astype('<f4').tobytes(),check=True)
    print(name,'RMS dBFS',round(20*np.log10(s.rms(dest)),2),'peak',round(np.max(abs(dest)),4))


def effects():
    for start, frames, stem, level in [(54,274,'launch',.83),(328,336,'escarpment',.75),
                                        (664,288,'causeway',.70),(952,222,'wake',.76)]:
        x = decode(root/(stem+'.wav'))
        assert len(x)==SPF*frames
        s.mix[start*SPF:(start+frames)*SPF] = level*x

    # The car is already audible through the empty wet street before the
    # exterior cut. No score or shutter from the old edit is printed here.
    x = decode(lap)
    span = x[354*SPF:2042*SPF]
    t = np.arange(len(span))/SR+1164/24
    level = .69*ramp(t,48.5,49.03)
    level *= 1-.46*window(t,109.62,110.82,.14,.25)
    level *= 1-.49*window(t,shutter-.07,shutter+.08,.19,.18)
    level *= 1-.55*ramp(t,116.12,117.62)
    s.mix[1164*SPF:2852*SPF] += span*level[:,None]
    # Let rain arrive during the last truss bays. Keep the same texture on
    # the close wheel until the light returns, even across the change of set.
    wet = decode(Path(__file__).parent/'recordings'/'616807.mp3')
    for start,stop,offset,gain,rise,fall in [(36.78,40.92,12.44,.025,2.4,1.16),
                                            (48.28,50.92,24.5,.032,.52,1.81)]:
        at = round(start*SR)
        first = round(offset*SR)
        q = np.arange(round((stop-start)*SR))/SR
        hiss = np.stack([s.colour(x,365,8450) for x in wet[first:first+len(q)].T],axis=1)
        level = ramp(q,0,rise)*(1-ramp(q,stop-start-fall,stop-start))
        s.mix[at:at+len(q)] += gain*level[:,None]*hiss/s.rms(hiss)
    for side in (-1,1):
        for at,length,amp,low,high in [(0,3.08,.013,139,1810),(12.93,1.58,.021,92,790),
                                        (27.14,1.24,.024,160,1640),(38.94,2.03,.022,485,5500),
                                        (47.6,2.43,.019,200,3900),(109.25,2.12,.013,184,1436),
                                        (115.4,4.6,.021,116,1230)]:
            q=s.clock(length)
            s.add(at,amp*s.air(q,low,high)*s.envelope(q,length*.43,length*.52),side)
    # The thumb rolls over a detent twice. One full mechanical release only.
    for at in [.63,109.87]:
        for i in range(4):
            tick(at+.049*i+.004*i*i,.06+.025*i,820+i*43,.33,.019)
    for offset,pitch,level,duration in [(0,450,.49,.024),(.003,1740,.25,.017),
                                         (.022,705,.27,.012),(.045,315,.35,.022),(.049,1250,.17,.019)]:
        tick(shutter+offset,level,pitch,.04,duration)
    q=s.clock(.147)
    s.add(shutter+.012,.074*s.air(q,390,6320)*np.exp(-26*q)*s.envelope(q,.001,.023),-.09)
    return s.mix.copy()


def halo(at, notes, length, gain):
    t=s.clock(length)
    amp=s.envelope(t,min(.89,length*.31),min(2.4,length*.56))
    for side in [-1,1]:
        tone=np.zeros_like(t)
        for i,key in enumerate(notes):
            theta=TAU*s.hz(key)*(1+side*.00143)*t+.39*np.sin((2.12+.21*i)*t+i)
            tone+=np.sin(theta+.49*np.sin(2*theta)*np.exp(-1.42*t))/(1+i*.39)
        s.add(at,gain*amp*tone,side*.84)


def knock(at, gain, pitch=1):
    t=s.clock(.28)
    phi=TAU*(48*t+.98*(1-np.exp(-52*t)))*pitch
    x=np.tanh(1.65*np.sin(phi))*np.exp(-11*t)+.32*s.air(t,280,2210)*np.exp(-136*t)
    s.add(at,gain*x*s.envelope(t,.0007,.062))


def string(at, note, level, pan):
    t=s.clock(.95)
    phase=TAU*s.hz(note)*t
    x=np.sin(phase+1.29*np.exp(-10*t)*np.sin(phase*2.002))+.29*np.sin(phase*3.002)*np.exp(-6*t)
    x*=np.exp(-4.9*t)*s.envelope(t,.0014,.13)
    for delay,weight,pos in [(0,1,pan),(.375,.28,-pan),(.75,.09,pan)]:
        s.add(at+delay,x*level*weight,pos)


def score():
    s.mix.fill(0)
    # Sparse low strings and a dry, uneven four-bar phrase. Stop before the
    # spray reaches the windscreen and again while the lens finds the pair.
    for at, chord, length, gain in [
        (0,(38,57,64),4.6,.036),(4.43,(38,50,65),4.32,.032),(7.92,(45,52,62),5.82,.042),
        (13.31,(38,53,64),9.1,.043),(21.39,(34,53,60),6.91,.043),
        (27.43,(38,57,64),8.36,.044),(34.6,(33,52,62),5.67,.042),
        (47.9,(38,57,64),9.88,.037),(57.12,(34,53,60),8.3,.042),
        (64.74,(36,55,62),8.7,.047),(73.22,(38,53,64),8.54,.047),
        (80.86,(33,53,60),6.64,.041),(87.97,(34,53,62),9.94,.044),
        (97.2,(36,55,64),8.42,.04),(104.4,(33,52,62),5.18,.049),
        (112.65,(38,57,64),7.35,.052),(115.37,(50,65,69),4.6,.027)]:
        halo(at,chord,length,gain)
    for at in [2.69,4.45,7.6,10.33,13.667,27.667,39.667,44.4,48.92,74.375,86.21,103.79,113.33]:
        knock(at,.34,.88)
    for start,bars in [(13+2/3,13),(48+11/12,18),(88+11/12,10)]:
        for i in range(bars):
            at=start+2*i
            key=(26,26,26,29,22,22,24,24)[i%8]
            full = (i>=3 and start<80) or start>80
            if i%8==7:
                string(at+.74,57,.088,-.41)
                string(at+1.12,64,.071,.42)
                continue
            for j in ([0,3,6] if i%2 else [0,5]):
                ts=at+j*.25
                note=key+(12 if j==3 else 0)
                s.bass(ts+.041,note,.44 if j==0 else .243,.174 if j==0 else .131)
                knock(ts,.307 if j==0 else .214)
            if full:
                for j in (1,2.52,4,5.5,7.04):
                    q=s.clock(.12)
                    metal=s.air(q,5200,13000)*np.exp(-63*q)*s.envelope(q,.001,.028)
                    s.add(at+j*.25,.037*metal,.49*np.sin(j*4))
                tick(at+1.01,.137,309,-.31,.045)
            if i%4 in (0,2):
                string(at+.5,key+36,.108,-.32)
                string(at+1.385,key+31,.063,.38)
    string(114.33,69,.099,-.34)
    string(115.08,64,.071,.39)
    string(116.41,62,.082,.14)
    return s.mix


if __name__=='__main__':
    air=effects()
    print_wav('air',air.copy())
    music=score()
    print_wav('mix',air*.89+music)
