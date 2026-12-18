// Run from this directory. Render the actual Web Audio graph in Chrome,
// independently of frame rate, the sound device and the user's volume.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'

const code = await build({
  stdin: { contents: "export * from './drive-sound'; export * from './race'", resolveDir: process.cwd() },
  bundle: true, write: false, format: 'iife', globalName: 'testDrive',
})
const crowd = (await readFile('recordings/763932.mp3')).toString('base64')
const browser = await chromium.launch({channel: 'chrome'})
try {
  const page = await browser.newPage()
  await page.addScriptTag({content: code.outputFiles[0].text})
  const checks = await page.evaluate(async sample => {
    const {Race, driveSound, gt, setChassis} = window.testDrive
    const sr = 48000
    const race = new Race('manual')
    race.player.s = 610
    race.other.s = 390
    const ctx = new OfflineAudioContext(2, sr * 6, sr)
    const noise = ctx.createBufferSource()
    const buf = ctx.createBuffer(1, sr, sr)
    const data = buf.getChannelData(0)
    for (let i = 0; i < sr; i++) data[i] = Math.sin(i * i * .732)
    noise.buffer = buf
    noise.loop = true
    noise.start()
    let loads = 0
    const update = driveSound(ctx, ctx.destination, noise, async () => {
      loads++
      return Uint8Array.from(atob(sample), c => c.charCodeAt(0))
    })
    const render = (id, inside = false, water = 0, paused = false) => {
      setChassis({...gt,id})
      update(4800, 1, paused, race, inside, water, water)
    }
    // Wait for the recording to decode before advancing the offline clock.
    const create = ctx.createBufferSource.bind(ctx)
    const loaded = new Promise(resolve => {
      ctx.createBufferSource = () => { resolve(); return create() }
    })
    render('m4')
    await Promise.race([loaded, new Promise((_,reject) =>
      setTimeout(() => reject(Error('crowd failed to decode')), 3000))])
    const steps = [
      () => render('458'), () => render('930'), () => render('formula'),
      () => render('m4',true), () => {race.gear++; render('m4')}, () => render('m4'),
      () => {race.player.s = 120; render('m4')},
      () => {race.player.s = 610; race.other.s = 612; race.other.d = 5; race.other.v = 26; render('m4')},
      () => {race.other.s = 390; race.player.v = 45; render('m4')},
      () => render('m4', false, 1), () => render('m4', false, 1, true),
    ]
    steps.forEach((step,i) => ctx.suspend((i+1)*.5).then(() => {step(); return ctx.resume()}))
    const result = await ctx.startRendering()
    const left = result.getChannelData(0), right = result.getChannelData(1)
    function energy(t, samples = left, duration = .15) {
      let sum = 0
      for (const value of samples.subarray(t * sr, (t + duration) * sr)) sum += value * value
      return Math.sqrt(sum / (duration * sr))
    }
    const rows = [], d = left.map((x,j) => j ? x-left[j-1] : 0)
    for(let i=0; i<12; i++){
      const time = i * .5 + .32
      rows.push([energy(time),energy(time,right),energy(time,d)])
    }
    return {rows,loads,cut:energy(2.55,left,.024),peak:left.reduce((m,x)=>Math.max(m,Math.abs(x)),0)}
  }, crowd)
  const {rows,loads,cut,peak} = checks
  console.table(rows.map(([l,r,edge]) => [l,r,edge].map(v=>v.toFixed(5))))
  console.log({loads,cut,peak})
  assert.equal(loads,1)
  assert.equal(new Set(rows.slice(0,4).map(row=>row[2].toFixed(5))).size,4)
  assert.ok(peak < .99 && rows.slice(0,11).every(row => row[0] > .005))
  assert.ok(rows[4][2] < rows[0][2] && cut < rows[6][0] * .55)
  assert.ok(rows[7][0] > rows[7][1] && rows[8][1] > rows[8][0])
  assert.ok(rows[10][2] > rows[9][2] && rows[11][0] < .0001)
  if (process.argv.includes('--listen')) {
    // Control for telemetry and position. Use the same dry straight, distant
    // traffic, no crowd, identical synthetic RPM sweep, one shift and lift.
    const pcm = []
    for (const id of ['930','m4','458','formula']) {
      const samples = await page.evaluate(async car => {
        const {Race, driveSound, gt, setChassis} = window.testDrive
        setChassis({...gt,id:car})
        const run = new Race('manual')
        run.player.s = 610
        const sr = 48000
        const ctx = new OfflineAudioContext(1, sr * 5, sr)
        const noise = ctx.createBufferSource()
        noise.buffer = ctx.createBuffer(1,sr,sr)
        const data = noise.buffer.getChannelData(0)
        let seed = 327
        for (let i=0;i<sr;i++) data[i] = (seed=seed*16807%2147483647)/1073741824-1
        noise.loop = true
        noise.start()
        const update = driveSound(ctx,ctx.destination,noise)
        function tick(t) {
          const power = t >= .42 && t < 3.92
          run.gear = t < 2.25 ? 1 : 2
          run.player.v = 8.7 * Math.min(3.5,Math.max(0,t-.42))
          const rpm = t < .42 ? 1100 : t < 2.25 ? 1100+2870*(t-.42)
            : t < 3.92 ? 3950+1500*(t-2.25) : 6455-2680*(t-3.92)
          update(rpm,Number(power),t>4.68,run)
        }
        tick(0)
        for (let i=1; i<300; i++) ctx.suspend(i/60).then(()=>{tick(i/60);return ctx.resume()})
        const audio = await ctx.startRendering()
        const bytes = new Uint8Array(audio.getChannelData(0).buffer)
        let binary=''
        for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
        return btoa(binary)
      }, id)
      pcm.push(Buffer.from(samples,'base64'))
    }
    execFileSync('ffmpeg',['-v','error','-y','-f','f32le','-ar','48000','-ac','1','-i','pipe:0',
      '-af','volume=9dB','-c:a','aac','-b:a','192k','-metadata','title=APEX / 911 Turbo · M4 CSL · 458 Italia · F26',
      '../../output/stock-car/APEX-Engine-Compare.m4a'],{input:Buffer.concat(pcm)})
  }
} finally {
  await browser.close()
}
