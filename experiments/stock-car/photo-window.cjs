// Two matching 6-second shots for the story reel. The same print mount, lens,
// street and lettering are used on both visits. Only the photograph changes.
const { chromium } = require('playwright')
const { readFileSync, existsSync } = require('node:fs')
const { join } = require('node:path')
const { spawn } = require('node:child_process')
const { once } = require('node:events')

async function windowSet(jpegs) {
  const photos=await Promise.all(jpegs.map(async jpeg=>{
    const img=new Image()
    img.src='data:image/jpeg;base64,'+jpeg
    await img.decode()
    if (img.width*2!==img.height*3) throw Error('Expected a 3:2 photo')
    return img
  }))
  let seed=67
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
  function canvas(w=2400,h=1320){
    const node=document.createElement('canvas')
    node.width=w
    node.height=h
    const ctx=node.getContext('2d')
    ctx.translate((w-1920)/2,(h-1080)/2)
    return ctx
  }
  let c=canvas()
  function rect(x,y,w,h,fill){
    c.fillStyle=fill
    c.fillRect(x,y,w,h)
  }
  function grad(x,y,w,h,...colors){
    const g=c.createLinearGradient(x,y,x+w,y+h)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function halo(x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,color.slice(0,7)+'00')
    rect(x-r,y-r,2*r,2*r,g)
  }
  function disk(x,y,r,color){
    c.fillStyle=color
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fill()
  }
  const shop=c
  // A dark timber display recess with a tungsten light above the frame.
  rect(-240,-120,2400,1320,'#1f1916')
  for(let x=-210;x<2160;x+=100){
    rect(x,0,99,1020,grad(x,0,99,0,'#130f0c','#36251c','#231913','#261b13','#0e0d0a'))
    for(let i=0;i<130;i++) rect(x+rnd()*99,rnd()*820,1,280*rnd(),'#e1975820')
  }
  halo(880,410,970,'#f2a14c66')
  rect(-240,0,2400,365,grad(0,0,0,345,'#0d0c0bf9','#140f0be0','#130e0d00'))
  for(const x of [304,1616]){
    rect(x,-120,4,416,'#20150c')
    disk(x,308,13,'#fff2b8')
    halo(x,308,108,'#ff952599')
    halo(x,308,38,'#fdb753dd')
  }
  // Books and a silver rangefinder on the left of the display.
  rect(-210,1002,2390,160,grad(0,1002,0,160,'#633b25','#ad6a37','#150e0b','#4c2e23'))
  for(let i=0;i<3;i++){
    const y=963-i*40,x=68+i*12
    rect(x,y,271,40,['#81432c','#4b4a37','#302118'][i])
    rect(x+4,y+4,267,31,grad(0,y,0,32,'#5f492e','#be965f','#9c784e'))
  }
  const metal=grad(75,0,250,0,'#292323','#c6ad84','#71665c','#bf9a73','#e2c696','#4d433b')
  rect(93,753,237,130,metal)
  rect(94,785,235,87,'#1b1513')
  for(const x of [106,275]) rect(x,742,38,11,metal)
  rect(262,762,46,19,'#120f0e')
  rect(266,764,38,15,'#38514c')
  for(let i=0;i<6;i++) disk(209,823,[62,59,55,45,43,36][i],
    ['#0f0d0b',metal,'#171516','#8c7760','#060a0b','#151a21'][i])
  disk(209,823,25,'#0a0b0e')
  disk(194,805,10,'#716652')
  disk(205,819,4,'#8aa6a6')
  // A flat-sided ceramic vase and eucalyptus.
  rect(1616,762,148,240,grad(1616,0,148,0,'#281b10','#a26c44','#b8844e','#58351b','#21180f'))
  for(let j=0;j<8;j++){
    c.save()
    c.translate(1685,762)
    c.rotate(rnd()*1.22-.56)
    const len=225+rnd()*335
    rect(-1,-len,3,len,'#473721')
    for(let h=40;h<len;h+=34){
      c.beginPath()
      const side=rnd()<.5?-1:1
      c.ellipse(20*side,-h-20,10+rnd()*11,35,-side*.81,0,Math.PI*2)
      c.fillStyle=grad(0,-h,side*26,-32,'#202018',rnd()<.55?'#716735':'#41482b')
      c.fill()
    }
    c.restore()
  }
  const inside=canvas()
  inside.filter='blur(4px)'
  inside.drawImage(shop.canvas,-240,-120)
  // Shadow, wood moulding, thin brass bead, cream board and inset print.
  c=canvas()
  const frame=c
  c.shadowColor='#130c09'
  c.shadowBlur=47
  c.shadowOffsetY=23
  rect(391,174,1138,828,'#170e09')
  c.shadowBlur=c.shadowOffsetY=0
  for(const [n,color] of [
    [3,'#68412d'],[5,'#a27343'],[7,'#402619'],[17,'#281611'],
    [21,'#6c461d'],[22,'#e2bf77'],[25,'#503626'],[28,grad(410,206,1040,750,'#c6ac88','#ffe8c3','#d4bf9a')]
  ])rect(391+n,174+n,1138-2*n,828-2*n,color)
  rect(451,232,1018,682,'#9b8668')
  rect(453,234,1014,678,'#fff1d6')
  // The opposite side of the quay, reflected in the front pane.
  c=canvas()
  const quay=c
  rect(-240,-120,2400,830,grad(0,0,0,700,'#5488a9','#fbe5bb'))
  for(let x=-230;x<2160;){
    const h=194+rnd()*436,w=106+rnd()*205
    rect(x,710-h,w,h,rnd()<.6?'#212331':'#463d3a')
    for(let u=x+16;u<x+w-24;u+=43) for(let v=740-h;v<695;v+=60){
      rect(u,v,27,38,rnd()<.3?'#deaf83':'#67605a')
      rect(u,v+32,27,6,'#28232e')
    }
    x+=w+10+rnd()*84
  }
  rect(-240,710,2400,490,grad(0,710,0,410,'#889295','#504246','#20272e'))
  for(let i=0;i<600;i++)rect(rnd()*2400-240,720+rnd()*210,10+rnd()*85,4,'#ffdaa454')
  const glass=canvas()
  glass.filter='blur(9px)'
  glass.drawImage(quay.canvas,-240,-120)
  c=canvas()
  const front=c
  for(const x of [21,1825]) {
    rect(x,-120,73,1320,grad(x,0,73,0,'#140e09','#734529','#1b110a','#46271b','#0d0b09'))
    rect(x+16,-120,2,1320,'#c0894b')
  }
  const gold=grad(0,34,0,115,'#b87433','#fff4c2','#e2bb74','#f8d899','#ad7439')
  c.font='900 97px "Songti SC", "STSong", serif'
  c.textAlign='center'
  c.textBaseline='middle'
  for(const [i,ch] of [...'海湾照相馆'].entries()){
    const x=960+149*(i-2)
    c.lineWidth=6
    c.strokeStyle='#25190e'
    c.strokeText(ch,x,106)
    c.fillStyle=gold
    c.fillText(ch,x,102)
  }
  for(const x of [227,1373]){
    rect(x,100,320,3,gold)
    rect(x+62,109,196,1,gold)
    disk(x,101,4,gold)
    disk(x+320,101,4,gold)
  }
  const out=canvas(1920,1080)
  const vignette=out.createRadialGradient(960,540,451,960,540,1152)
  vignette.addColorStop(0,'#1e100400')
  vignette.addColorStop(1,'#110d098c')
  window.expose=(last,index)=>{
    const t=index/143,u=last?1-t:t
    function layer(depth,draw){
      out.save()
      out.translate(960+depth*(92*u-46),540)
      out.scale(1+(u-.48)*depth*.094,1+(u-.48)*depth*.094)
      out.translate(-960,-540)
      draw()
      out.restore()
    }
    layer(.52,()=>out.drawImage(inside.canvas,-240,-120))
    layer(.86,()=>{
      out.drawImage(frame.canvas,-240,-120)
      out.drawImage(photos[+last],456,237,1008,672)
    })
    layer(1.15,()=>{
      out.globalAlpha=.113
      out.globalCompositeOperation='screen'
      out.drawImage(glass.canvas,-240+190*(u-.5),-120)
      out.globalAlpha=1
      out.globalCompositeOperation='source-over'
      out.drawImage(front.canvas,-240,-120)
    })
    c=out
    halo(1830-350*u,116,600,'#ffaf4b2c')
    rect(0,0,1920,1080,vignette)
    return out.canvas.toDataURL('image/jpeg',.965).split(',')[1]
  }
}

async function film(dir) {
  const paths=['open','close'].map(name=>join(dir,name+'.mp4'))
  if(paths.some(p=>existsSync(p))) throw Error('Choose a fresh window directory')
  const photos=['first','last'].map(name=>readFileSync(join(dir,name+'.jpg'),'base64'))
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage()
    await page.evaluate(windowSet,photos)
    for(const [index,file] of paths.entries()){
      const video=spawn('ffmpeg',['-v','error','-n','-f','image2pipe','-framerate','24','-c:v','mjpeg',
        '-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,'+
          'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709',
        '-c:v','libx264','-crf','15','-preset','fast','-colorspace','bt709',
        '-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',file],
        {stdio:['pipe','ignore','inherit']})
      const done=once(video,'close')
      try{
        for(let i=0;i<144;i++){
          const data=await page.evaluate(([last,n])=>window.expose(last,n),[index===1,i])
          if(!video.stdin.write(Buffer.from(data,'base64'))) await once(video.stdin,'drain')
        }
      }finally{
        video.stdin.end()
      }
      if((await done)[0]!==0)throw Error('Could not encode '+file)
    }
  }finally{
    await browser.close()
  }
}
// Standalone CLI. Both encoders and the browser have closed by this point.
// An inherited Chromium pipe can keep Node's event loop alive on macOS.
film(process.argv[2]).then(() => process.exit(0), error => {
  console.error(error)
  process.exit(1)
})
