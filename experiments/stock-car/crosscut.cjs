// node experiments/stock-car/crosscut.cjs proof|render [city|mountain|relay|passage|sunset|chasing|tour|individual sets]
// Serve only the assets in this checkout. The film set exists only in the capture tab.
const { chromium } = require('playwright')
const { build, stop } = require('esbuild')
const path = require('node:path')
const fs = require('node:fs')
const { once } = require('node:events')
const { spawn, execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')

const origin = 'http://127.0.0.1:18727'
const dir = process.env.CROSSCUT_DIR || '/tmp/apex24-crosscut'
const file = name => path.join(dir, name)
const render = process.argv[2] === 'render'
const signature = process.env.APEX_SIGNATURE==='1'
const basis = path.resolve(path.dirname(require.resolve('three')), '../examples/jsm/libs/basis')
const ff = ['-v', 'error', '-y']
const tags = ['-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv']
const relay = ['straight','lane']
const passage = ['pit','arcade','ridge','flyby']
const sunset = ['pit','arcade','summit','slipstream']
const reel = require('./chasing-light.json')
const inserts = {...require('./grand-tour.json'),...require('./crosswind.json')}
const tour = ['grid','shophouse','gallery','bay','paris','arches','alpine','crest','flare','apex','lights']
const wind = [...tour.slice(0,2),...Object.keys(require('./crosswind.json')),...tour.slice(5)]
const takes = {
  streetRun:[0,708,[1,31,61,81,96,123,150,175,198,211,217,223,240,272,286,301,322,337,365,381,400,428,447,478,511,540,574,603,624,640,650,674,707]],
  blue81: [0,108,[0,16,38,66,67,91,107]],
  pass81: [0,168,[0,18,33,44,45,53,65,70,79,92,93,106,120,134,144,156,165,167]],
  start81: [0,150,[0,18,37,58,60,72,82,91,101,110,111,123,135,143,149]],
  dash81: [0,48,[0,14,27,40,47]],
  river81: [0,230,[0,16,32,53,54,74,97,98,123,145,146,166,184,205,229]],
  flag81: [0,460,[0,30,59,60,91,119,120,139,150,163,173,174,196,215,216,243,263,264,290,303,304,321,344,363,373,374,383,392,410,432,459]],
  sun81: [0,120,[0,16,35,36,55,71,72,96,119]],
  rain81: [0,228,[0,24,47,48,66,83,84,105,131,132,150,167,168,184,194,198,204,216,227]],
  rainFinder: [175,222,[175,188,192,199,205,211,221]],
  finder: [1114,1140,[1114,1126,1139]],
  river: [0,402,[0,31,63,64,88,111,112,133,155,156,183,203,204,219,241,263,264,290,315,316,368,401]],
  pickups: [0,430,[0,23,50,51,79,112,113,139,177,178,197,214,236,241,242,275,311,312,355,397,398,412,429]],
  launch: [0,274,[0,13,30,44,45,56,71,81,82,107,125,126,145,155,156,187,203,204,214,224,245,259,273]],
  finishRoll: [0,185,[0,30,53,54,59,73,80,85,89,93,98,99,124,159,184]],
  wake: [0,222,[0,16,24,36,41,50,58,70,82,94,96,121,133,134,160,174,175,190,197,205,221]],
  causeway: [0,288,[0,19,42,48,62,80,84,109,125,127,146,166,168,198,214,216,250,275,287]],
  escarpment: [0,336,[0,34,65,66,91,113,115,132,152,155,179,200,203,225,252,253,269,280,282,307,335]],
  lastFrame: [0,432,[0,27,53,54,75,107,108,135,149,150,161,164,171,179,180,195,206,215,221,222,242,269,270,285,303,308,317,318,324,335,347,348,384,431]],
  summit: [252,360,[252,265,277,288,298,304,310,316,321,325,329,333,337,340,343,345,347,349,351,353,355,356,357,358,359]],
  slipstream: [360,480,[360,361,362,363,364,365,367,369,371,374,377,381,386,390,395,400,406,412,420,427,433,440,447,454,460,467,474,479]],
  pit: [0,90,[0,17,31,43,54,64,72,78,82,85,87,88,89]],
  arcade: [90,252,[90,91,92,95,98,102,109,114,127,139,155,175,189,204,214,220,225,230,234,239,243,246,249,251]],
  ridge: [252,360,[252,254,258,262,268,275,281,286,293,298,304,309,315,322,328,334,340,346,352,356,358,359]],
  flyby: [360,480,[360,361,363,368,374,380,386,393,400,406,412,420,427,433,440,447,454,460,467,474,479]],
  straight: [0,90,[0,18,36,52,63,72,80,84,86,87,88,89]],
  lane: [90,288,[90,91,92,93,95,100,108,114,120,132,144,153,162,174,182,190,196,202,206,210,217,225,234,246,260,271,283,287]]
}

let boundary = 0
for (const [name, {cuts, end}] of Object.entries(reel)) {
  assert.equal(cuts[0], boundary)
  const proof = cuts.flatMap((at,i) => {
    const next = cuts[i+1] ?? end
    assert(next > at)
    return [at, Math.floor((at+next)/2), next-1]
  })
  if (name==='divide' || name==='flare') {
    for (let n=1248;n<1277;n+=2) if (n>=boundary && n<end) proof.push(n)
  }
  takes[name] = [boundary, end, proof]
  boundary = end
}
assert.equal(boundary, 72*24)
for(const [name,{cuts,end}] of Object.entries(inserts)){
  const proof=cuts.flatMap((a,i)=>{
    const b=cuts[i+1]??end
    assert(b>a)
    return [a,...[.25,.5,.75].map(w=>Math.floor(a+(b-a)*w)),b-1]
  })
  if(name==='crest')proof.push(1249,1251,1253,1255,1257)
  takes[name]=[cuts[0],end,proof]
}
assert.equal(tour.reduce((n,key)=>n+takes[key][1]-takes[key][0],0),89*24)
assert.equal(wind.reduce((n,key)=>n+takes[key][1]-takes[key][0],0),89*24)

function lightSamples(n) {
  if (!render) return 5
  if (Math.abs(n+0.5-1260)<11 || Math.abs(n+0.5-342)<5) return 48
  if (n<84 || (n>=648 && n<696) || (n>=1044 && n<1092) || n>=1632) return 12
  if ((n>=132 && n<192) || (n>=462 && n<540) || (n>=978 && n<1044) || n>=1236 && n<1322) return 28
  return 20
}

async function shoot(browser, bundle, set) {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('console', msg => {
    if (msg.type() === 'error' || /INVALID_|feedback loop/.test(msg.text())) errors.push(msg.text().slice(-1600))
    if (msg.type() === 'log') console.log(msg.text())
  })
  page.on('pageerror', err => errors.push(err.message))
  page.on('response', res => { if (!res.ok()) errors.push(res.status() + ' ' + res.url()) })
  await page.route('**/draco/draco*',route=>route.fulfill({
    path:path.resolve(basis,'../draco/gltf',path.basename(route.request().url()))
  }))
  await page.route('**/basis/basis_transcoder.*', route => route.fulfill({
    path: path.join(basis, path.basename(route.request().url()))
  }))
  const assets = path.resolve(__dirname,'../../output/stock-car/assets')
  await page.route(origin + '/assets/**', route => {
    const filename = path.resolve(assets, new URL(route.request().url()).pathname.slice(8))
    assert(filename.startsWith(assets + path.sep))
    return route.fulfill({ path: filename })
  })
  await page.route(origin + '/crosscut.html*', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,"><body></body>'
  }))
  const lookback = set==='flyingLap' && process.env.APEX_LOOKBACK==='1'
  await page.goto(origin + '/crosscut.html?set=' + set + (lookback?'&lookback=1':'') + (signature?'&signature=1':''))
  await page.addScriptTag({ content: bundle })
  await page.evaluate(() => window.prepare)
  const fullLap=set==='flyingLap'
  const passageTake=['wake','causeway','escarpment','launch'].includes(set)
  if(passageTake){
    const track=await page.evaluate(()=>window.passageTake)
    assert.equal(track.length,takes[set][1])
    fs.writeFileSync(file(set+'.json'),JSON.stringify(track))
  }
  if(set==='lastFrame'||fullLap||set==='finishRoll'||set==='river')fs.writeFileSync(file('100-0471.jpg'),Buffer.from(await page.evaluate(()=>window.photograph),'base64'))
  let cuts=[]
  if(fullLap){
    const take=await page.evaluate(()=>window.raceTake)
    fs.writeFileSync(file('take.json'),JSON.stringify(take))
    cuts=take.cuts.map(c=>({id:c.id,frame:Math.round(c.t*24)}))
    const proof=cuts.flatMap(({frame},i)=>{
      const end=cuts[i+1]?.frame??take.frames
      return [frame,Math.floor((frame+end)/2),end-1]
    })
    takes[set]=[0,take.frames,proof]
    // Re-expose one shot at its original absolute times for editorial fixes.
    if(render && process.env.APEX_SHOT){
      const i=cuts.findIndex(c=>c.id===process.env.APEX_SHOT)
      assert(i>=0,'Unknown shot for flyingLap')
      takes[set]=[cuts[i].frame,cuts[i+1]?.frame??take.frames,proof]
    }
  }
  if (errors.length) throw Error(errors.join('\n'))
  console.time(set)
  const [a,b,proof] = takes[set] || [0,144,null]
  const [start,end]=(signature||set==='streetRun')&&process.env.APEX_RANGE ? process.env.APEX_RANGE.split(':').map(Number) : [a,b]
  assert(Number.isInteger(start)&&Number.isInteger(end)&&a<=start&&start<end&&end<=b)
  const encoder = render && spawn('ffmpeg', [
    ...ff, '-f', 'image2pipe', '-framerate', '24', '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-vf', 'scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=tv,format=yuv420p',
    ...tags, '-an', '-c:v', 'libx264', '-threads', '4', '-preset', 'fast', '-crf', '13',
    '-g', '24', '-force_key_frames', '0,2,4', '-movflags', '+faststart', file(set + '.mp4')
  ], { stdio: ['pipe','ignore','inherit'] })
  const closed = encoder && once(encoder, 'close')
  try {
    const picks=!render && process.env.APEX_STILLS?.split(',').map(Number)
    for (let n = start; n < end; n++) {
      if (!render && (picks ? !picks.includes(n) : proof ? !proof.includes(n) : ![0,24,47].includes(n % 48) && n !== 65)) continue
      const macro = set === 'city' ? n >= 48 && n < 96 : n < 48
      const seam = Math.abs(n + .5 - 90) < 3 || Math.abs(n + .5 - 360) < 3
      const fast = n <= 123 || n >= 188 && n <= 218 || n >= 323 && n <= 390
      const sunTake = set === 'summit' || set === 'slipstream'
      const detail = (set==='rain31'&&n>=67&&n<108)||(set==='coast31'&&n<519)
      const shot=fullLap&&cuts.findLast(c=>c.frame<=n).id
      const samples = set==='streetRun' ? (render?Number(process.env.APEX_TEMPORAL||(n<40?40:(n>=204&&n<256||n>=411&&n<444)?42:24)):4) : set==='blue81' ? (render?30:4) : set==='start81'||set==='pass81' ? (render?26:4)
        : set==='flag81' ? (render?((n>=120&&n<174||n>=374)?30:18):4)
        : set==='river81'||set==='dash81' ? (render?26:4)
        : set==='sun81'||set==='rain81' ? (render?(set==='rain81'&&(n>=168||n>=48&&n<84)?32:20):4)
        : signature ? (render ? (set==='grid'||set==='apex'?22:set==='alpine'?13:
          set==='river'&&n>=64&&n<112?36:18) : 4)
        : set==='pickups' ? (render?(n<25?36:18):4) : set==='finishRoll' ? (render?(n>=54&&n<99?34:18):5)
        : passageTake ? (render ? (set==='wake'&&n>=175||set==='causeway'&&n>=126&&n<168?20:12) : 3)
        : fullLap ? (!render?5:shot==='lens'||(lookback&&shot==='bonnet')?48:
        ['stripe','street','junction','birds','tow','wheel','paddle','brakes'].includes(shot)?32:
        ['bridge','cape','rooftops','buildings','lastTurn','print','east'].includes(shot)?14:22)
        : set==='lastFrame' ? (render?(n>=270&&n<290?64:n>=180&&n<222||n>=290&&n<348?38:24):7)
        : detail ? (render?42:10)
        : set==='rain31' ? (render?(n>=218?36:23):5)
        : set==='sprint31'&&n>=633&&n<681 ? (render?38:5)
        : set==='paris' ? (render?(n>=222?36:23):5)
        : set==='crest' && n>=1227 ? (render?44:5)
        : set==='alpine'&&n>=1044 ? (render?(n<1212?14:22):5)
        : Object.hasOwn(reel,set)||Object.hasOwn(inserts,set) ? lightSamples(n)
        : sunTake ? (render ? (seam || (n>=349 && n<370) ? 54 : n >= 310 && n < 417 ? 32 : 20) : 6)
        : proof ? (seam ? 48 : render ? (fast ? 28 : 18) : 5)
        : render ? (macro ? 16 : 9) : 4
      const data = await page.evaluate(([frame,count]) => window.expose(frame,count), [n,samples])
      if (errors.length) throw Error(errors.join('\n'))
      const bytes = Buffer.from(data, 'base64')
      assert(bytes.length > 10000)
      if (encoder) {
        if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain')
        if (!(n % 24)) console.timeLog(set, n)
      } else fs.writeFileSync(file(set + '-' + n + '.jpg'), bytes)
    }
  } finally {
    if (encoder) encoder.stdin.end()
    await page.close()
  }
  if (closed) {
    assert.equal((await closed)[0], 0)
    const src = file(set + '.mp4')
    const streams = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-of','json',src])).streams
    const [v] = streams
    assert.deepEqual([streams.length,v.codec_name,v.width,v.height,v.r_frame_rate,v.nb_frames,v.color_space],
      [1,'h264',1920,1080,'24/1',String(end-start),'bt709'])
    execFileSync('ffmpeg',[...ff,'-xerror','-i',src,'-f','null','-'])
    execFileSync('ffmpeg',[...ff,'-i',src,'-vf',
      "select='eq(mod(n,48),0)+eq(mod(n,48),24)+eq(mod(n,48),47)',scale=640:360,tile=3x3",
      '-frames:v','1','-q:v','2',file(set + '-sheet.jpg')])
  }
  console.timeEnd(set)
}

async function main() {
  fs.mkdirSync(dir, { recursive: true })
  const result = await build({
    entryPoints: [path.join(__dirname, 'crosscut.ts')], write: false, bundle: true, target: 'es2022',
    format: 'iife'
  })
  // The in-memory bundle is the only build. Release its worker before shooting.
  await stop()
  const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']})
  try {
    const choice = process.argv[3]
    const sets = !choice ? ['city','mountain'] : choice==='relay' ? relay : choice==='passage' ? passage
      : choice==='sunset' ? sunset : choice==='chasing' ? Object.keys(reel) : choice==='tour'?tour:choice==='wind'?wind:process.argv.slice(3)
    for (const set of sets) {
      assert(Object.hasOwn(takes,set)||set==='city'||set==='mountain')
      await shoot(browser, result.outputFiles[0].text, set)
    }
  } finally {
    await browser.close()
  }
}
main().catch(err => { console.error(err); process.exitCode = 1 })
