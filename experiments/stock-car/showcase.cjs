// Smoke tests for the survey, formula cockpit, paint, wind tunnel and sequential lever.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const root = path.resolve(__dirname, '../../output/stock-car')
const offline = process.argv.includes('--offline')
const folder = path.resolve(process.argv[2] || path.join(root, 'checks-ims'))
fs.mkdirSync(folder, { recursive: true })
const base = offline
  ? pathToFileURL(path.join(root, 'APEX-Garage.html')).href
  : process.env.APEX_URL || 'http://127.0.0.1:18727/APEX.html'
async function run() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ offline, viewport: { width: 1120, height: 630 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.log(e.message.slice(0, 300))
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 280))
  })
  page.setDefaultTimeout(15000)
  const settle = () =>
    page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
  const snap = async (name) => {
    await settle()
    console.log(name)
    await page.screenshot({ type: 'jpeg', quality: 94, path: path.join(folder, name + '.jpg') })
  }
  const key = async (code) => {
    await page.keyboard.press(code)
    await settle()
  }
  try {
    await page.goto(base + '?car=formula&track=ims&lang=zh&quality=cinema&paint=0')
    await page.locator('#loader').waitFor({ state: 'hidden', timeout: 30000 })
    await snap('garage')
    await key('h')
    if (process.argv.includes('--preview'))
      await page.screenshot({
        type: 'jpeg',
        quality: 86,
        path: path.join(root, 'assets/previews/formula.jpg'),
      })
    await snap('formula')
    await key('h')
    await page.setViewportSize({ width: 1440, height: 900 })
    assert.equal(await page.locator('.swatches button').count(), 16)
    await page.locator('.swatches button').last().click()
    assert.equal(await page.locator('.swatches button').last().getAttribute('aria-pressed'), 'true')
    await snap('bronze')
    await page.locator('.swatches button').first().click()
    await page.click('#survey')
    await snap('scan')
    await page.locator('.scanBottom button').nth(1).click()
    await snap('tower')
    await page.locator('.scanBottom button').nth(2).click()
    await snap('turn')
    await key('Escape')
    await page.click('#aero')
    await page.locator('#windSpeed').fill('260')
    await page.locator('#windYaw').fill('-8')
    await snap('wind')
    await page.click('.wt-plan')
    await page.click('.wt-pause')
    await snap('plan')
    await page.click('.wt-exit')
    await page.click('#drive')
    await snap('chase')
    await key('c')
    await snap('hood')
    await key('c')
    await snap('rear')
    await key('c')
    await snap('driver')
    const stick = page.locator('#stick')
    const rect = await stick.boundingBox()
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 22, { steps: 3 })
    await page.mouse.up()
    assert.equal(await stick.textContent(), '2')
    assert.equal(await page.locator('.rev > span').first().textContent(), 'MT')
    await key('e')
    assert.equal(await stick.textContent(), '3')
    await key('q')
    assert.equal(await stick.textContent(), '2')
    await key('x')
    assert.equal(await page.locator('#transmission').getAttribute('aria-pressed'), 'false')
    await key('c')
    await snap('nose')
    await key('c')
    await page.keyboard.down('w')
    await page.waitForFunction(() => Number(document.getElementById('speed').innerText) > 21)
    await page.keyboard.up('w')
    await snap('run')
    await page.click('#pause')
    await page.click('#back')
    await page.setViewportSize({ width: 390, height: 844 })
    await snap('phone')
    await key('l')
    await snap('phone-scan')
    await key('Escape')
    await page.click('#drive')
    await snap('phone-drive')
    await page.setViewportSize({ width: 844, height: 390 })
    await snap('landscape-drive')
    await page.click('#pause')
    await page.click('#back')
    await snap('landscape')
    assert.deepEqual(errors, [])
  } catch (e) {
    console.log((await page.locator('body').innerText()).slice(0, 440))
    await snap('error')
    throw e
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
