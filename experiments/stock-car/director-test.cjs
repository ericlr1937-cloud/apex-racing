const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const { mkdirSync } = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const dir = process.env.APEX_SHOTS || '/tmp/apex-director'
const base = process.env.APEX_URL || 'http://127.0.0.1:18727/APEX.html'
mkdirSync(dir, { recursive: true })
async function test() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1536, height: 864 } })
    const key = s => page.keyboard.press(s)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => {
      if (m.text().includes('Live capture')) console.log(m.text().slice(-300))
      if (/INVALID_|feedback loop|Shader Error/.test(m.text())) errors.push(m.text().slice(-200))
    })
    const active = s => page.locator('body' + s).waitFor({ state: 'attached' })
    const capture = async (name, ms) => {
      await page.evaluate(() => {
        window.times = []
        window.measure ||= () => window.times.push(performance.now())
        document.querySelector('#screen').addEventListener('apex-frame', window.measure)
      })
      const download = page.waitForEvent('download', {timeout: 80000})
      await key(ms ? 'k' : 'Shift+k')
      await active('.capturing')
      if (ms) {
        await page.waitForTimeout(ms)
        await key('k')
      } else {
        await page.locator('#takeCounter').waitFor()
      }
      const d = await download
      const output = path.join(dir, name + path.extname(d.suggestedFilename()))
      await d.saveAs(output)
      await active(':not(.capturing)')
      const times = await page.evaluate(() => window.times)
      const info = JSON.parse(execFileSync('ffprobe', ['-v','error','-count_frames','-show_streams','-show_format','-of','json',output]))
      const video = info.streams.find(s => s.codec_type === 'video')
      const audio = info.streams.find(s => s.codec_type === 'audio')
      const gaps = times.slice(1).map((t,i) => [Math.round(t-times[i]), Math.round(t-times[0])]).sort((a,b) => b[0]-a[0])
      console.log(name, video.codec_name, video.width, video.height, video.nb_read_frames, audio?.codec_name,
        info.format.duration, 'longest frame intervals and time (ms)', gaps.slice(0,5))
      assert.ok(audio && video.nb_read_frames > 8 && video.width <= 1920 && video.height <= 1080)
      if (video.nb_frames && audio.duration) assert.ok(Math.abs(audio.duration-video.duration)<0.04)
      execFileSync('ffmpeg',['-v','error','-xerror','-i',output,'-fps_mode','passthrough','-enc_time_base:v','demux','-f','null','-'])
    }
    await page.goto(base + '?car=930&track=monza&site=roof&livery=coast&quality=cinema&lang=zh&weather=sunset')
    await page.locator('#loader').waitFor({state:'hidden'})
    await page.locator('#locations[data-site="roof"][aria-busy="false"]').waitFor()
    await key('m')
    await page.locator('#director').click()
    await active('.directing:not(.preparing)')
    await page.locator('.hud').first().waitFor({state:'hidden'})
    const full = process.argv.includes('--full')
    if (full) await key('Escape')
    await capture('direct', full ? 0 : 3400)
    if (!full) await key('Escape')
    await active(':not(.directing)')
    await page.locator('#drive').click()
    await active('.run')
    await active('.cockpit')
    await page.keyboard.down('w')
    await capture('drive', 3500)
    await page.keyboard.up('w')
    await page.locator('#pause').click()
    await page.locator('#back').click()
    await key('j')
    await active('.directing')
    await page.mouse.click(560, 450)
    await active(':not(.directing)')
    assert.deepEqual(errors, [])
    console.log('PASS')
  } finally {
    await browser.close()
  }
}
test().catch(e => { console.error(e); process.exitCode = 1 })
