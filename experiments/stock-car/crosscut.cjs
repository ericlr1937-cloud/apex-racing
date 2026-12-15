// NODE_PATH=… node experiments/stock-car/crosscut.cjs proof|render [city|mountain]
// Reuses APEX's static asset server. The film set and Basis URLs exist only in the capture tab.
const { chromium } = require('playwright')
const { build } = require('esbuild')
const path = require('node:path')
const fs = require('node:fs')
const { once } = require('node:events')
const { spawn, execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')

const origin = 'http://127.0.0.1:18727'
const dir = process.env.CROSSCUT_DIR || '/tmp/apex24-crosscut'
const file = name => path.join(dir, name)
const render = process.argv[2] === 'render'
const basis = path.resolve(path.dirname(require.resolve('three')), '../examples/jsm/libs/basis')
const ff = ['-v', 'error', '-y']
const tags = ['-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv']

async function shoot(browser, bundle, set) {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('console', msg => {
    if (msg.type() === 'error' || /INVALID_|feedback loop/.test(msg.text())) errors.push(msg.text().slice(-1600))
    if (msg.type() === 'log') console.log(msg.text())
  })
  page.on('pageerror', err => errors.push(err.message))
  page.on('response', res => { if (!res.ok()) errors.push(res.status() + ' ' + res.url()) })
  await page.route('**/basis/basis_transcoder.*', route => route.fulfill({
    path: path.join(basis, path.basename(route.request().url()))
  }))
  await page.route(origin + '/crosscut.html*', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,"><body></body>'
  }))
  await page.goto(origin + '/crosscut.html?set=' + set)
  await page.addScriptTag({ content: bundle })
  await page.evaluate(() => window.prepare)
  if (errors.length) throw Error(errors.join('\n'))
  console.time(set)
  const encoder = render && spawn('ffmpeg', [
    ...ff, '-f', 'image2pipe', '-framerate', '24', '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-vf', 'scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=tv,format=yuv420p',
    ...tags, '-an', '-c:v', 'libx264', '-threads', '4', '-preset', 'fast', '-crf', '13',
    '-g', '24', '-force_key_frames', '0,2,4', '-movflags', '+faststart', file(set + '.mp4')
  ], { stdio: ['pipe','ignore','inherit'] })
  const closed = encoder && once(encoder, 'close')
  try {
    for (let n = 0; n < 144; n++) {
      if (!render && ![0,24,47].includes(n % 48) && n !== 65) continue
      const macro = set === 'city' ? n >= 48 && n < 96 : n < 48
      const samples = render ? (macro ? 16 : 9) : 4
      const data = await page.evaluate(([frame,count]) => window.expose(frame,count), [n,samples])
      if (errors.length) throw Error(errors.join('\n'))
      const bytes = Buffer.from(data, 'base64')
      assert(bytes.length > 10000)
      if (encoder) {
        if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain')
        if (!(n % 24)) console.timeLog(set, n)
      } else fs.writeFileSync(file(set + '-' + n + '.jpg'), bytes)
    }
  } finally {
    if (encoder) encoder.stdin.end()
    await page.close()
  }
  if (closed) {
    assert.equal((await closed)[0], 0)
    const src = file(set + '.mp4')
    const streams = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-of','json',src])).streams
    const [v] = streams
    assert.deepEqual([streams.length,v.codec_name,v.width,v.height,v.r_frame_rate,v.nb_frames,v.color_space],
      [1,'h264',1920,1080,'24/1','144','bt709'])
    execFileSync('ffmpeg',[...ff,'-xerror','-i',src,'-f','null','-'])
    execFileSync('ffmpeg',[...ff,'-i',src,'-vf',
      "select='eq(mod(n,48),0)+eq(mod(n,48),24)+eq(mod(n,48),47)',scale=640:360,tile=3x3",
      '-frames:v','1','-q:v','2',file(set + '-sheet.jpg')])
  }
  console.timeEnd(set)
}

async function main() {
  fs.mkdirSync(dir, { recursive: true })
  const result = await build({
    entryPoints: [path.join(__dirname, 'crosscut.ts')], write: false, bundle: true, target: 'es2022',
    format: 'iife'
  })
  const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']})
  try {
    for (const set of ['city','mountain']) {
      if (!process.argv[3] || process.argv[3] === set) await shoot(browser, result.outputFiles[0].text, set)
    }
  } finally {
    await browser.close()
  }
}
main().catch(err => { console.error(err); process.exitCode = 1 })
