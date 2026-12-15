// Exercise real WebGL, WebAudio, MediaRecorder and downloads in isolation.
const { chromium } = require('playwright')
const { buildSync } = require('esbuild')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-recording-'))
const source = buildSync({
  entryPoints: [path.join(__dirname, 'capture.ts')],
  bundle: true, globalName: 'apexCapture', write: false,
}).outputFiles[0].text

async function run() {
  const chrome = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const p = await chrome.newPage({ offline: true })
    p.setDefaultTimeout(8000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.setContent(`<header><div class="buttons"></div></header>
      <canvas width="641" height="361"></canvas><div style="position:fixed;inset:0;background:red;pointer-events:none"></div>
      <dialog>Pause</dialog><input>`)
    await p.addScriptTag({ content: source })
    await p.evaluate(() => {
      const canvas = document.querySelector('canvas')
      const gl = canvas.getContext('webgl2')
      function frame(now) {
        gl.clearColor(0, 0.8 + Math.sin(now / 250) * 0.1, 0, 1)
        gl.clear(gl.COLOR_BUFFER_BIT)
        canvas.dispatchEvent(new Event('apex-frame'))
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
      window.messages = []
      apexCapture.installCapture(canvas, () => window.mix, (s) => window.messages.push(s))
    })
    const recording = () => p.evaluate(() => document.body.classList.contains('capturing'))
    const key = () => p.keyboard.press('k')
    const button = p.locator('#clipCapture')
    await p.locator('input').press('k')
    assert.equal(await recording(), false)
    await p.locator('input').blur()
    for (const format of ['silent', 'audio', 'webm']) {
      const sound = format !== 'silent'
      if (format === 'webm') await p.evaluate(() => {
        const supported = MediaRecorder.isTypeSupported.bind(MediaRecorder)
        MediaRecorder.isTypeSupported = (s) => s.startsWith('video/webm') && supported(s)
      })
      if (sound) {
        await p.evaluate(async () => {
          const ctx = new AudioContext()
          const dest = ctx.createMediaStreamDestination()
          const osc = ctx.createOscillator()
          osc.connect(dest)
          osc.start()
          await ctx.resume()
          window.mix = dest.stream
        })
        await key()
      } else await button.click()
      assert.equal(await recording(), true)
      assert.match(await p.title(), /REC/)
      await p.waitForTimeout(650)
      await p.evaluate(() => document.querySelector('dialog').showModal())
      assert.equal(await recording(), false)
      await p.evaluate(() => {
        document.querySelector('dialog').close()
        document.querySelector('canvas').width = 752
        document.body.classList.add('directing')
      })
      assert.equal(await recording(), true)
      assert.equal(await button.isVisible(), false)
      await p.waitForTimeout(760)
      const [download] = await Promise.all([p.waitForEvent('download'), key()])
      const output = path.join(dir, download.suggestedFilename())
      await download.saveAs(output)
      assert.equal(await recording(), false)
      assert.equal(await p.evaluate(() => window.mix?.getAudioTracks()[0].readyState), sound ? 'live' : undefined)
      assert.doesNotMatch(await p.title(), /REC/)
      if (format === 'webm') assert.match(output, /\.webm$/)
      await p.evaluate(() => {
        document.body.classList.remove('directing')
        document.querySelector('canvas').width = 641
      })
      const probe = JSON.parse(execFileSync('ffprobe', ['-v','error','-count_frames','-show_streams','-of','json',output]))
      const video = probe.streams.find((s) => s.codec_type === 'video')
      const audio = probe.streams.find((s) => s.codec_type === 'audio')
      console.log(video.codec_name, video.width, video.height, video.nb_read_frames, audio?.codec_name ?? 'silent')
      assert.equal(video.width, 640)
      assert.equal(video.height, 360)
      assert(Number(video.nb_read_frames) > 3)
      assert.equal(!!audio, sound)
      const frames = execFileSync('ffmpeg', ['-v','error','-i',output,'-an','-vf','scale=2:2','-pix_fmt','rgb24','-f','rawvideo','-'])
      const middle = 12 * Math.floor(frames.length / 24)
      assert(frames[middle] < 30 && frames[middle + 1] > 130, 'expected green scene, no red HUD')
    }
    await p.evaluate(() => { window.MediaRecorder = undefined })
    await key()
    assert.equal(await recording(), false)
    assert.match(await p.evaluate(() => window.messages.at(-1)), /Chrome/)
    assert.deepEqual(errors, [])
  } finally {
    await chrome.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
run().catch((e) => { console.error(e); process.exitCode = 1 })
