// Run against the served paddock or its self-contained file with --offline.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const offline = process.argv.includes('--offline')
const base = offline
  ? pathToFileURL(path.resolve(__dirname, '../../output/stock-car/APEX-Garage.html')).href
  : process.env.APEX_URL || 'http://127.0.0.1:18727/APEX.html'
const dir = process.env.APEX_SHOTS || '/tmp/apex-ims'
mkdirSync(dir, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    let p = await browser.newPage({ offline, viewport: { width: 1440, height: 900 } })
    const errors = []
    const observe = () => {
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 750))
      })
      p.setDefaultTimeout(35000)
    }
    observe()
    const settle = () => p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    const snap = async (name) => {
      await settle()
      const jpg = await p.screenshot({ path: path.join(dir, name + '.jpg'), quality: 96 })
      console.log(name)
      assert.deepEqual(errors, [])
      return jpg
    }
    // A DOM-only check cannot tell whether the F26 LCD is behind its housing.
    // Read the illuminated gear cell from the rendered frame in the driver's seat.
    const wheelVisible = async (name) => {
      const jpg = await snap(name)
      const light = await p.evaluate(async (url) => {
        const image = new Image()
        image.src = url
        await image.decode()
        const ctx = document.createElement('canvas').getContext('2d')
        ctx.drawImage(image, image.width / 2 - 30, image.height * .85, 60, 82, 0, 0, 60, 82)
        const data = ctx.getImageData(0, 0, 60, 82).data
        let count = 0
        for (let i = 0; i < data.length; i += 4)
          if (data[i] > 182 && (data[i + 1] > 182 || data[i + 1] < 90)) count++
        return count
      }, 'data:image/jpeg;base64,' + jpg.toString('base64'))
      assert(light > 580, 'F26 gear display obscured in ' + name)
    }
    // At 1440×900 the orange pointer crosses the left of the tach at idle
    // and the right at the limiter. Stay inside the fixed red arc on the face.
    const checkTach = async (name, atLimit) => {
      const jpg = await snap(name)
      const [left, right] = await p.evaluate(async (url) => {
        const image = new Image()
        image.src = url
        await image.decode()
        const ctx = document.createElement('canvas').getContext('2d')
        ctx.drawImage(image, 684, 590, 70, 28, 0, 0, 70, 28)
        return [0, 46].map(x => {
          const pixels = ctx.getImageData(x, 0, 24, 28).data
          let count = 0
          for (let i = 0; i < pixels.length; i += 4) {
            const r = pixels[i]
            if (r >= 140 && r > 1.55 * pixels[i + 1] && r > 1.55 * pixels[i + 2]) count++
          }
          return count
        })
      }, 'data:image/jpeg;base64,' + jpg.toString('base64'))
      assert((atLimit ? right - left : left - right) > 18, '930 tach pointer missing or misplaced in ' + name)
    }
    const read = (sel) => p.textContent(sel)
    const key = (code) => p.keyboard.press(code)
    const size = (width, height) => p.setViewportSize({ width, height })
    const open = async (args) => {
      await p.goto(base + '?quality=cinema&adaptive=off&' + args)
      await p.waitForSelector('#loader', { state: 'hidden' })
      await settle()
    }
    await open('car=930&track=monza&lang=zh&cockpit=1&paint=%230B291C')
    assert(await p.isHidden('.dash'))
    assert.equal(await read('#driver91 span'), '911 Turbo')
    assert.equal(await read('#cameraName'), '车手')
    await checkTach('gt-grid', false)
    await key('F1')
    assert.equal(await read('#boxTitle'), '圈速')
    await key('F1')
    assert(await p.isHidden('#blackbox'))
    await key('F3')
    assert.equal(await read('#boxTitle'), '相对间隔')
    await key('x')
    await p.keyboard.down('w')
    await p.waitForSelector('.gear.upshift', { state: 'attached' })
    assert.equal(await read('#gear'), '1')
    assert(+await read('#rpm') >= 6400 && +await read('#rpm') <= 6750)
    await checkTach('gt-redline', true)
    await key('e')
    await p.waitForSelector('.gear:not(.upshift)', { state: 'attached' })
    await key('x')
    await p.waitForFunction(() => +document.getElementById('speed').textContent >= 125)
    await snap('gt-speed')
    assert(+await read('#lapNumber') >= 1)
    assert(await p.locator('.timing').evaluate((t) => +t.style.getPropertyValue('--progress') > 0))
    await p.keyboard.up('w')
    await key('Escape')
    await p.click('#pit [data-language]')
    assert.equal(await read('#boxTitle'), 'Relative')
    await snap('gt-pause')
    await p.click('#resume')
    await p.click('#blackbox')
    assert.equal(await read('#boxTitle'), 'Lap Timing')
    await snap('gt-laps')
    await key('c')
    await p.waitForSelector('.dash')
    await snap('gt-nose')
    await key('Escape')
    await p.click('#back')
    for (const id of ['xz', '930']) {
      await p.click('#garage')
      await p.click('[data-id="' + id + '"]')
      await p.waitForSelector('#picker', {state: 'hidden'})
      await p.click('#drive')
      await settle()
      if (id === '930') await checkTach('turbo-return', false)
      else await snap('gt-digital')
      await key('Escape')
      await p.click('#back')
    }
    await p.click('#tour')
    await p.waitForSelector('#lengthSort')
    assert.equal(await p.locator('#choices button').count(), 15)
    for (const id of ['oval','spa','shanghai']) {
      await p.click('#lengthSort')
      assert.equal(await p.locator('#choices button').first().getAttribute('data-id'), id)
    }
    await p.fill('#filter', 'indianapolis')
    assert(await p.isDisabled('#nextCircuit'))
    await snap('circuit-en')
    await p.close()
    p = await browser.newPage({ offline, hasTouch: true, viewport: { width: 390, height: 844 } })
    observe()
    await open('car=930&track=monza&menu=tracks&lang=en')
    const original = await read('#vehicleName')
    await p.tap('#nextCircuit')
    assert.notEqual(await read('#vehicleName'), original)
    await snap('circuit-mobile')
    await p.tap('#previousCircuit')
    assert.equal(await read('#vehicleName'), original)
    await p.fill('#filter', 'spa')
    await p.click('[data-id="spa"]')
    await p.waitForSelector('#picker', { state: 'hidden' })
    assert.equal(await read('#venue'), 'Spa-Francorchamps')
    if (!offline) assert.equal(new URL(p.url()).searchParams.get('track'), 'spa')
    await p.click('#aero')
    await p.fill('#windSpeed', '320')
    await p.fill('#windYaw', '20')
    assert.equal(await read('#windCross + output'), '109.4')
    assert.equal(await read('#windPressure + output'), String(Math.round(.5 * 1.225 * (320/3.6)**2)))
    await p.click('.wt-plan')
    await snap('wind-phone')
    assert.equal(await p.getAttribute('.wt-plan', 'aria-pressed'), 'true')
    await size(844,390)
    await snap('wind-wide')
    await p.click('.wt-side')
    await settle()
    assert.equal(await p.getAttribute('.wt-side', 'aria-pressed'), 'true')
    await p.click('.wt-reset')
    assert.equal(await read('#windCross + output'), '0.0')
    await key('Escape')
    await p.waitForSelector('#windTunnel', { state: 'detached' })
    await open('car=930&track=monza&lang=zh&cockpit=1')
    await snap('gt-wide')
    await size(390,844)
    await snap('gt-phone')
    await size(844,390)
    await open('car=formula&track=ims&lang=zh&cockpit=1&paint=0')
    assert(await p.isHidden('.dash'))
    assert(await p.isHidden('#pedals'))
    assert.equal(await read('#driver91 span'), 'F26')
    await snap('f26-wide')
    await size(390,844)
    await snap('f26-phone')
    await p.close()
    p = await browser.newPage({ offline, viewport: { width: 1440, height: 900 } })
    observe()
    await open('car=formula&track=ims&lang=zh&cockpit=1&paint=0')
    await p.keyboard.down('w')
    await p.waitForFunction(() => +document.getElementById('speed').textContent >= 100)
    await wheelVisible('f26-speed')
    await p.keyboard.up('w')
    await p.keyboard.down('s')
    await p.waitForFunction(() => +document.getElementById('speed').textContent < 92)
    await wheelVisible('f26-brake')
    await p.keyboard.up('s')
    assert.deepEqual(errors, [])
    console.log('Driving, timing, language, circuit selection and wind tunnel passed')
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
