"""APEX / 远行 or 骤雨. Build 89 s of sound to the frame and assemble two scores."""
from pathlib import Path
from types import SimpleNamespace
import argparse
import json
import runpy
import subprocess as sp
import wave
import numpy as np

ROOT = Path(__file__).resolve().parent
wind = False
if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('rushes',type=Path)
    parser.add_argument('output',type=Path,nargs='?')
    parser.add_argument('--reuse-audio',action='store_true')
    parser.add_argument('--crosswind',action='store_true')
    args=parser.parse_args()
    wind=args.crosswind

old = SimpleNamespace(**runpy.run_path(str(ROOT/'chasing-light.py')))
reel = {**old.reel, **json.loads((ROOT/'grand-tour.json').read_text())}
order = 'grid shophouse gallery bay paris arches alpine crest flare apex lights'.split()
if wind:
    inserts=json.loads((ROOT/'crosswind.json').read_text())
    reel.update(inserts)
    order[2:5]=list(inserts)
takes = [(name, reel[name]['end']-reel[name]['cuts'][0]) for name in order]
duration = sum(n for _,n in takes)/24
assert duration == 89
sun = duration-(old.duration-old.sun)
credit = old.relay.CREDIT.replace('Into the Lane','Grand Tour').replace(
    '44289/ (excerpt,','44289/ and https://freesound.org/people/rfhache/sounds/60051/ (excerpts,')
credit += (' Leszkikrov 4X4 by clarabox and CryHam (CC0). Parked cars with new paint and number plates: '
           'Hyundai i20 by ANDREO12 and CryHam https://sketchfab.com/3d-models/hyundai-i20-c1f8bb74d4ef4ec9aa56a6ad159476c3 '
           'Subaru BRZ and wheels by Socksthecat and CryHam '
           'https://sketchfab.com/3d-models/subaru-brz-varis-8fecd93279644ada9111c5bfa2226327 '
           'https://sketchfab.com/3d-models/nissan-silvia-s15-custom-2c3481e502c24d818d23a5eb2be8dac9 '
           'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . '
           'Large Sandstone Blocks by Rob Tuytel / Poly Haven (CC0). '
           'APEX original F26 field, helmets, Paris-inspired street, harbour, coastal road and alpine stage. '
           'Fictional montage. No championship affiliation.')
if wind:
    sound = SimpleNamespace(**runpy.run_path(str(ROOT/'crosswind-sound.py')))
    credit=credit.replace('Grand Tour','Crosswind')+(
        ' Ferrari 458 Italia by vicent091036 https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6 '
        'BMW M4 CSL 2023 by Black Snow https://sketchfab.com/models/26d05968e63b4fc28205cbb9abb0ea41 '
        'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . Wheel rigs, drivers, paint, lighting '
        'and motion by APEX. Kloofendal Overcast (Pure Sky) by Greg Zaal / Poly Haven (CC0).')+sound.CREDIT


def session():
    s = SimpleNamespace(**runpy.run_path(str(ROOT/'film-score.py')))
    s.mix.resize((round(s.SR*duration),2),refcheck=False)
    s.send.resize(len(s.mix),refcheck=False)
    return s


def effects():
    s = session()
    cues = SimpleNamespace(**json.loads(sp.check_output(['node',str(ROOT/'chasing-light-cues.mjs'),'--score'])))
    old.pack(s,cues,True)
    old.roads(s)
    # Lay the existing production sound on the new edit at native speed.
    # Fade the sends as well as the stereo pair to avoid leaking the old cuts.
    for target in (s.mix, s.send):
        original = target[:round(old.duration*s.SR)].copy()
        target.fill(0)
        for a,b,shift in [(0,31.57,0),(31.37,43.83,12),(45.23,72,17)]:
            i,j,d = (round(sec*s.SR) for sec in (a,b,shift))
            fade = s.envelope(s.clock(b-a),.18 if a else .009,.22)
            target[i+d:j+d] = original[i:j]*(fade[:,None] if target.ndim==2 else fade)
    del original
    if wind:
        sound.dub(s,cues)
        return s.mix,s.send
    for kind,curve in [
        ('alley',[(31.24,3830,0,.22),(31.57,4650,.196,.03),(32.8,5080,.155,.09),
            (34.54,6030,.162,-.03),(34.7,4160,.255,-.18),(36.45,5170,.228,.01),
            (36.63,5210,.14,.18),(38.67,6250,.251,-.04),(38.89,4730,.081,-.1),
            (40.67,5850,.096,.04),(40.81,5890,.111,-.55),(41.71,6530,.278,-.34),
            (41.92,5300,.323,.07),(42.22,5020,.191,.57),(43.16,5430,.129,.64),(43.58,4800,0,.34)]),
        ('trail',[(55.31,5180,0,.15),(55.57,4560,.145,.28),(56.53,5180,.116,.1),
            (57.14,5480,.091,-.12),(57.28,3920,.066,-.23),(59.86,5030,.051,-.29),
            (61.6,5600,.039,-.3),(62.32,6030,.041,-.13),(62.58,5310,0,0)])
    ]:
        start = curve[0][0]
        t = s.clock(curve[-1][0]-start)
        times,*params = np.asarray(curve).T
        old.motor(s,start,t,*(np.interp(start+t,times,p) for p in params),kind)
    for side in (-1,1):
        t = s.clock(12.32)
        rumble = (1+.33*np.sin(s.TAU*(28*t+.56*t*t)))*s.air(t,65,763)+.32*s.air(t,880,4890)
        wet = s.contour(t,[(0,0),(.43,.021),(2.99,.018),(3.34,.029),(7.14,.021),(9,.011),
                           (10.13,.022),(10.49,.05),(10.92,.019),(12.31,0)])
        s.add(31.28,rumble*wet*s.envelope(t,.17,.31),side*.84,.16)
        t = s.clock(7.36)
        ridge_air = s.air(t,63,510)+.17*s.air(t,920,2570)
        s.add(55.24,.021*ridge_air*s.envelope(t,2.45,.43),side*.86,.44)
    for at in (31.5,34.67,38.875,41.92,43.5,55.5,62.5):
        s.sweep(at-.17,.52,.055 if at!=41.92 else .11,False,.87)
    return s.mix,s.send


def strings(s,at,note,length,level,pan,brass=False):
    # The upper harmonics bloom later than the fundamental, bow noise at
    # one end only. Tune adjacent desks independently in the panorama.
    t=s.clock(length+.14)
    f=s.hz(note)
    for side in (-1,1):
        p=s.TAU*f*t*(1+side*.00175)+.083*np.sin(s.TAU*(4.94+.13*side)*t)
        p+=.031*np.sin(48*t)+.34*side
        bloom=s.envelope(t,min(length*.37,.39),min(length*.48,.53))
        tone=np.sin(p)+(.48 if brass else .33)*np.sin(2*p+.32)
        tone+=bloom*(.24*np.sin(3*p+.86)+.163*np.sin(4*p)+.11*np.sin(5*p+1.74))
        tone+=.026*s.air(t,530,3200)*np.exp(-3*t)
        s.add(at+.007*side,tone*level*bloom,pan+.21*side,.47)


# Each bar is timed to a cut or camera move. The upper line widens from
# a fifth at ignition to a ninth over the valley, then returns to E.
harmony={
    'e': (28,[47,52,55,62,66]), 'c': (24,[48,52,55,59,64]),
    'g': (31,[47,50,55,62,69]), 'd': (26,[45,50,54,57,64]),
    'a': (21,[45,48,52,59,64]), 'b': (23,[47,51,54,57,66])
}
changes=[
    (0,'e',0),(3.5,'b',0),(5.5,'e',1),(7.5,'c',.89),(9.5,'g',.81),(11.5,'d',.77),
    (14.25,'e',.64),(16.25,'a',.6),(18.25,'b',.78),(20.5,'c',.87),(22.5,'d',.74),
    (24.5,'g',.46),(27,'c',.18),(29,'d',.39),
    (31.5,'e',.35),(34.67,'c',.43),(36.54,'g',.48),(38.875,'a',.34),(40.75,'b',.68),
    (43.5,'c',.78),(45.5,'d',.84),(48,'e',1),(50.83,'g',.96),(52.75,'d',.9),
    (55.5,'c',0),(59,'g',0),(62.5,'a',.64),(65,'c',.7),(66.75,'b',.63),
    (69.5,'e',1),(71.5,'g',.84),(73.5,'c',1),(75.5,'d',.99),(77.5,'a',.92),
    (79.5,'c',.85),(80.5,'b',.89),(82.5,'e',1),(84.5,'d',.83),(85.58,'e',.08)
]


def score(s,night):
    for i,(at,key,power) in enumerate(changes):
        length = (changes[i+1][0] if i+1<len(changes) else duration)-at
        root,chord = harmony[key]
        s.pad(at-.4,chord[1:] if night else chord[:4],length-.24,.023 if power else .038)
        s.bass(at,root,length-.03,.083 if night else .066)
        if not night:
            strings(s,at-.1,root+12,length,.038,-.31,True)
            strings(s,at+.05,chord[-1],length-.2,.026,.31)
        if not power:
            continue
        # The other arrangement uses a muted electric ostinato and rim
        # clicks. Keep percussion well away from the intake of the sun cut.
        for j in range(round(8*length)):
            beat=at+j/8
            if beat>=at+length-.03 or 68.9<beat<69.5: continue
            w=power*(1.06 if j%4==0 else .76)
            if night and j%2==0:
                note=chord[[1,2,0,2,3,1,4,2][j//2%8]]
                s.keys(beat,note+12,.102*w,.46*(-1)**(j//2),True)
                s.bass(beat,root+(12 if j%8 else 0),.192,.077*w)
            if not night and j%16 in (0,3,6,10,13):
                strings(s,beat,chord[0 if j%4 else 1]-(12 if j%8 else 0),.184,.058*w,.03,True)
            if j%8==0 or (j%16 in [6,12] and power>.67):
                s.thump(beat,.213*w,1 if night else .91,j==0 and i in (2,6,19,24,32))
            if j%8==4:
                s.strike(beat,w*.124,1.13 if night else .78,.14*(-1)**i)
            if night and j%2==1:
                s.strike(beat,.042*w,1.16,.46*(-1)**(j//2),True)
    for i in range(5):
        s.strike(.5+i,.092,.77+.084*i,(-1)**i*.32,True)
        s.thump(.5+i,.156,1.21-.069*i)
    for at,step,notes in [
        (.5,1,[64,71,74,71]),(5.5,.75,[64,71,74,78,76,74,67]),
        (14.25,.75,[64,71,74,72,71,66]),(20.5,1,[67,71,74,76]),
        (24.5,1.25,[79,76,71,74,69]),(31.5,.75,[76,71,67,66,64,67]),
        (36.54,.59,[74,71,67,64,72,71,69]),(40.75,.62,[66,71,75,78]),
        (43.5,.875,[76,79,78,74,69]),(48,.667,[64,71,74,78,76,71,67,66,69]),
        (55.5,1.17,[79,78,76,71,74,69]),(62.5,.75,[72,71,69,67,66,71,75,78]),
        (69.5,.75,[76,71,74,78,79,83,81,78,76,74,72]),(78,.625,[72,69,67,71,75,78]),
        (82.5,.75,[79,78,76,74]),(85.58,1.08,[71,76])
    ]:
        for j,note in enumerate(notes):
            beat=at+step*j
            level=.131 if 31.49<=beat<41 or 55.5<=beat<62.5 else .085
            if night:
                s.keys(beat,note-12,level*.88,.32*(-1)**j)
            else:
                s.keys(beat,note,level,.23*(-1)**j)
                if 55.5<=beat<62.5 or 69.5<=beat<77.5:
                    strings(s,beat-.078,note-12,step*1.14,.055,.19)
    for at in (5.5,14.25,27,31.5,41.92,48,55.5,62.5,69.5,82.5,85.58):
        s.sweep(at-.62,.65,.062,True,1.08)
        s.thump(at,.233 if night else .184,.82,True)


def master(stems,night):
    s=session()
    t=s.clock(duration)
    score(s,night)
    # Bring the strings forward as the aircraft climbs. The engine recedes
    # in the effects stem, independent of which score is being auditioned.
    automation=s.contour(t,[(0,.88),(5.48,.84),(5.55,.63),(14.11,.74),(15,.89),
        (27,.98),(31.5,.92),(41.74,.86),(42,.69),(48,.8),(54.9,.71),(56.8,1.14),
        (61.97,1.1),(62.55,.72),(69.1,.87),(69.5,.74),(77,.75),(82.5,.84),(85.48,.65),(86.5,1)])
    if wind:
        automation*=s.contour(t,[(26.1,1),(26.48,.68),(27.44,.45),(28.42,1),
                                 (31.1,1),(31.51,.6),(34.19,.87),(34.33,.56),(35.94,.59),
                                 (36.33,.89),(37,1),(41.8,1),(42.31,.62),(43.47,1)])
    s.mix*=automation[:,None]
    s.mix+=stems[0]
    s.send*=automation
    s.send+=stems[1]
    for ch in range(2):
        q=s.clock(1.78)
        ir=s.air(q,180,4430)*np.exp(-4.48*q)*s.envelope(q,.017,.31)
        s.mix[:,ch]+=.38*s.conv(s.send,ir/np.linalg.norm(ir))[:len(t)]
        s.mix[:,ch]=s.colour(s.mix[:,ch],30,17100)
    old.relay.solar_cut(s,t,s.mix,sun)
    out=np.tanh(1.56*s.mix*s.envelope(t,.102,1.25)[:,None])
    out*=.788/np.max(np.abs(out))
    assert np.isfinite(out).all()
    print('Night' if night else 'Strings','RMS dBFS',20*np.log10(s.rms(out)),
          'correlation',np.corrcoef(out.T)[0,1],flush=True)
    return out.astype('<f4').tobytes()


def tracks(rushes):
    audio=effects()
    for night in [False,True]:
        signal=master(audio,night)
        with wave.open(str(rushes/('night.wav' if night else 'strings.wav')),'wb') as f:
            f.setparams((2,2,48000,0,'NONE','NONE'))
            f.writeframes((32767*np.frombuffer(signal,dtype='<f4')).round().astype('<i2').tobytes())


def review(output):
    # Derive chapter boundaries directly from the cut list. Keep the seven
    # second mountain pullback independently seekable for camera review.
    names = ['上海发车', '老街', '临海柱廊', '海湾大道', '巴黎街头', '穿过拱廊',
             '山间拉力', '越过山脊', '穿光', '一号弯', '冲线']
    if wind:
        names[2:5]=['458 出海','海湾追逐','M4 雨街']
    entries = []
    offset = 0
    for (key, frames), name in zip(takes, names, strict=True):
        entries.append((offset, name))
        if key=='sprint31':
            entries.append((offset+reel[key]['cuts'][1]-reel[key]['cuts'][0],'路边观赛'))
        if key == 'alpine':
            cuts = reel[key]['cuts']
            entries.append((offset + cuts[3] - cuts[0], '无人机拉远'))
            entries.append((offset + cuts[4] - cuts[0], '车顶机位'))
        offset += frames
    metadata = ';FFMETADATA1\n'
    for i, (start, title) in enumerate(entries):
        end = entries[i+1][0] if i+1 < len(entries) else offset
        metadata += f'[CHAPTER]\nTIMEBASE=1/24\nSTART={start}\nEND={end}\ntitle={title}\n'
    sp.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(output),
            '-i',str(output.with_name(output.stem+'-Night-720p.mp4')),
            '-f','ffmetadata','-i','pipe:0','-map','0:v:0','-map','0:a:0','-map','1:a:0',
            '-map_metadata','0','-map_chapters','2','-c','copy',
            '-metadata:s:a:0','handler_name=弦乐与钢琴','-metadata:s:a:1','handler_name=电子',
            '-disposition:a:0','default','-disposition:a:1','0','-movflags','+faststart',
            str(output.with_name(output.stem+'-Review.mp4'))],input=metadata.encode(),check=True)


def finish(rushes,output):
    def signal():
        return sp.check_output(['ffmpeg','-v','error','-i',str(rushes/'strings.wav'),'-f','f32le','-'])
    title='APEX / 骤雨 / Crosswind' if wind else 'APEX / 远行 / Grand Tour'
    old.relay.encode(rushes,output,takes,title,credit,signal,fade=17)
    # The smaller audition copy carries the electronic version throughout.
    sp.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(output),'-i',str(rushes/'night.wav'),
        '-map','0:v:0','-map','1:a:0','-map_metadata','0','-metadata','title='+title.rsplit('/',1)[0]+'/ Night Drive',
        '-vf','scale=1280:720:flags=lanczos,format=yuv420p','-c:v','libx264','-threads','5',
        '-preset','fast','-crf','20','-maxrate','3500k','-bufsize','5000k','-r','24',
        '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv',
        '-c:a','aac','-b:a','224k','-movflags','+faststart',str(output.with_name(output.stem+'-Night-720p.mp4'))],check=True)
    review(output)


if __name__=='__main__':
    if not args.reuse_audio:
        tracks(args.rushes)
    if args.output:
        finish(args.rushes,args.output)
