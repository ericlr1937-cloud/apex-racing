const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const dir = process.argv[2] || '/tmp/stock-eight-checks'
fs.mkdirSync(dir, { recursive: true })
const base = process.env.APEX_URL || 'http://127.0.0.1:18727/APEX.html'
async function run() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = [],
      requests = [],
      responses = []
    const at = (selector) => page.locator(selector)
    const click = (selector) => at(selector).click()
    const choose = (id) => click('[data-id="' + id + '"]')
    const loaded = () => at('#loader').waitFor({ state: 'hidden' })
    const closed = () => at('#picker').waitFor({ state: 'hidden' })
    const snap = async (name) => {
      await page.evaluate(() =>
        Promise.all(Array.from(document.querySelectorAll('#picker img')).map((img) => img.decode()))
      )
      await page.screenshot({ path: path.join(dir, name + '.jpg'), quality: 91 })
    }
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (/\.glb$/.test(r.url())) requests.push(r.url())
    })
    page.on('response', (r) => {
      if (/\.glb$/.test(r.url())) responses.push([r.url(), r.status()])
    })
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) console.log(m.type(), m.text().slice(0, 150))
    })
    await page.goto(base + '?menu=cars&car=930&track=shanghai&lang=zh&quality=cinema')
    await loaded()
    await snap('车辆目录')
    await click('#picker [data-language]')
    await snap('Garage')
    await click('#tracksTab')
    await snap('Circuits')
    await click('#carsTab')
    await at('#filter').fill('bmw')
    assert.equal(await at('.choice').count(), 1)
    assert.equal(await at('#vehicleName').textContent(), 'M4 CSL')
    const { pitKit } = JSON.parse(await at('#catalog').textContent()).paths
    assert.equal(requests.filter(url => url.endsWith(pitKit)).length, 1)
    assert.equal(requests.filter(url => !url.endsWith(pitKit)).length, 1)
    await at('#filter').fill('')
    const cars = JSON.parse(await at('#catalog').textContent()).cars
    for (const car of cars.filter((m) => m.remote)) {
      const before = requests.length
      await choose(car.id)
      await closed()
      assert.equal(await at('#spec strong').textContent(), car.name)
      console.log('Model', car.id, 'requests', requests.slice(before), 'HTTP', responses.at(-1))
      assert.equal(requests[before], car.remote)
      assert.equal(responses.at(-1)[1], 200)
      await click('#garage')
    }
    const carRequests = () => requests.filter(url => !url.endsWith(pitKit)).length
    const n = carRequests()
    await choose('458')
    await closed()
    await page.reload()
    await loaded()
    assert.equal(carRequests(), n)
    assert.equal(await at('#spec strong').textContent(), '458 Italia')
    await snap('Showroom')
    await click('#info')
    await snap('Help')
    await click('#close')
    await click('#drive')
    await click('#pause')
    await snap('Pause')
    await click('#pit [data-language]')
    assert.equal(await at('#pitTitle').textContent(), '暂停')
    await click('#back')
    await click('#garage')
    await at('#filter').fill('458')
    await at('#filter').fill('')
    assert.match(await at('[data-id=m4] .availability').textContent(), /已缓存/)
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
    const m4 = cars.find((c) => c.id === 'm4')
    await page.route(m4.remote, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1300))
      await route.abort()
    })
    await choose('m4')
    await at('#progressLine').waitFor()
    await snap('下载中')
    await click('#abortDownload')
    assert.equal(await at('#spec strong').textContent(), '458 Italia')
    await page.unroute(m4.remote)
    const bad = Buffer.alloc(m4.size)
    bad.write('glTF')
    const broken = (route) =>
      route.fulfill({ status: 200, body: bad, headers: { 'access-control-allow-origin': '*' } })
    await page.route(m4.remote, broken)
    const mirror = new URL(m4.file, base).href
    await page.route(mirror, broken)
    await choose('m4')
    await at('#retry').waitFor()
    assert.equal(await at('#spec strong').textContent(), '458 Italia')
    await page.unroute(mirror)
    await click('#retry')
    await closed()
    assert.equal(await at('#spec strong').textContent(), 'M4 CSL')
    assert.equal(responses.at(-1)[0], mirror)
    assert.deepEqual(errors, [])
    console.log(
      'Search, language, remote fetch, cache on reload, cancel, corrupted GLB, retry and mirror passed'
    )
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
