// Offline driving test with a fixed browser clock. Emulates throttle lifts at
// 155 km/h, using the real key events, HUD and browser render loop.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const out = path.resolve(__dirname, '../../output/stock-car')
const qa = path.resolve(process.argv[2] || path.join(out, 'checks'))
fs.mkdirSync(qa, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const tab = await browser.newPage({ viewport: { width: 1440, height: 900 }, offline: true })
    const errors = []
    tab.on('pageerror', (e) => errors.push(e.message))
    tab.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 180))
    })
    await tab.addInitScript(() => {
      let clock,
        id = 0
      const queue = []
      window.requestAnimationFrame = (fn) => {
        queue.push(fn)
        return ++id
      }
      window.tick = (ms) => {
        clock = (clock ?? performance.now()) + ms
        for (const fn of queue.splice(0)) fn(clock)
        const text = (id) => document.getElementById(id).textContent
        return {
          speed: +text('speed'),
          gear: +text('gear'),
          rpm: +text('rpm'),
          lap: +text('lapNumber'),
          best: text('bestLap'),
          name: text('cameraName'),
          lights: document.querySelectorAll('#shift .lit').length,
          hits: text('hits'),
        }
      }
    })
    const start = Date.now()
    await tab.goto(pathToFileURL(path.join(out, 'APEX-27.html')).href + '?drive&adaptive=off')
    await tab.waitForFunction(() => document.querySelector('#loader').hidden, null, { polling: 100 })
    const tick = (ms) => tab.evaluate((ms) => window.tick(ms), ms)
    const snap = (name) => tab.screenshot({ path: path.join(qa, name + '.jpg'), type: 'jpeg', quality: 95 })
    let state = await tick(0)
    console.log('Offline Chrome ready in', Date.now() - start, 'ms')
    assert.equal(state.speed, 0)
    assert.equal(state.name, '保险杠')
    await snap('保险杠')
    let gas = false,
      lights = 0
    for (let i = 1; i <= 350 && state.lap < 2; ++i) {
      if (state.speed < 155 !== gas) {
        gas = !gas
        if (gas) await tab.keyboard.down('w')
        else await tab.keyboard.up('w')
      }
      state = await tick(100)
      assert.equal(state.name, '保险杠')
      assert.equal(state.hits, '')
      lights = Math.max(lights, state.lights)
      if (i === 24) await snap('起跑')
      if (i === 62) await snap('入弯')
      if (i === 95) await snap('倾斜弯道')
      if (i === 112) await snap('弯心')
      if (i === 169) await snap('后直道')
      if (i === 285) await snap('冲线')
    }
    assert.equal(state.lap, 2)
    assert.match(state.best, /^00:2[789]\.\d{3}$/)
    assert.equal(state.gear, 4)
    assert(lights >= 7)
    assert(await tab.locator('#delta').isVisible())
    await tab.keyboard.press('F1')
    assert.equal(await tab.locator('#lastLap').textContent(), state.best)
    assert.equal(await tab.locator('#personalBest').textContent(), state.best)
    await snap('计时')
    assert.deepEqual(errors, [])
    console.log('Passed a full lap in the fixed camera with', lights, 'shift lights.', state)
  } finally {
    await browser.close()
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
