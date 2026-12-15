// Chrome on the Shanghai start, fixed backbuffer. A synchronous pixel read
// accounts for GPU work. --live instead samples browser animation timestamps.
const { chromium } = require('playwright')
const { instrument } = require('./performance-test.cjs')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const live = process.argv.includes('--live')
const film = process.argv.includes('--film')
const dir = process.env.APEX_SHOTS
const quality = process.env.QUALITY || 'high'
const url =
  'http://127.0.0.1:18727/APEX.html?replay=' + (film ? 'film25' : 'shanghai25') +
  (process.argv.includes('--base') ? '&portrait=off' : '') + '&weather=sunset&lang=zh&quality=' +
  quality +
  '&adaptive=' +
  (process.argv.includes('--adaptive') ? 'on' : 'off')
function summary(values) {
  const ordered = [...values].sort((a, b) => a - b)
  const q = (u) => Number(ordered[Math.floor(u * (ordered.length - 1))].toFixed(2))
  const mean = values.reduce((x, y) => x + y, 0) / values.length
  return { mean: +mean.toFixed(2), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) }
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: Number(process.env.DPR || 1),
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 1000))
    })
    if (process.env.APEX_HTML)
      await page.route('**/APEX.html?*', (r) =>
        r.fulfill({ path: path.resolve(process.env.APEX_HTML), contentType: 'text/html' }),
      )
    // An older HTML build needs its matching UV layout and distance meshes.
    if (process.env.APEX_GRID_DIR) {
      for (const file of ['F26-field.glb', 'F26-distance.bin'])
        await page.route('**/formula/' + file, (r) =>
          r.fulfill({ path: path.resolve(process.env.APEX_GRID_DIR, file) }),
        )
    }
    if (dir) fs.mkdirSync(dir, { recursive: true })
    if (!live) await page.addInitScript(instrument, false)
    const start = Date.now()
    await page.goto(url)
    await page.waitForFunction(() => document.querySelector('#loader').hidden, null, {
      polling: 50,
      timeout: 45000,
    })
    const info = await page.evaluate(() => {
      if (window.resources) return window.resources()
      const gl = document.querySelector('#screen').getContext('webgl2')
      const names = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        renderer: names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : 'unknown',
        size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      }
    })
    console.log({ readyMs: Date.now() - start, gpu: info.renderer, size: info.size })
    if (live) {
      await page.keyboard.press('m')
      const { frames, stalls } = await page.evaluate(
        (until) =>
          new Promise((resolve) => {
            const frames = []
            const stalls = []
            let previous
            const run = (now) => {
              const at = Number(document.querySelector('#gpSeek').value)
              if (previous) {
                frames.push(now - previous)
                if (now - previous > 40) stalls.push({ at, ms: +(now - previous).toFixed(1) })
              }
              previous = now
              if (at > until || frames.length > 7600)
                resolve({ frames, stalls })
              else requestAnimationFrame(run)
            }
            requestAnimationFrame(run)
          }),
        Number(process.env.LIVE_UNTIL || 16600),
      )
      console.log(
        'rAF',
        summary(frames),
        'stalls > 40ms',
        stalls.length,
        '/',
        frames.length,
        stalls.slice(0, 10),
      )
    } else {
      const stages = film ? [
        ['overhead', 1600], ['wheel', 7300], ['helmet', 8620], ['nose', 10200],
        ['signal', 13200], ['grid', 15700], ['turn', 26500], ['duel', 36100],
        ['moving', 40830], ['rear', 43300], ['finish', 45300],
      ] : [
        ['approach', -9800],
        ['overhead', -4600],
        ['lights', -1800],
        ['grid', -450],
        ['pack', 260],
        ['chase', 4450],
        ['trackside', 7980],
        ['bend', 10600],
        ['apex', 13300],
        ['onboard', 15900],
        ['midlap', 50300],
      ]
      for (const [stage, at] of stages) {
        const rows = await page.evaluate((t) => {
          const s = document.getElementById('gpSeek')
          s.value = String(t)
          s.dispatchEvent(new Event('input'))
          return Array.from({ length: 49 }, () => window.measure(1000 / 60))
        }, at)
        const warm = rows.slice(4)
        console.log(stage, {
          ms: summary(warm.map((x) => x[0])),
          draws: summary(warm.map((x) => x[1])).mean,
          tris: Math.round(summary(warm.map((x) => x[2])).mean),
          uploads: warm.reduce((a, x) => a + x[3], 0),
        })
        assert(warm.every((x) => x[1] > 0 && x[2] > 0))
        if (dir) await page.screenshot({ path: path.join(dir, stage + '.jpg'), quality: 92 })
      }
    }
    if (!live) {
      const done = await page.evaluate(() => window.resources())
      console.log('texture & buffer MiB', done.texStorageMiB, done.buffersMiB)
      assert.equal(done.error, 0)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
