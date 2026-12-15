const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const root = path.resolve(__dirname, '../../output/stock-car')
const qa = path.resolve(process.argv[2] || path.join(root, 'checks-garage'))
const offline = process.argv.includes('--offline')
const previews = process.argv.includes('--previews')
const stress = process.argv.includes('--stress')
const base = offline
  ? pathToFileURL(path.join(root, 'APEX-Garage.html')).href
  : process.env.APEX_URL || 'http://127.0.0.1:18727/APEX.html'
fs.mkdirSync(qa, { recursive: true })
const errors = [],
  urls = []
async function run() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({
      offline,
      viewport: previews ? { width: 1120, height: 630 } : { width: 1440, height: 900 },
    })
    if (stress) await page.addInitScript(require('./performance-test.cjs').instrument, true)
    page.setDefaultTimeout(24000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.log('ERROR', e.message.slice(0, 250))
    })
    page.on('console', (msg) => {
      if (/GL_INVALID|feedback loop/.test(msg.text())) errors.push(msg.text().slice(0, 240))
      if (msg.type() === 'error' || msg.type() === 'warning')
        console.log(msg.type(), msg.text().slice(0, 240))
    })
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) urls.push(r.url())
    })
    const snap = (name, dir = qa) =>
      page.screenshot({ type: 'jpeg', quality: previews ? 86 : 93, path: path.join(dir, name + '.jpg') })
    const click = (id) => page.locator('#' + id).click()
    const settle = () =>
      page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      )
    const choose = async (button, id) => {
      await click(button)
      await page.locator('[data-id="' + id + '"]').click()
      await page.locator('#picker').waitFor({ state: 'hidden' })
      await settle()
    }
    await page.goto(base + '?track=shanghai&car=930&quality=cinema')
    await page.locator('#loader').waitFor({ state: 'hidden', timeout: 30000 })
    const { cars, tracks, candidates, paths } = JSON.parse(await page.locator('#catalog').textContent())
    const initial = urls.slice()
    if (!offline) {
      assert.equal(initial.filter((u) => u.endsWith(paths.pitKit)).length, 1)
      assert.equal(initial.filter((u) => u.includes('.glb') && !u.endsWith(paths.pitKit)).length, 1)
      assert.equal(initial.filter((u) => u.includes('.csv')).length, 1)
      assert(!initial.some((u) => u.includes('paint-91')))
    }
    console.log(
      'Initial requests',
      initial.map((u) => u.split('/').pop())
    )
    if (stress) {
      const samples = []
      let previous = []
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i <= Math.max(cars.length, tracks.length); i++) {
          await choose('garage', cars[i % cars.length].id)
          await choose('tour', tracks[i % tracks.length].id)
          await click('drive')
          await settle()
          await click('pause')
          await click('back')
          await settle()
        }
        const { textures, texStorageMiB, buffersMiB, error, shapes } = await page.evaluate(() =>
          window.resources()
        )
        const added = shapes.slice()
        for (const shape of previous) if (added.includes(shape)) added.splice(added.indexOf(shape), 1)
        if (previous.length) console.log('New textures', added)
        previous = shapes
        assert.equal(error, 0)
        samples.push({ textures, texStorageMiB, buffersMiB })
        console.log('After round', pass + 1, samples.at(-1))
      }
      assert.deepEqual(samples[1], samples[0])
      assert.deepEqual(samples[2], samples[1])
      assert.deepEqual(errors, [])
      return
    }
    if (!previews) {
      await snap('首页')
      await click('info')
      await page.locator('details:has(#modelCredits) summary').click()
      assert((await page.locator('#modelCredits a').count()) >= cars.length * 2)
      await page.locator('details:has(#modelCredits) summary').click()
      await page.locator('details:has(#materialCredits) summary').click()
      assert.equal(await page.locator('#materialCredits a[href*="puresky"]').count(), 2)
      for (const id of [60051, 44289])
        assert.equal(await page.locator('#materialCredits a[href$="/rfhache/sounds/' + id + '/"]').count(), 1)
      await page.locator('details:has(#candidateCredits) summary').click()
      for (const part of ['rooftop-vent-stacks', 'rooftop-packaged-air-conditioning-unit'])
        assert.equal(await page.locator('#materialCredits a[href*="' + part + '"]').count(), 1)
      // Each candidate plus the P900, which is a visual reference only.
      assert.equal(await page.locator('#candidateCredits a[href*="sketchfab.com"]').count(), candidates.length + 1)
      assert.equal(await page.locator('#candidateCredits a[href*="porsche-p900-evo-mansory"]').count(), 1)
      assert.equal(await page.locator('#candidateCredits a[href*="licenses/by-nc-sa/4.0"]').count(), 1)
      assert.equal(await page.locator('#candidateCredits a[href*="licenses/by/4.0"]').count(), candidates.length)
      await click('close')
      await click('garage')
      await page.locator('.choice img').evaluateAll((images) => Promise.all(images.map((i) => i.decode())))
      await snap('车库')
      await click('tracksTab')
      await snap('赛道')
      await page.keyboard.press('Escape')
      await page.locator('#picker').waitFor({ state: 'hidden' })
      assert.equal(
        initial.filter((u) => u.includes('.glb')).length,
        urls.filter((u) => u.includes('.glb')).length
      )
    }
    const thumbs = path.join(root, 'assets/previews')
    if (previews) fs.mkdirSync(thumbs, { recursive: true })
    for (const c of cars) {
      if (c.id !== '930') await choose('garage', c.id)
      assert.equal((await page.locator('#spec strong').textContent()).trim(), c.name)
      await page.keyboard.press('h')
      await settle()
      await snap(c.id, previews ? thumbs : qa)
      await page.keyboard.press('h')
      if (!previews) {
        await page.locator('.swatches button').nth(1).click()
        assert.equal(await page.locator('.swatches button').nth(1).getAttribute('aria-pressed'), 'true')
        await page.locator('.swatches button').first().click()
        await click('drive')
        await page.keyboard.down('w')
        await page.waitForFunction(() => Number(document.getElementById('speed').textContent) > 5)
        await page.keyboard.up('w')
        await snap(c.id + '-drive')
        if (c.id === 'h1' || c.id === 'lf') {
          await page.keyboard.press('c')
          await settle()
          await snap(c.id + '-hood')
        }
        await click('pause')
        await click('back')
      }
      console.log('OK', c.name)
    }
    if (previews) {
      assert.deepEqual(errors, [])
      return
    }
    await choose('garage', 'brz')
    for (const v of tracks) {
      await choose('tour', v.id)
      assert.equal(await page.locator('#venue').textContent(), v.name)
      assert.equal(await page.locator('#length').textContent(), v.km)
      await click('drive')
      await settle()
      await snap(v.id)
      await page.keyboard.press('c')
      await settle()
      if (v.id === 'monza') {
        await page.keyboard.press('c')
        await page.keyboard.press('c')
        await settle()
        await snap('座舱')
      }
      await click('pause')
      await click('back')
      console.log('OK', v.id)
    }
    await choose('tour', 'spa')
    await page.locator('.swatches button').nth(3).click()
    await choose('garage', '930')
    await choose('garage', 'brz')
    assert.equal(await page.locator('.swatches button').nth(3).getAttribute('aria-pressed'), 'true')
    if (!offline) {
      assert.equal(new URL(page.url()).searchParams.get('car'), 'brz')
      assert.equal(new URL(page.url()).searchParams.get('track'), 'spa')
      await page.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: async (text) => {
              window.copied = text
            },
          },
        })
      )
      await page.keyboard.press('t')
      await click('copySetup')
      await page.waitForFunction(() => document.getElementById('selection').textContent.includes('已复制'))
      assert.equal(await page.evaluate(() => window.copied), page.url())
      await page.route('**/Monza.csv', (route) => route.fulfill({ status: 200, body: 'invalid' }))
      await page.locator('[data-id=monza]').click()
      await page.waitForFunction(() => document.getElementById('selection').textContent.includes('失败'))
      assert.equal(await page.locator('#venue').textContent(), '斯帕')
      await page.unroute('**/Monza.csv')
      await page.keyboard.press('g')
      await page.evaluate(async () => {
        const db = await new Promise((resolve) => {
          const r = indexedDB.open('apex-models')
          r.onsuccess = () => resolve(r.result)
        })
        await new Promise((resolve) => {
          const tx = db.transaction('cars', 'readwrite')
          tx.objectStore('cars').clear()
          tx.oncomplete = resolve
        })
        db.close()
      })
      const abort = async (route) => {
        await new Promise((r) => setTimeout(r, 200))
        await route.abort()
      }
      await page.route('**/h1.glb', abort)
      await page.locator('[data-id=h1]').click()
      await page.waitForFunction(() => document.getElementById('selection').textContent.includes('失败'))
      await page.unroute('**/h1.glb', abort)
      await page.route('**/escudo.glb', async (route) => {
        await new Promise((r) => setTimeout(r, 600))
        await route.continue()
      })
      await page.locator('[data-id=escudo]').click()
      await page.locator('[data-id=escudo].busy').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('#picker').waitFor({ state: 'hidden' })
      assert.match(await page.locator('#spec strong').textContent(), /BRZ/)
      await choose('garage', 'brz')
      await page.reload()
      await page.locator('#loader').waitFor({ state: 'hidden' })
      assert.equal(await page.locator('#venue').textContent(), '斯帕')
      assert.match(await page.locator('#spec strong').textContent(), /BRZ/)
      await page.goto(base + '?menu=tracks')
      await page.locator('#picker').waitFor({ state: 'visible' })
      assert.equal(await page.locator('#tracksTab').getAttribute('aria-pressed'), 'true')
      assert.equal(await page.locator('#venue').textContent(), '斯帕')
      assert.match(await page.locator('#spec strong').textContent(), /BRZ/)
      await click('dismiss')
      await page.keyboard.press('g')
      await page.locator('.shuffle').click()
      await page.locator('#picker').waitFor({ state: 'hidden' })
      assert.doesNotMatch(await page.locator('#spec strong').textContent(), /BRZ/)
      await choose('garage', 'brz')
    }
    await click('watch')
    await page.waitForFunction(() => document.getElementById('hits').textContent.includes('1'))
    await snap('碰撞')
    await click('pause')
    await click('back')
    for (const [width, height] of [
      [1280, 720],
      [390, 844],
      [320, 568],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      await settle()
      await snap('展车-' + width)
      await click('garage')
      await page.locator('.choice img').evaluateAll((images) => Promise.all(images.map((i) => i.decode())))
      await snap('车库-' + width)
      await click('tracksTab')
      await snap('赛道-' + width)
      await page.locator('[data-id=shanghai]').click()
      await page.locator('#picker').waitFor({ state: 'hidden' })
    }
    if (offline) assert.deepEqual(urls, [])
    assert.equal(await page.evaluate(() => performance.getEntriesByType('navigation').length), 1)
    assert.deepEqual(errors, [])
    console.log('Garage / switching / drive / collision / responsive passed', offline ? 'offline' : 'http')
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
