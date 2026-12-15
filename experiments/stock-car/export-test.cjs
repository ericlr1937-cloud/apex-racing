const { chromium } = require('playwright')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { execFileSync } = require('node:child_process')
const { mkdirSync } = require('node:fs')
const assert = require('node:assert/strict')
const dir = process.env.APEX_SHOTS || '/tmp/apex-export'
const offline = process.argv.includes('--offline')
const base = offline ? pathToFileURL(path.resolve(__dirname,'../../output/stock-car/APEX-Garage.html')).href :
  process.env.APEX_URL || 'http://127.0.0.1:18727/APEX.html'
mkdirSync(dir,{recursive:true})
async function run() {
  const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  try {
    const p = await browser.newPage({viewport:{width:1344,height:840},offline})
    const errors = []
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{
      if (m.text().includes('Film export') || /INVALID_|feedback loop|Shader Error/.test(m.text())) {
        console.log(m.text().slice(-400))
        errors.push(m.text())
      }
    })
    const status = p.locator('#cancelExport')
    const button = p.locator('#makeFilm')
    const size = () => p.evaluate(()=>{const c=document.querySelector('#screen');return [c.width,c.height]})
    await p.goto(base+'?car=930&track=monza&lang=zh&quality=cinema&site=quay&livery=flare&weather=rain')
    await p.locator('#loader').waitFor({state:'hidden'})
    await p.locator('#locations[data-site=quay][aria-busy=false]').waitFor()
    const initial = await size()
    await button.click()
    await status.waitFor()
    assert.deepEqual(await size(), [1920,1080])
    await p.keyboard.press('k')
    assert.equal(await p.locator('body.capturing').count(),0)
    await p.keyboard.press('Escape')
    await button.waitFor()
    assert.deepEqual(await size(),initial)
    console.log('Cancel and restore passed')
    if (process.argv.includes('--full')) {
      const result = p.waitForEvent('download',{timeout:600000})
      await p.keyboard.press('Shift+j')
      const timer = setInterval(async()=>console.log(await status.textContent({timeout:1000}).catch(()=>'')),12500)
      const movie = path.join(dir,'custom.mp4')
      try {
        await status.waitFor()
        const d = await result
        await d.saveAs(movie)
      } finally {clearInterval(timer)}
      await button.waitFor()
      assert.deepEqual(await size(),initial)
      const streams = JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',movie])).streams
      const v = streams.find(s=>s.codec_type==='video'), a = streams.find(s=>s.codec_type==='audio')
      console.log(v.codec_name, v.width, v.height, v.nb_frames, v.avg_frame_rate, v.duration, a.codec_name, a.duration)
      assert.deepEqual([v.width,v.height,v.nb_frames,v.avg_frame_rate,a.sample_rate,a.channels],[1920,1080,'1152','24/1','48000',2])
      assert.ok(Math.abs(v.duration-48)<.02 && Math.abs(a.duration-48)<.02)
      execFileSync('ffmpeg',['-v','error','-xerror','-i',movie,'-f','null','-'])
    }
    assert.deepEqual(errors,[])
    console.log('PASS')
  } finally { await browser.close() }
}
run().catch(e=>{console.error(e);process.exitCode=1})
