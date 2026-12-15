// Exercise the complete offline cockpit and track switch using actual controls.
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
      // Read the actual forward camera submitted to GL, excluding the cabin,
      // shadows and the backwards-facing mirror. This avoids a test-only API.
      const api = WebGL2RenderingContext.prototype,
        names = new WeakMap()
      const location = api.getUniformLocation,
        send = api.uniformMatrix4fv
      api.getUniformLocation = function (...args) {
        const uniform = location.apply(this, args)
        if (uniform) names.set(uniform, args[1])
        return uniform
      }
      api.uniformMatrix4fv = function (u, flip, m, ...rest) {
        if (names.get(u) === 'viewMatrix' && m[10] > 0.9 && Math.abs(m[14]) > 2)
          window.roadView = Array.from(m)
        return send.call(this, u, flip, m, ...rest)
      }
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
    const page = pathToFileURL(path.join(out, 'APEX-27.html')).href
    const ready = async () => {
      await tab.waitForFunction(() => document.querySelector('#loader').hidden, null, {
        polling: 100,
        timeout: 12000,
      })
      assert.deepEqual(errors, [])
    }
    const tick = (ms) => tab.evaluate((ms) => window.tick(ms), ms)
    const snap = (name) => tab.screenshot({ path: path.join(qa, name + '.jpg'), type: 'jpeg', quality: 96 })
    await tab.goto(page + '?track=shanghai&cockpit=1&adaptive=off')
    await ready()
    let state = await tick(0)
    console.log('Offline Shanghai ready in', Date.now() - start, 'ms')
    assert.equal(state.name, '车手')
    assert.equal(state.speed, 0)
    await snap('车手视角')
    const read = (selector) => tab.locator(selector).textContent()
    const tap = (selector) => tab.evaluate((selector) => document.querySelector(selector).click(), selector)
    assert.equal(await read('#rank'), '2')
    await tab.keyboard.press('F1')
    assert.equal(await read('#boxTitle'), 'Lap Timing')
    await tab.keyboard.press('F1')
    assert(await tab.locator('#blackbox').isHidden())
    await tab.keyboard.press('F3')
    assert.equal(await read('#boxTitle'), 'Relative')
    assert(await tab.locator('#blackbox').isVisible())
    if (process.argv[3] === 'still') return
    const grid = await tab.evaluate(() => window.roadView)
    const lower = () => tab.screenshot({ clip: { x: 440, y: 683, width: 550, height: 215 } })
    const before = await lower()
    await tab.keyboard.down('a')
    for (let i = 0; i < 4; i++) state = await tick(50)
    assert.equal(state.speed, 0)
    assert.deepEqual(await tab.evaluate(() => window.roadView), grid)
    assert(!before.equals(await lower()))
    await snap('原地转向')
    await tab.keyboard.up('a')
    await tab.keyboard.press('r')
    await tick(0)
    const views = []
    for (const key of ['a', 'd']) {
      await tab.keyboard.down('w')
      for (let i = 0; i < 18; i++) await tick(100)
      await tab.keyboard.down(key)
      for (let i = 0; i < 5; i++) await tick(100)
      views.push(await tab.evaluate(() => window.roadView))
      await snap('转向' + key)
      await tab.keyboard.up(key)
      await tab.keyboard.up('w')
      await tab.keyboard.press('r')
      await tick(0)
    }
    const separation = Math.abs(views[0][12] - views[1][12])
    const delta = Math.max(...views[0].slice(0, 12).map((x, i) => Math.abs(x - views[1][i])))
    console.log('A/D camera separation in metres', separation, 'rotation matrix difference', delta)
    assert(separation > 1 && delta < 1e-5)
    // Simulate browser-initiated GPU eviction while the car is stopped.
    const restored = await tab.evaluate(async () => {
      const canvas = document.querySelector('#screen')
      const ext = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
      if (!ext) return false
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('WebGL restore timeout')), 8000)
        canvas.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 80), {
          once: true,
        })
        canvas.addEventListener(
          'webglcontextrestored',
          () => {
            clearTimeout(timeout)
            resolve(true)
          },
          { once: true },
        )
        ext.loseContext()
      })
    })
    if (restored) {
      await ready()
      await tick(0)
      assert(await tab.locator('#pit').isVisible())
      await tap('#resume')
      await tick(0)
      await snap('恢复座舱')
      console.log('Restored WebGL context, paused safely and resumed.')
    }
    await tab.keyboard.press('h')
    await snap('上海发车')
    await tab.keyboard.down('w')
    for (let i = 1; i <= 220; i++) {
      state = await tick(100)
      if ([16, 52, 81, 119, 141, 166, 193, 217].includes(i)) {
        console.log(i / 10, state.speed, state.gear)
        await snap('驾驶' + i)
      }
      if (i === 52 || i === 65 || i === 81) {
        await tab.keyboard.press('h')
        await snap('赛中' + i)
        if (i === 81) {
          assert.equal(await read('#rank'), '1')
          assert.match(await read('#gap91'), /−/)
        }
        await tab.keyboard.press('h')
      }
      assert.equal(state.hits, '')
    }
    assert.equal(state.lap, 1)
    assert(state.speed > 35)
    await tab.keyboard.up('w')
    await tab.keyboard.press('h')
    await tab.keyboard.press('Escape')
    assert(await tab.locator('#pit').isVisible())
    const paused = await tick(100)
    assert.deepEqual(await tick(100), paused)
    await snap('上海暂停')
    await tap('#resume')
    await tab.keyboard.press('PageUp')
    await tab.keyboard.press('[')
    await tick(16)
    assert.match(await tab.locator('#hint').textContent(), /63°/)
    await tab.keyboard.press('r')
    state = await tick(16)
    assert.equal(state.name, '车手')
    assert.equal(state.speed, 0)
    await tab.keyboard.press('c')
    assert.equal((await tick(16)).name, '保险杠')
    await snap('上海保险杠')
    await tab.keyboard.press('c')
    await tick(16)
    await snap('上海跟车')
    await tab.keyboard.press('Escape')
    await tap('#back')
    await tick(16)
    await snap('上海展车')
    await tab.setViewportSize({ width: 844, height: 390 })
    await tab.waitForTimeout(150)
    await tab.evaluate(() => document.querySelector('#drive').click())
    await tick(16)
    await snap('横屏车手')
    await tab.setViewportSize({ width: 390, height: 844 })
    await tab.waitForTimeout(150)
    await tick(16)
    await snap('竖屏车手')
    await tab.keyboard.press('Escape')
    await tap('#back')
    await tick(16)
    await Promise.all([tab.waitForURL(page), tab.evaluate(() => document.querySelector('#tour').click())])
    await ready()
    await snap('入口')
    await Promise.all([
      tab.waitForURL('**/*?track=shanghai**'),
      tab.evaluate(() => document.querySelector('#tour').click()),
    ])
    await ready()
    assert.equal((await tick(16)).name, '车手')
    assert.deepEqual(errors, [])
    console.log('Passed Shanghai drive, reset, cockpit calibration, mobile sizes & offline round trip.')
  } finally {
    await browser.close()
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
