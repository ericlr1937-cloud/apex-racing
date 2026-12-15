// Play the real launch, record through K and check the decoded stereo signal.
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const dir = process.env.APEX_SHOTS || '/tmp/apex-grid-audio'
fs.mkdirSync(dir, { recursive: true })
const url = 'http://127.0.0.1:18727/APEX.html?replay=shanghai25&quality=high&lang=zh&weather=sunset&launch=1'
function signal(file) {
  const bytes = execFileSync(
    'ffmpeg',
    ['-nostdin', '-v', 'error', '-i', file, '-vn', '-ar', '48000', '-f', 'f32le', '-'],
    { maxBuffer: 16000000 },
  )
  const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
  let peak = 0
  const db = (n) => Math.round(10 * Math.log10(Math.max(n, 1e-12)) * 10) / 10
  const rms = []
  for (let start = 0; start + 48000 <= samples.length; start += 48000) {
    let sum = 0,
      side = 0
    for (let i = start; i < start + 48000; i += 2) {
      const l = samples[i],
        r = samples[i + 1]
      sum += l * l + r * r
      side += (l - r) ** 2
      peak = Math.max(peak, Math.abs(l), Math.abs(r))
    }
    rms.push([db(sum / 48000), db(side / 24000)])
  }
  console.log('Peak, 0.5 s RMS dBFS [stereo, difference]', peak, rms)
  assert(peak > 0.07 && peak < 0.99)
  assert(rms.length >= 23)
  assert(rms.slice(18, 23).every(([level, side]) => level > -40 && side > -60))
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 500))
    })
    await page.addInitScript(() => {
      const create = AudioContext.prototype.createGain
      const start = AudioBufferSourceNode.prototype.start
      const stop = AudioBufferSourceNode.prototype.stop
      window.engines = 0
      window.recordings = new Set()
      window.cues = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration === 0.6) window.engines++
        if (Math.abs(this.buffer?.duration - 24) < 0.1) {
          window.recordings.add(this)
          window.cues.push([args[1], window.recordings.size])
        }
        return start.apply(this, args)
      }
      AudioBufferSourceNode.prototype.stop = function (...args) {
        window.recordings.delete(this)
        return stop.apply(this, args)
      }
      AudioContext.prototype.createGain = function (...args) {
        const bus = create.apply(this, args)
        if (!window.monitor) {
          window.monitor = this.createAnalyser()
          bus.connect(window.monitor)
        }
        return bus
      }
    })
    const shot = (name) => page.screenshot({ path: path.join(dir, name + '.jpg'), quality: 93 })
    await page.goto(url)
    await page.locator('#gpLaunch').waitFor({ timeout: 45000 })
    await page.locator('#loader').waitFor({ state: 'hidden' })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(200)
    await shot('launch-phone')
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.waitForTimeout(200)
    await shot('launch')
    assert.equal(await page.locator('#gpSeek').inputValue(), '-10000')
    assert(!(await page.locator('#gpLights').isVisible()))
    await page.locator('#gpLaunch').click()
    await page.keyboard.press('k')
    await page.waitForSelector('body.capturing', { state: 'attached' })
    // The gantry itself is in frame now. Check all five physical lamp columns,
    // not the duplicate HUD (which stays hidden in this view).
    await page.waitForFunction(() => Number(document.getElementById('gpSeek').value) > -720)
    await shot('five')
    await page.waitForFunction(() => Number(document.getElementById('gpSeek').value) > 50)
    await shot('out')
    const until = process.argv.includes('--corners') ? 16800 : 7300
    await page.waitForFunction((t) => Number(document.getElementById('gpSeek').value) > t, until)
    assert(!(await page.locator('#gpLights').isVisible()))
    const saved = page.waitForEvent('download')
    await page.keyboard.press('k')
    const file = await saved
    const dest = path.join(dir, 'race' + path.extname(file.suggestedFilename()))
    await file.saveAs(dest)
    if (dest.endsWith('.mp4')) {
      const credit = fs.readFileSync(dest).subarray(-1024).toString()
      for (const key of ['rfhache', '/60051/', '/44289/', 'CC BY 4.0']) assert(credit.includes(key))
    }
    const meter = async () =>
      page.evaluate(() => {
        const data = new Float32Array(window.monitor.fftSize)
        window.monitor.getFloatTimeDomainData(data)
        return data.reduce((p, v) => Math.max(p, Math.abs(v)), 0)
      })
    assert((await meter()) > 0.01)
    await page.keyboard.press('Space')
    await page.waitForTimeout(350)
    assert((await meter()) < 0.0001)
    assert.equal(await page.evaluate(() => window.recordings.size), 0)
    await page.keyboard.press('Space')
    await page.waitForTimeout(300)
    assert((await meter()) > 0.01)
    await page.keyboard.press('m')
    await page.waitForTimeout(150)
    assert.equal(await page.evaluate(() => window.monitor.context.state), 'suspended')
    await page.keyboard.press('m')
    await page.waitForTimeout(160)
    assert.equal(await page.evaluate(() => window.engines), 20)
    const cues = await page.evaluate(() => window.cues)
    console.log('Field recording offsets and concurrent voices', cues)
    assert(cues.length >= 3 && cues[0][0] < 3 && cues.at(-1)[0] > 12)
    assert(cues.every(([, count]) => count === 1))
    await page.locator('#gpRate').click()
    await page.waitForFunction(() => window.recordings.size === 0)
    assert.deepEqual(errors, [])
    function lamps(name) {
      const crop = execFileSync('ffmpeg', ['-v','error','-i',path.join(dir,name+'.jpg'),
        '-vf','scale=1280:720,crop=200:40:540:148','-pix_fmt','rgb24','-f','rawvideo','-'])
      const counts = [0,0,0,0,0]
      for (let i = 0; i < crop.length; i+=3) {
        if (crop[i] > 145 && crop[i] - crop[i+2] > 85) counts[Math.floor((i/3 % 200)/40)]++
      }
      return counts
    }
    const on = lamps('five'), off = lamps('out')
    console.log('Red light pixels in gantry columns', on, off)
    assert(on.every((n,i) => n > off[i] + 35))
    signal(dest)
    console.log('OK', dest)
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
