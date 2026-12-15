// Same camera, paint and route for all four skies. No external network requests.
const { chromium } = require('playwright')
const { instrument } = require('./performance-test.cjs')
const { mkdirSync } = require('node:fs')
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const output = process.env.APEX_SHOTS || '/tmp/apex-weather'
mkdirSync(output, { recursive: true })
async function run() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const p = await browser.newPage({ offline: true, viewport: { width: 1680, height: 1050 } })
    await p.addInitScript(instrument, true)
    p.setDefaultTimeout(40000)
    const problems = []
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) problems.push(r.url())
    })
    p.on('console', (m) => {
      if (m.type() === 'error' || /feedback loop|GL_INVALID/.test(m.text()))
        problems.push(m.text().slice(0, 300))
    })
    p.on('pageerror', (error) => problems.push(error.message))
    const base = pathToFileURL(path.resolve(__dirname, '../../output/stock-car/APEX-Garage.html')).href
    await p.goto(base + '?car=930&track=monza&cockpit=1&lang=zh&quality=cinema&adaptive=off&paint=%230B291C')
    await p.locator('#loader').waitFor({ state: 'hidden' })
    const settle = () =>
      p.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
      )
    const key = (k) => p.keyboard.press(k)
    const name = () => p.textContent('#skyName')
    const snap = async (n) => {
      await settle()
      return p.screenshot({ path: path.join(output, n + '.jpg'), quality: 96 })
    }
    await key('h')
    const samples = []
    const frames = []
    for (let round = 0; round < 3; round++) {
      for (const [id, zh] of [
        ['sunset', '黄昏'],
        ['clear', '晴天'],
        ['overcast', '阴天'],
        ['rain', '阵雨'],
      ]) {
        assert.equal(await name(), zh)
        await settle()
        if (!round) {
          await p.locator('#hint').waitFor({ state: 'hidden' })
          const frame = await snap(id)
          assert(!frames.some((f) => frame.equals(f)))
          frames.push(frame)
          if (id === 'rain') {
            await p.waitForTimeout(385)
            assert(!frame.equals(await snap('wipers')))
          }
        }
        if (id === 'rain') {
          const { error, texStorageMiB, buffersMiB, textures } = await p.evaluate(() => window.resources())
          assert.equal(error, 0)
          samples.push({ textures, texStorageMiB, buffersMiB })
        }
        await key('b')
      }
    }
    console.log('Monza weather cycles, rain after every round', samples)
    assert.deepEqual(samples[1], samples[2])
    assert.deepEqual(samples[0], samples[1])
    await key('h')
    await key('Escape')
    await p.click('#pit [data-language]')
    assert.equal(await name(), 'Sunset')
    await p.setViewportSize({ width: 390, height: 844 })
    await p.click('#pitWeather')
    assert.equal(await name(), 'Clear')
    await snap('pause-mobile')
    await p.click('#pitWeather')
    await p.click('#pitWeather')
    assert.equal(await name(), 'Rain')
    await p.click('#pitQuality')
    await settle()
    assert.equal(await p.textContent('#graphicLevel'), 'Standard')
    await p.click('#resume')
    await snap('rain-mobile')
    assert(await p.isHidden('#hint'))
    await p.keyboard.down('w')
    await p.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 35)
    await p.keyboard.up('w')
    await key('Escape')
    const speed = await p.textContent('#speed')
    await p.click('#pitWeather')
    await settle()
    assert.equal(await p.textContent('#speed'), speed)
    assert.equal(await name(), 'Sunset')
    assert.equal(await p.evaluate(() => window.resources().error), 0)
    await p.click('#pitInfo')
    await p.locator('details:has(#candidateCredits) summary').click()
    assert.match(await p.textContent('#candidateCredits'), /Detailed interior/)
    assert.deepEqual(problems, [])
    console.log(
      'Passed four presets, moving wipers, pause, driving, English and mobile controls, no network.'
    )
  } finally {
    await browser.close()
  }
}
run().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
