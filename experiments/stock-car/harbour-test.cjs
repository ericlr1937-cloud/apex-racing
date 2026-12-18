// Start the preview server first, or pass --offline for the embedded edition.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const offline = process.argv.includes('--offline')
const shots = process.env.APEX_SHOTS || '/tmp/apex-harbour'
const base = offline
  ? pathToFileURL(path.resolve(__dirname, '../../output/stock-car/APEX-Garage.html')).href
  : process.env.APEX_URL || 'http://127.0.0.1:18727/APEX.html'

async function check() {
  fs.mkdirSync(shots, {recursive:true})
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({ viewport: {width:1600, height:900}, offline })
    const errors = []
    const get = (s) => page.locator(s)
    const ready = () => get('#loader').waitFor({state:'hidden'})
    const snap = async name => {
      await page.waitForTimeout(250)
      await page.screenshot({path:path.join(shots, name+'.jpg'), type:'jpeg', quality:96})
    }
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (m.type()==='error') errors.push(m.text()) })
    page.on('response', r => { if (r.status()>=400) errors.push(r.url().slice(0,130)) })
    const config = 'car=930&lang=zh&quality=high&weather=sunset&livery=plain&paint=%23B71213&adaptive=on'
    await page.goto(base+'?'+config+'&track=shanghai')
    await ready()
    await snap('garage')
    for (const id of ['quays','shanghai','quays']) {
      await get('#tour').click()
      await get('[data-id="'+id+'"]').click()
      await get('#picker').waitFor({state:'hidden'})
      console.log(id,await get('#venue').textContent(), await get('#length').textContent())
      assert.equal((await get('#venue').textContent())==='海湾大道', id==='quays')
      assert.equal(await get('.source').evaluate(a=>a.hidden), id==='quays')
    }
    await get('#drive').click()
    await snap('cockpit')
    await page.goto(base+'?'+config+'&track=quays&drive=1&view=chase')
    await ready()
    await snap('hud')
    assert.equal(await get('#venue').textContent(), '海湾大道')
    assert.equal(await get('#cameraName').textContent(), '跟车')
    await page.keyboard.press('h')
    await snap('quay')
    await page.keyboard.down('w')
    await page.waitForFunction(()=>Number(document.getElementById('speed').textContent)>25)
    await snap('rolling')
    const stats = await page.evaluate(async () => {
      const gl = document.querySelector('#screen').getContext('webgl2')
      const names = gl.getExtension('WEBGL_debug_renderer_info')
      const size = () => [gl.drawingBufferWidth, gl.drawingBufferHeight]
      const start = size()
      const times = []
      for (let i=0;i<=210;i++) times.push(await new Promise(requestAnimationFrame))
      const delta = times.slice(1).map((t,i)=>+(t-times[i]).toFixed(2)).sort((a,b)=>a-b)
      return {
        gpu: names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : 'unknown', start, end: size(),
        frames:delta.length, p50:delta[105], p95:delta[199], max:delta[209],
        long:delta.filter(n=>n>40).length, speed:document.getElementById('speed').textContent
      }
    })
    console.log(stats)
    await snap('traffic')
    await page.keyboard.up('w')
    await page.keyboard.press('c')
    await snap('hood')
    if(process.argv.includes('--weather')){
      for(const second of [0,15,27,42,55]){
        await page.goto(base+'?'+config.replace('sunset','dynamic')+'&track=quays&drive=1&view=chase&weatherTime='+second)
        await ready()
        await page.keyboard.press('h')
        await snap('front-'+second)
        if(second===27){
          await page.keyboard.down('w')
          await page.waitForFunction(()=>Number(document.getElementById('speed').textContent)>25)
          await snap('rain-on-the-move')
          await page.keyboard.up('w')
          await page.keyboard.press('b')
          await page.waitForFunction(()=>new URL(location.href).searchParams.get('weather')==='sunset')
          await snap('sunset-after-rain')
        }
      }
    }
    if (process.argv.includes('--lap')) {
      await page.goto(base+'?'+config.replace('lang=zh','lang=en')+'&track=quays&drive=1&view=chase')
      await ready()
      assert.equal(await get('#venue').textContent(), 'Harbour Drive')
      await page.keyboard.down('w')
      const start = Date.now()
      for (let i=1; i<=12; i++) {
        await page.waitForTimeout(4400)
        assert.equal(await get('#hits').textContent(), '')
        await snap('lap-'+i)
      }
      await page.waitForFunction(()=>Number(document.querySelector('#lapNumber').textContent)>=2, null, {timeout:45000})
      await page.keyboard.up('w')
      assert.equal(await get('#hits').textContent(), '')
      console.log('Completed lap',await get('#bestLap').textContent(), 'wall time', Date.now()-start)
      await snap('lap-finish')
    }
    assert.deepEqual(errors, [])
    console.log('OK', offline ? 'embedded' : 'served')
  } finally { await browser.close() }
}
check().catch(e=>{console.error(e);process.exitCode=1})
