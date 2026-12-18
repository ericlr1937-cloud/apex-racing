"""Synchronous production sound for Last Light. 24fps at exactly 2000 samples per frame."""
from pathlib import Path
from types import SimpleNamespace
import runpy
import json
import sys
import subprocess as sp
import numpy as np

here=Path(__file__).resolve().parent
root=Path(sys.argv[1]).resolve()
def load(script):
    return SimpleNamespace(**runpy.run_path(str(here/(script+'.py'))))

audio=load('passage-mix')
s=audio.s
tour=load('grand-tour')
wind=load('crosswind-sound')
sr,spf=s.SR,audio.SPF
release=2719.5/24
S=s.TAU
assert spf==2000


def place(start, pair, gain, fade_in=.065, fade_out=.102):
    t=np.arange(len(pair))/sr
    n=start*spf
    s.mix[n:n+len(pair)]+=pair*(s.envelope(t,fade_in,fade_out)*gain)[:,None]


def motors():
    # Rebuild isolated location stems, before either score or master limiting.
    dry,room=tour.effects()
    cues=SimpleNamespace(**json.loads(sp.check_output(['node',here/'chasing-light-cues.mjs','--score'])))
    alt=tour.session()
    wind.gallery_and_bay(alt)
    wind.mountain(alt)
    wind.circuit(alt,cues)
    wet=here.parents[1]/'output'/'stock-car'/'Passage'
    t=s.clock(89)
    mute=audio.window(t,20.5,24.6,.27,.23)+audio.window(t,48.04,69.29,.36,.21)
    dry*=(1-mute)[:,None]
    room*=1-mute
    dry+=alt.mix
    room+=alt.send
    for channel in range(2):
        h=s.clock(1.3)
        impulse=s.air(h,220,3820)*s.envelope(h,.023,.17)*np.exp(-4.7*h)
        dry[:,channel]+=.24*s.conv(room,impulse/np.linalg.norm(impulse))[:len(t)]
        dry[:,channel]=s.colour(dry[:,channel],35,9720)
    # The microphone follows the lens. The helicopter loses high frequencies
    # and the engine moves down in the mix. The hard cuts retain short tails.
    for a,b,cut,points in [
        (0,588,54,[(0,.38),(52,.23),(75,.65),(99,.55),(129,.20),(145,.96),(189,.75),
                   (199,.49),(247,.57),(260,.77),(343,.68),(388,.62),(425,.50),(460,.73),
                   (510,.46),(556,.78),(584,.49)]),
        (756,2050,1152,[(756,.5),(838,.63),(884,.78),(933,.70),(937,.23),(974,.24),
                        (982,.76),(1044,.67),(1115,.52),(1152,.28),(1218,.32),(1225,.84),
                        (1267,.71),(1320,.62),(1334,.22),(1390,.4),(1450,.28),(1495,.34),
                        (1506,.71),(1600,.68),(1613,.22),(1657,.08),(1672,.89),(1736,.76),
                        (1747,.27),(1790,.31),(1828,.76),(1870,.71),(1880,.24),(1925,.24),
                        (1940,.51),(1976,.31),(1984,.75),(2048,.58)])]:
        gain=s.contour(t[a*spf:b*spf]*24,points)
        close=dry[a*spf:b*spf]
        muffled=np.column_stack([s.colour(z,50,1260) for z in close.T])
        far=np.clip(1.41-2.37*gain,0,.76)
        place(cut,close+(muffled-close)*far[:,None],gain,.089,.16)
    for first,frames,name,levels in [
        (642,288,'causeway',[(0,.49),(43,.52),(50,.34),(76,.55),(107,.48),(137,.29),
             (167,.62),(212,.53),(220,.35),(275,.47),(288,.31)]),
        (930,222,'wake',[(0,.48),(47,.75),(87,.69),(102,.41),(121,.54),(136,.92),
             (168,.81),(183,.49),(212,.62),(222,.4)])]:
        sample=audio.decode(wet/(name+'.wav'))
        assert len(sample)==frames*spf
        place(first,sample,s.contour(np.arange(len(sample))/spf,levels))
    for first,seconds,offset,level in [(897,4.8,10.7,.029),(1094,6.8,23.17,.037)]:
        place(first,wind.field(s,616807,offset,seconds,310,7500,.92),level,1.2,2.54)


def train():
    # Match the two bogies and four axles in alpine-express.ts.
    # A joint on the arch centreline is 7.7 m behind the nose datum
    # when the first coach centre passes it at 16 m/s.
    # Horn enters over the last grille shot, before the first sight of red.
    at=70.46
    t=s.clock(9.84)
    gain=s.contour(t,[(0,0),(1,.019),(1.55,.052),(3.55,.034),(4.42,.02),
                      (5.42,.031),(5.75,.084),(6.14,.112),(6.67,.062),(7.36,.036),(9.84,0)])
    pan=.74*np.tanh((t-5.235)*.64)
    road=s.air(t,48,215)+.52*s.air(t,198,606)+.21*s.air(t,1600,6400)
    bearing=np.sin(S*187*t+.33*np.sin(28*t))+.31*np.sin(S*374.7*t)
    s.add(at,gain*(road+.31*bearing)*(1+.085*s.air(t,3,16)),pan,.16)
    for i in range(6):
        for delta in [-6.1,-4.38,4.38,6.1]:
            u=75.75-at+(i*15.8+7.7+delta)/16
            # Earlier bridge joints carry the sound into the wide.
            u-=2*23.6/16
            q=s.clock(.283)
            ring=sum(a*np.sin(S*f*q)*np.exp(-b*q) for a,f,b in
                     [(1.35,143,28),(.67,363,36),(.33,2163,42),(.14,4622,43)])
            wheel=ring+(s.air(q,390,4670)+s.air(q,74,357))*np.exp(-31*q)
            amp=np.interp(u,t,gain)*s.rng.uniform(1.01,1.85)
            s.add(at+u,amp*wheel*s.envelope(q,.0018,.034),np.interp(u,t,pan),.43)
    # Air horn reeds and two separate mountain reflections.
    for k,hz in enumerate((277.18,329.63)):
        q=s.clock(1.64)
        contour=s.contour(q,[(0,.943),(.062,1.018),(.34,1.013),(1.49,.988),(1.64,.93)])
        phase=S*hz*np.cumsum(contour+.0018*s.air(q,2,37))/sr
        note=sum(a*np.sin(phase*j) for j,a in enumerate([0,1,.62,.43,.24,.078,.091,.042]))
        note=np.tanh(1.14*note+.094*s.air(q,541,3210))*s.envelope(q,.143,.64)
        start=71.615+.039*k
        s.add(start,note*.068,-.27,.8)
        for delay,level,side in [(.287,.028,.71),(.536,.017,-.77),(.91,.01,.38)]:
            s.add(start+delay,level*s.colour(note,111,1520),side,.54)
    q=s.clock(2.73)
    for side in [-1,1]:
        impact=s.air(q,53,332)+.17*s.air(q,1220,2570)
        s.add(75.36,.05*impact*s.envelope(q,.82,1.73),.84*side,.15)


def river():
    q=s.clock(15.85)
    at=101.52
    # Ground, wheel lens, aerial, driver. Throttle lifts under the shift.
    rpm=s.contour(q,[(0,8670),(1.74,10910),(1.85,8290),(3.12,9700),(4.82,11100),
                     (4.94,8660),(6.9,9450),(9.1,9700),(10.13,9500),(11.8,7200),
                     (12.32,8850),(14.2,10120),(15.85,8700)])
    level=s.contour(q,[(0,0),(.6,.135),(1.7,.161),(1.83,.065),(1.96,.156),(3.0,.11),
                       (3.13,.064),(4.98,.066),(5.1,.017),(6.78,.02),(6.95,.083),(8.78,.055),
                       (8.94,.012),(10.15,.01),(10.83,.029),(11.63,.003),(12.04,.004),
                       (12.5,.061),(12.68,.071),(13.44,.036),(14.67,.014),(15.85,0)])
    tour.old.motor(s,at,q,rpm,level,.24*np.sin(1.06*q),'gp',True)
    for side in (-1,1):
        intensity=s.contour(q,[(0,0),(.39,.018),(3,.018),(3.1,.063),(4.94,.06),(5.12,.012),
                               (6.9,.008),(7.2,.026),(8.7,.021),(9.15,.003),(12,.003),
                               (12.62,.046),(13.23,.015),(15.85,0)])
        s.add(at,(s.air(q,84,680)+.25*s.air(q,1050,5440))*intensity,.77*side)
    # One racing pass across a fixed microphone. Lay the crest of the real
    # pass just AFTER the shutter closes. Let the tunnel carry the decay.
    t=s.clock(6.74)
    # The source is a high-revving 2007 car. Pitch the pass down and
    # leave room for the six-cylinder exhaust as it enters the gallery.
    raw=wind.field(s,44289,7.66,6.74,94,4260)
    x=np.interp(.74*t,t,raw)
    peak=np.argmax(np.mean(x.reshape(-1,480)**2,axis=1))*.01
    dt=t-peak
    g=s.contour(dt,[(-4,0),(-2.4,.019),(-1,.032),(-.65,.004),(-.38,.003),
                    (-.22,.016),(.05,.057),(.58,.041),(1.5,.023),(2.76,.009),(3.8,0)])
    f=release+.49-peak
    sound=g*x*s.envelope(t,.18,.48)
    s.add(f,sound,.77*np.tanh(3.7*dt),.38)
    gust=s.air(t,47,418)+.19*s.air(t,550,3230)
    s.add(f,.085*gust*np.exp(-((dt-.014)/.235)**2),.8*np.tanh(5.2*dt),.20)
    for delay,pan in [(.141,-.74),(.22,.41),(.313,-.23)]:
        s.add(f+delay,.175*s.colour(sound,95,1200),pan,.53)


def details():
    for side in (-1,1):
        for a,b,level,lo,hi in [(0,3.51,.014,165,1750),(15.72,2.65,.024,81,862),
            (25.9,1.83,.027,83,1220),(59,2.46,.02,64,957),(68.9,4.53,.023,94,1502),
            (83.4,4.2,.025,91,866),(100.9,2.6,.029,101,1410),(109.44,10.56,.012,191,1720)]:
            q=s.clock(b)
            s.add(a,level*s.air(q,lo,hi)*s.envelope(q,b*.36,b*.51),side*.79)
    for a,l in [(.615,.68)]:
        for j in range(4):
            audio.tick(a+.044*j+.005*j*j,l*(.084+.033*j),790+51*j,.22,.022)
    # Half-press runs the focus motor with no detent or shutter impact.
    for at,level in [(46.28,.018),(75.22,.018),(110.66,.028)]:
        q=s.clock(.39)
        whirr=np.sin(S*(625*q-394*q*q))+.39*s.air(q,570,2450)
        s.add(at,level*whirr*s.envelope(q,.123,.227),.18)
        s.add(at+.027,level*s.air(q,143,651)*s.envelope(q,.135,.21),-.25)
    # Button travel, first curtain, then a softer spring return. Keep the
    # reset separate from the initial click even on a small mono speaker.
    for offset,pitch,level,length in [(-.053,962,.099,.014),(-.031,592,.153,.018),
              (0,684,.355,.015),(.004,1793,.203,.013),(.012,411,.162,.018),
              (.094,823,.23,.015),(.103,1308,.172,.013),(.118,484,.158,.024)]:
        audio.tick(release+offset,level,pitch,.03,length)
    q=s.clock(.16)
    s.add(release+.007,.052*s.air(q,1350,7440)*np.exp(-37*q)*s.envelope(q,.001,.035),-.09)
    s.add(release+.067,.043*s.air(q,380,3120)*np.exp(-27*q)*s.envelope(q,.026,.038),.12)
    for channel in range(2):
        q=s.clock(2.63)
        ir=s.air(q,122,3630)*np.exp(-3.05*q)*s.envelope(q,.021,.27)
        s.mix[:,channel]+=.42*s.conv(s.send,ir/np.linalg.norm(ir))[:len(s.mix)]
        s.mix[:,channel]=s.colour(s.mix[:,channel],34,16800)


if __name__=='__main__':
    motors()
    train()
    river()
    details()
    music=audio.decode(root/'score.wav')
    assert music.shape==s.mix.shape
    audio.print_wav('air',s.mix*1.51,root)
    audio.print_wav('mix',s.mix*1.12+music*.85,root)
