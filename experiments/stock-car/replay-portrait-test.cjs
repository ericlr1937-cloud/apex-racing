// Run against the local APEX server. --record also captures a flying lap with
// the in-app K recorder, including live audio and in-file attribution.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const dir = process.env.APEX_SHOTS || '/tmp/apex-portrait'
const record = process.argv.includes('--record')
const base = 'http://127.0.0.1:18727/APEX.html?weather=sunset&lang=zh&'
const url = base + 'replay=shanghai25&camera=onboard&lap=28&quality=high&adaptive=on'
const model = 'MCL39-close.glb'
fs.mkdirSync(dir, { recursive: true })
async function main() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const errors = []
    let requests = 0, fallback = false
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: record ? 1.5 : 1 })
    page.on('request', req => { if (req.url().includes(model)) requests++ })
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', e => {
      if (e.text().includes('Using field car for close-ups')) fallback = true
      if (e.type() === 'error' && !e.text().includes('404')) errors.push(e.text().slice(0,500))
    })
    async function open(link) {
      requests = 0
      await page.goto(link)
      await page.waitForFunction(() => document.getElementById('loader').hidden)
    }
    const key = k => page.keyboard.press(k)
    const seek = ms => page.locator('#gpSeek').evaluate((slider, time) => {
      slider.value = time
      slider.dispatchEvent(new Event('input'))
      return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    }, ms)
    const snap = name => page.screenshot({ path: path.join(dir,name+'.jpg'), quality: 94 })
    await open(url)
    assert.equal(requests, 1)
    assert.equal(fallback, false)
    assert.equal(await page.locator('#gpLap').inputValue(), '27')
    assert.match(await page.locator('#gpCam').innerText(), /车载/)
    const start = Number(await page.locator('#gpSeek').inputValue())
    if (record) {
      await key('m')
      await key('h')
      await seek(start - 2400)
      await page.waitForTimeout(900)
      await key('k')
      await page.waitForSelector('body.capturing', { state: 'attached' })
      await page.waitForFunction(() => document.getElementById('gpLap').value === '28', null, { timeout: 143000 })
      await page.waitForTimeout(1000)
      const saved = page.waitForEvent('download')
      await key('k')
      const video = await saved
      const file = path.join(dir, 'lap' + path.extname(video.suggestedFilename()))
      await video.saveAs(file)
      const streams = JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file])).streams
      const v = streams.find(s => s.codec_type === 'video'), a = streams.find(s => s.codec_type === 'audio')
      assert.equal(v.width,1920)
      assert.equal(v.height,1080)
      assert.equal(a.channels,2)
      assert(Number(v.duration) > 94)
      assert(fs.readFileSync(file).subarray(-1200).includes('shunqi'))
      execFileSync('ffmpeg',['-v','error','-xerror','-i',file,'-f','null','-'])
      console.log('Recorded',file,v.duration,v.nb_frames,a.sample_rate)
    } else {
      await key('Space')
      await key('h')
      for (const t of [0,6,11,14,18,23,28,32,38,44,49,54,58,64,70,77,80,83,88,92]) {
        await seek(start + 1000*t)
        await snap('lap-'+t)
      }
      const film = base + 'replay=film25&adaptive=off&quality='
      for (const variant of ['high','high&portrait=off','standard','missing']) {
        if (variant === 'missing') await page.route('**/'+model, route => route.fulfill({status:404,body:''}))
        await open(film + (variant === 'missing' ? 'high' : variant))
        assert.equal(requests, Number(variant === 'high' || variant === 'missing'))
        assert.equal(fallback,variant === 'missing')
        await key('Space')
        await key('h')
        for (const [name,time] of [['aerial',2000],['nose',10600],['wheel',7530],['hard',40830],['finish',45200]]) {
          await seek(time)
          await snap(variant + '-' + name)
        }
      }
      const pixels = (variant,name) => execFileSync('ffmpeg',['-v','error','-i',path.join(dir,variant+'-'+name+'.jpg'),
        '-vf','scale=192:108','-pix_fmt','rgb24','-f','rawvideo','-'])
      for (const name of ['aerial','wheel','nose','hard','finish']) {
        const ref = pixels('high&portrait=off',name)
        const delta = actual => actual.reduce((n,c,i) => n + Math.abs(c-ref[i]),0) / ref.length
        const mean = delta(pixels('high',name))
        console.log(name,'mean pixel change',mean.toFixed(2))
        assert(name === 'aerial' ? mean < 1 : mean > 1)
        assert(delta(pixels('missing',name)) < 1)
      }
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
main().catch(e => { console.error(e); process.exitCode=1 })
