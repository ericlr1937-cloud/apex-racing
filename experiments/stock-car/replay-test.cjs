// Run against the local garage, or pass --offline for the embedded release.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const reference = process.env.APEX_COMPARE
const out = process.env.APEX_SHOTS || '/tmp/apex-grid'
if (reference) assert.notEqual(path.resolve(reference), path.resolve(out))
const offline = process.argv.includes('--offline')
const full = process.argv.includes('--shots')
const render = process.argv.includes('--export')
const base = offline
  ? pathToFileURL(path.resolve(__dirname, '../../output/stock-car/APEX-Garage.html')).href
  : 'http://127.0.0.1:18727/APEX.html'
const url =
  base +
  '?car=930&track=shanghai&site=court&livery=plain&quality=' +
  (process.env.QUALITY || 'high') +
  '&adaptive=off&lang=zh&weather=' +
  (process.env.WEATHER || 'overcast') +
  '&paint=%230B291C'
// Downsample unmasked, HUD-free frames. This catches blank renders and
// unintended lens, stage or camera drift between the two delivery formats.
function framePixels(file) {
  const rgb = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    file,
    '-vf',
    'scale=160:90',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    '-',
  ])
  assert.equal(rgb.length, 160 * 90 * 3)
  const mean = rgb.reduce((s, v) => s + v, 0) / rgb.length
  const variance = rgb.reduce((s, v) => s + (v - mean) ** 2, 0) / rgb.length
  assert.ok(variance > 100, file + ' is nearly blank')
  return rgb
}
function meter() {
  const api = WebGL2RenderingContext.prototype
  window.gpSamples = { calls: 0, triangles: 0, music: false }
  for (const k of ['drawElements', 'drawElementsInstanced', 'drawArrays', 'drawArraysInstanced']) {
    const fn = api[k]
    api[k] = function (...args) {
      window.gpSamples.calls++
      if (args[0] === this.TRIANGLES)
        window.gpSamples.triangles +=
          ((k.includes('Elements') ? args[1] : args[2]) / 3) * (k.endsWith('Instanced') ? args.at(-1) : 1)
      return fn.apply(this, args)
    }
  }
  const play = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer?.duration >= 47.9) window.gpSamples.music = true
    return play.apply(this, args)
  }
}
async function check() {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline })
    const errors = []
    await page.addInitScript(meter)
    page.on('response', (response) => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
    })
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.message)
    })
    page.on('console', (e) => {
      if (e.type() === 'error') {
        console.log(e.text().slice(0, 1300))
        errors.push(e.text())
      }
    })
    const ready = async () => {
      await page.locator('#loader').waitFor({ state: 'hidden', timeout: 45000 })
    }
    const shot = async (name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 91 })
    const seek = async (ms) => {
      await page.locator('#gpSeek').evaluate((input, n) => {
        window.gpSamples.calls = window.gpSamples.triangles = 0
        input.value = String(n)
        input.dispatchEvent(new Event('input'))
      }, ms)
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      )
    }
    if (!process.argv.includes('--film')) {
      await page.goto(url)
      await ready()
      await page.waitForTimeout(580)
      await shot('court')
      const language = page.locator('[data-language]:visible').first()
      await language.click()
      assert.match(await page.locator('#gpLink').innerText(), /RACE FILM/)
      await language.click()
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForTimeout(230)
      await shot('phone')
      await page.setViewportSize({ width: 1280, height: 720 })
      await page.locator('#gpLink').click()
      await page.waitForURL(/replay=film25/)
    } else await page.goto(url + '&replay=film25')
    await ready()
    await page.keyboard.press('Space')
    console.log('opened film', await page.title())
    await seek(1100)
    await shot('film')
    await page.keyboard.press('m')
    assert(!(await page.locator('body').evaluate((el) => el.classList.contains('quiet'))))
    await page.keyboard.press('Space')
    await page.waitForFunction(() => window.gpSamples.music)
    await page.keyboard.press('Space')
    await page.keyboard.press('h')
    if (render) {
      const saved = page.waitForEvent('download', { timeout: 600000 })
      await page.keyboard.press('Shift+j')
      const movie = path.join(out, 'shanghai.mp4')
      await (await saved).saveAs(movie)
      const streams = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', movie])).streams
      const video = streams.find((s) => s.codec_type === 'video')
      const audio = streams.find((s) => s.codec_type === 'audio')
      assert.deepEqual([video.width, video.height, video.nb_frames, video.avg_frame_rate], [1920, 1080, '1152', '24/1'])
      assert.deepEqual([audio.sample_rate, audio.channels], ['48000', 2])
      assert.ok([video, audio].every((s) => Math.abs(Number(s.duration) - 48) < 0.02))
      const credit = fs.readFileSync(movie).subarray(-1024).toString()
      for (const key of ['shunqi', 'MCL39', 'rfhache', '/60051/', '/44289/', 'CC BY 4.0']) assert(credit.includes(key))
      execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', movie, '-f', 'null', '-'])
      console.log('Verified 48 s export', movie)
    }
    if (full) {
      const times = [
        0, 2, 3.95, 4, 5.6, 6.96, 7.5, 9, 10.7, 13.1, 15.35, 16.5, 17.6, 17.96, 18.1, 19.4, 21.3, 24.2,
        26, 27, 28.45, 28.55, 29.7, 30.7, 33.6, 36.9, 39, 42,
        44.56, 47.6, 43.55, 7.08, 8.39, 11.85, 36.12, 15.95, 16.06, 16.91, 24.95, 34.42,
        34.53, 37.48, 37.54, 38.28, 39.27, 39.94, 40.55, 40.91, 41.32, 45.2,
        20.2, 22.1, 40.43, 41.92, 42.15, 45.9, 46.4, 46.98, 27.72,
      ]
      let maxDraws = 0,
        maxTriangles = 0,
        maxDelta = 0
      for (let i = 0; i < times.length; i++) {
        const name = 'shot-' + String(i).padStart(2, '0')
        await seek(times[i] * 1000)
        await shot(name)
        const { calls, triangles } = await page.evaluate(() => window.gpSamples)
        assert(calls > 0 && triangles > 0, name)
        maxDraws = Math.max(maxDraws, calls)
        maxTriangles = Math.max(maxTriangles, triangles)
        const frame = framePixels(path.join(out, name + '.jpg'))
        if (reference) {
          const ref = framePixels(path.join(reference, name + '.jpg'))
          const delta = frame.reduce((s, v, j) => s + Math.abs(v - ref[j]), 0) / frame.length
          assert(delta < 4, name + ' mean RGB difference ' + delta)
          maxDelta = Math.max(maxDelta, delta)
        }
      }
      console.log({ maxDraws, maxTriangles, maxDelta: reference ? maxDelta : null })
    }
    await page.keyboard.press('h')
    await page.locator('#gpRace').click()
    await page.locator('#gpPlay').click()
    if (full) {
      await page.keyboard.press('h')
      for (const ms of [-10000, -6001, -3100, -750, -50, 1850, 3200, 4950, 6400, 8050, 10500, 12100, 14000, 15490, 15510]) {
        await seek(ms)
        await shot('director-' + ms)
      }
      await page.keyboard.press('h')
      await seek(-7500)
      assert(!(await page.locator('#gpLights').isVisible()))
      await seek(-5000)
      assert(await page.locator('#gpLights').isVisible())
      assert.equal(await page.locator('#gpLights .lit').count(), 1)
      await seek(-2500)
      assert(!(await page.locator('#gpLights').isVisible()))
      await seek(-100)
      // Director shows the physical signal through launch, no duplicate HUD.
      assert(!(await page.locator('#gpLights').isVisible()))
      await page.locator('[data-car="44"]').click()
      await seek(-100)
      assert(await page.locator('#gpLights').isVisible())
      assert.equal(await page.locator('#gpLights .lit').count(), 5)
      await seek(0)
      assert.equal(await page.locator('#gpLights .lit').count(), 0)
      await page.locator('[data-car="81"]').click()
    }
    await seek(-1500)
    await shot('race')
    assert.equal(await page.locator('#gpRows button').count(), 20)
    await page.locator('[data-car="44"]').click()
    await page.keyboard.press('c')
    await seek(8000)
    assert((await page.locator('#gpTelemetry').innerText()).includes('#44'))
    await page.locator('#gpRate').click()
    assert.equal(await page.locator('#gpRate').innerText(), '4×')
    await page.locator('#gpLap').selectOption('13')
    await page.locator('#gpPlay').click()
    assert.equal(await page.locator('#gpLap').inputValue(), '13')
    await seek(5455028)
    assert.equal(await page.locator('[data-car="81"] small').innerText(), 'FIN')
    await seek(5536173)
    await shot('finish')
    assert.equal(await page.locator('#gpRows [aria-pressed=true]').getAttribute('data-car'), '81')
    assert.equal(
      await page
        .locator('#gpRows button small')
        .allTextContents()
        .then((labels) => labels.filter((l) => l === 'DSQ').length),
      3,
    )
    await page.setViewportSize({ width: 390, height: 844 })
    await seek(11200)
    await shot('race-phone')
    await page.locator('#gpFilm').click()
    await page.waitForTimeout(320)
    await shot('film-phone')
    await page.locator('#gpBack').click()
    await page.waitForURL((u) => !u.searchParams.has('replay'))
    await ready()
    assert.equal(new URL(page.url()).searchParams.get('car'), '930')
    assert.deepEqual(errors, [])
    console.log('OK', out, offline ? 'offline' : 'served')
  } finally {
    await browser.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
