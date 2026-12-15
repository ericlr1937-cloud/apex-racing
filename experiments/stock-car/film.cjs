// Local, frame-accurate output from the same Director camera used by J.
// Usage: node film.cjs /tmp/apex-film proof|render|finish [segment starts]
const { chromium } = require('playwright')
const { spawn, execFileSync } = require('node:child_process')
const { once } = require('node:events')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const dir = path.resolve(process.argv[2] || '/tmp/apex-film')
const task = process.argv[3] || 'proof'
const subset = process.argv.slice(4).map(Number)
const out = path.resolve(__dirname,'../../output/stock-car')
const source = pathToFileURL(path.join(out,'APEX-Garage.html')).href
const fps = 24
const setups = [
  [0,4,'930','roof','coast','sunset'],
  [4,8,'930','depot','coast','sunset'],
  [8,10,'formula','depot','flare','sunset'],
  [10,12,'458','roof','pulse','sunset'],
  [12,28,'930','roof','coast','sunset'],
  [28,32,'formula','depot','flare','sunset'],
  [32,36,'458','roof','pulse','rain'],
  [36,48,'930','roof','coast','sunset'],
]
const file = (name)=>path.join(dir,name)
const reel = (start)=>'part-'+start+'.mov'
fs.mkdirSync(dir,{recursive:true})
function compositor() {
  const canvas=document.querySelector('#screen')
  const target=document.createElement('canvas')
  target.width=1920
  target.height=1080
  const g=target.getContext('2d',{alpha:false})
  const fade = x => Math.min(1,Math.max(0,x))
  function label(str,y,size,spacing,face='Pit',colour='#f5f2e9') {
    g.fillStyle=colour
    g.font='700 '+size+'px '+face
    g.textAlign='center'
    g.letterSpacing=spacing+'px'
    g.fillText(str,960+spacing/2,y)
  }
  window.expose = (index,samples,proof)=>{
    const t=index/24
    // Midpoint subframes over a 180-degree shutter. No interpolation across cuts.
    g.save()
    if(t<46){
      for(let i=0;i<samples;i++){
        window.renderTake(t+(i+.5)/samples/48)
        g.globalAlpha=1/(i+1)
        g.drawImage(canvas,0,0,1920,1080)
      }
    }
    g.restore()
    g.fillStyle='#000'
    g.fillRect(0,0,1920,88)
    g.fillRect(0,992,1920,88)
    if(t<.67 || t>=44.75) {
      g.save()
      g.globalAlpha=t<.67?1-fade(t/.67):fade((t-44.75)/1.05)
      g.fillRect(0,0,1920,1080)
      g.restore()
    }
    if(t>=42.15) {
      g.save()
      g.globalAlpha=fade((t-42.15)/.55)*fade((48-t)/.45)
      const rise=fade((t-44.55)/1.26)
      const dy=rise*rise*(3-2*rise)*215
      g.shadowColor='#05040ba0'
      g.shadowBlur=13
      label('A P E X',164+dy,29,8)
      label('LAST LIGHT',269+dy,104,14)
      g.restore()
    }
    if(t>=45.72) {
      g.save()
      g.globalAlpha=fade((t-45.72)/.26)*fade((48-t)/.36)
      label('930   LIONSHARP STUDIOS      /      458   VICENT091036   ·   THREE.JS      /      F26   APEX',643,27,2)
      label('ADAPTED MODELS   CC BY 4.0       /       MONZA   TUMFTM   ·   © OPENSTREETMAP CONTRIBUTORS',689,24,1.4,'Pit','#bcc1c2')
      label('ENVIRONMENTS   POLY HAVEN       /       SOUND & IMAGE   APEX MOTOR CLUB',735,24,1.4,'Pit','#bcc1c2')
      g.restore()
    }
    return target.toDataURL('image/jpeg',proof ? .94 : .994).split(',')[1]
  }
}
const baseVideo = ['-hide_banner','-v','error','-y']
const colour = ['-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv']
const tags = ['-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0']
async function capture() {
  const proof=task==='proof'
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  try {
    const groups=new Map()
    for(const [from,to,car,site,livery,weather] of setups){
      if(subset.length && !subset.includes(from)) continue
      const key=source+'?'+new URLSearchParams({car,site,livery,weather,track:'monza',quality:'cinema',adaptive:'off',director:'frames',lang:'zh'})
      if(!groups.has(key)) groups.set(key,[])
      groups.get(key).push({from,to})
    }
    for(const [url,ranges] of groups){
      const page=await browser.newPage({viewport:{width:1536,height:864},offline:true})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error'||/INVALID_|feedback loop/.test(m.text())) errors.push(m.text().slice(-550))})
      await page.goto(url)
      await page.waitForFunction(()=>typeof window.renderTake==='function', null, {timeout:60000})
      const size=await page.evaluate(async()=>{
        await document.fonts.load('700 100px Pit')
        const c=document.querySelector('#screen')
        return [c.width,c.height]
      })
      assert.deepEqual(size,[1920,1080])
      await page.evaluate(compositor)
      for(const {from,to} of ranges){
        console.log('Take',from,to)
        const ffmpeg=proof ? null : spawn('ffmpeg',[...baseVideo,'-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','pipe:0',
          '-vf','scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=tv,format=yuv422p10le',
          ...colour,'-c:v','prores_ks','-profile:v','2','-threads','4',file(reel(from))],{stdio:['pipe','ignore','inherit']})
        const done=ffmpeg&&once(ffmpeg,'close')
        try {
          for(let n=from*fps;n<to*fps;n++) {
            const t=n/fps
            if(proof && n%24!==12 && ![0.85,2.08,3.92,5.92,13.96,16,18.5,20.5,21.96,27,30,32,34,36,40.83,42,45.25,47].some(s=>Math.round(s*24)===n))continue
            const count=proof ? 1 : t<16 || t>=42 ? 2 : t<19 || (t>=22 && t<26) ? 3 :
              Math.abs(t-27)<.18 || Math.abs(t-40.82)<.18 ? 12 : 5
            const data=await page.evaluate(({n,count,proof})=>window.expose(n,count,proof),{n,count,proof})
            if(errors.length)throw Error(errors.join('\n'))
            const bytes=Buffer.from(data,'base64')
            if(proof)fs.writeFileSync(file('proof-'+String(n).padStart(4,'0')+'.jpg'),bytes)
            else if(!ffmpeg.stdin.write(bytes))await once(ffmpeg.stdin,'drain')
            if(!proof && !(n%96))console.log('frame',n)
          }
        } finally {if(ffmpeg) ffmpeg.stdin.end()}
        if(done)assert.equal((await done)[0],0)
      }
      await page.close()
    }
  } finally {await browser.close()}
}
function finish(){
  const list=file('takes.txt')
  fs.writeFileSync(list,setups.map(([s])=>'file '+reel(s)).join('\n')+'\n')
  const ff=(args)=>execFileSync('ffmpeg',[...baseVideo,...args],{stdio:'inherit'})
  const master=file('LAST-LIGHT-master.mov')
  ff(['-f','concat','-safe','1','-i',list,'-i',file('score.wav'),'-c:v','copy','-c:a','pcm_s24le','-ar','48000',...colour,master])
  const mp4=file('APEX-Last-Light.mp4')
  ff(['-i',master,'-c:v','libx264','-preset','fast','-crf','15','-threads','5','-profile:v','high','-pix_fmt','yuv420p',
    '-bf','2','-g','12','-flags','+cgop',...colour,...tags,'-c:a','aac','-b:a','320k','-ar','48000','-movflags','+faststart','-metadata','title=APEX · LAST LIGHT',mp4])
  for(const name of [master,mp4]){
    const media=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',name])).streams
    const [video,audio]=media
    assert.deepEqual([video.color_primaries,video.color_transfer,video.color_space],['bt709','bt709','bt709'])
    assert.deepEqual([video.width,video.height,video.r_frame_rate,video.nb_frames,audio.sample_rate,audio.channels],[1920,1080,'24/1','1152','48000',2])
    assert(Math.abs(Number(video.duration)-Number(audio.duration))<.03)
    ff(['-xerror','-i',name,'-f','null','-'])
    fs.copyFileSync(name,path.join(out,path.basename(name)))
  }
}
if(task==='finish')finish()
else capture().catch(e=>{console.error(e);process.exitCode=1})
