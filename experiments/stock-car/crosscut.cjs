// node experiments/stock-car/crosscut.cjs proof|render [city|mountain|relay|passage|individual set]
// Serve only the assets in this checkout. The film set exists only in the capture tab.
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
const relay = ['straight','lane']
const passage = ['pit','arcade','ridge','flyby']
const takes = {
  pit: [0,90,[0,17,31,43,54,64,72,78,82,85,87,88,89]],
  arcade: [90,252,[90,91,92,95,98,102,109,114,127,139,155,175,189,204,214,220,225,230,234,239,243,246,249,251]],
  ridge: [252,360,[252,254,258,262,268,275,281,286,293,298,304,309,315,322,328,334,340,346,352,356,358,359]],
  flyby: [360,480,[360,361,363,368,374,380,386,393,400,406,412,420,427,433,440,447,454,460,467,474,479]],
  straight: [0,90,[0,18,36,52,63,72,80,84,86,87,88,89]],
  lane: [90,288,[90,91,92,93,95,100,108,114,120,132,144,153,162,174,182,190,196,202,206,210,217,225,234,246,260,271,283,287]]
}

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
  const assets = path.resolve(__dirname,'../../output/stock-car/assets')
  await page.route(origin + '/assets/**', route => {
    const filename = path.resolve(assets, new URL(route.request().url()).pathname.slice(8))
    assert(filename.startsWith(assets + path.sep))
    return route.fulfill({ path: filename })
  })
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
    const [start,end,proof] = takes[set] || [0,144,null]
    for (let n = start; n < end; n++) {
      if (!render && (proof ? !proof.includes(n) : ![0,24,47].includes(n % 48) && n !== 65)) continue
      const macro = set === 'city' ? n >= 48 && n < 96 : n < 48
      const seam = Math.abs(n + .5 - 90) < 3 || Math.abs(n + .5 - 360) < 3
      const fast = n <= 123 || n >= 188 && n <= 218 || n >= 323 && n <= 390
      const samples = proof ? (seam ? 48 : render ? (fast ? 28 : 18) : 5)
        : render ? (macro ? 16 : 9) : 4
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
      [1,'h264',1920,1080,'24/1',String(takes[set] ? takes[set][1]-takes[set][0] : 144),'bt709'])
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
    const choice = process.argv[3]
    const sets = !choice ? ['city','mountain'] : choice==='relay' ? relay : choice==='passage' ? passage : [choice]
    for (const set of sets) {
      assert(['city','mountain',...relay,...passage].includes(set))
      await shoot(browser, result.outputFiles[0].text, set)
    }
  } finally {
    await browser.close()
  }
}
main().catch(err => { console.error(err); process.exitCode = 1 })
