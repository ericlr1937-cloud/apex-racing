const { chromium } = require('playwright')
const { instrument } = require('./performance-test.cjs')
const path = require('node:path')
const { mkdirSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const dir = process.env.APEX_SHOTS || '/tmp/apex-locations'
const offline = process.argv.includes('--offline')
const base = offline ? pathToFileURL(path.resolve(__dirname, '../../output/stock-car/APEX-Garage.html')).href
  : process.env.APEX_URL || 'http://127.0.0.1:18727/APEX.html'
mkdirSync(dir, { recursive: true })
async function run() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const width = Number(process.env.SHOT_WIDTH || 1280)
    const p = await browser.newPage({ viewport: {width, height: Math.round(width * 0.625)}, offline })
    const errors = []
    p.on('console', (msg) => {
      if (msg.type()==='warning') console.log('WARN',msg.text().slice(0,300))
      if (msg.type() === 'error' || /feedback loop|GL_INVALID/.test(msg.text())) {
        console.log(msg.text().slice(0, 1100)); errors.push(msg.text().slice(0, 220))
      }
    })
    p.on('pageerror', (e) => {console.log(e.message); errors.push(e.message)})
    p.on('request', (r) => { if (offline && /^https?:/.test(r.url())) errors.push(r.url()) })
    await p.addInitScript(instrument, true)
    p.setDefaultTimeout(25000)
    const click = (s) => p.locator(s).click()
    const key = (s) => p.keyboard.press(s)
    const settle = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
    const snap = async (name) => {
      await settle()
      await p.screenshot({path:path.join(dir, name+'.jpg'), quality:95})
      console.log(name)
    }
    const sample = async () => {
      await settle()
      const {error, textures, texStorageMiB, buffersMiB} = await p.evaluate(() => window.resources())
      assert.equal(error,0)
      return {textures,texStorageMiB,buffersMiB}
    }
    const at = (id) => p.locator('#locations[data-site="'+id+'"][aria-busy="false"]').waitFor()
    const wrap = async (id) => {
      await click('#wrapPaint')
      await click('.pWraps [data-wrap="'+id+'"]')
      await click('#savePaint')
      await p.locator('#paintShop').waitFor({state:'hidden'})
    }
    const switchCar = async (id) => {
      await click('#garage')
      await click('[data-id="'+id+'"]')
      await p.locator('#picker').waitFor({state:'hidden'}).catch(async e => {
        console.log(id, await p.textContent('#selection')); throw e
      })
    }
    await p.goto(base+'?car=930&site=depot&track=monza&livery=coast&quality=cinema&lang=zh&weather=sunset')
    await p.locator('#loader').waitFor({state:'hidden'})
    await at('depot')
    await snap('warehouse')
    await click('#wrapPaint')
    await click('.pWraps [data-wrap="flare"]')
    await snap('swatches')
    await key('Escape')
    await p.locator('body:not(.painting)').waitFor({state:'attached'})
    assert.equal(await p.getAttribute('#wrapPaint','data-wrap'),'coast')
    await key('b')
    await at('roof')
    await wrap('pulse')
    await snap('roof')
    await click('#locations button:nth-child(3)')
    await at('quay')
    await wrap('flare')
    assert.equal(await p.textContent('#driver27 i'), '27')
    await snap('port')
    await key('b')
    await at('court')
    await snap('court')
    const samples = []
    for(let i=0;i<3;i++) {
      for(const site of ['depot','roof','quay','court']) { await key('b'); await at(site); await settle() }
      samples.push(await sample())
    }
    console.log('Location cycles',samples)
    assert.deepEqual(samples[1],samples[2])
    await key('b')
    await at('depot')
    await switchCar('458')
    await wrap('pulse')
    await snap('458')
    await switchCar('formula')
    await wrap('flare')
    assert.equal(await p.textContent('#driver27 i'), '27')
    await snap('f26')
    await switchCar('xz')
    await wrap('coast')
    assert.equal(await p.textContent('#driver27 i'), '07')
    assert.match(await p.textContent('#spec strong'), /#07$/)
    await snap('gt')
    await switchCar('930')
    assert.equal(await p.getAttribute('#wrapPaint','data-wrap'),'flare')
    await wrap('coast')
    await click('#drive')
    await key('c')
    await key('c')
    await key('h')
    await snap('grid')
    console.log('On track',await sample())
    await key('h')
    await click('#pause')
    await click('#back')
    await at('depot')
    await snap('returned')
    await click('header [data-language]')
    assert.equal(await p.textContent('#locations span'),'Warehouse')
    await p.setViewportSize({width:390,height:844})
    await snap('mobile')
    await click('#wrapPaint')
    await click('.pWraps [data-wrap="plain"]')
    await snap('mobile-wrap')
    await click('#discard')
    await p.setViewportSize({width:844,height:390})
    await snap('landscape')
    await click('#locations button:first-child')
    await at('court')
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
}
run().catch((e) => {console.error(e); process.exitCode = 1})
