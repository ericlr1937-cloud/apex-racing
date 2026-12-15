// Deterministic capture using the bundled 3D app itself, with no development server.
const { chromium } = require('playwright')
const { spawn, execFileSync } = require('node:child_process')
const { once } = require('node:events')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const out = path.resolve(__dirname, '../../output/stock-car')
const cockpit = process.argv.includes('--cockpit')
const rate = cockpit ? 30 : 60,
  frames = cockpit ? 696 : 486,
  seconds = frames / rate
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'oval-movie-'))

// Original stereo mix for the clip. All sounds are synthesized, with a time-stretched impact.
function mix(impact, telemetry) {
  const sampleRate = 48000
  const pcm = Buffer.alloc(sampleRate * seconds * 4)
  let seed = 1207,
    phase = 0,
    rival = 0,
    grit = 0,
    wind = 0,
    rumble = 0
  const noise = () => 2 * ((seed = (seed * 16807) % 2147483647) / 2147483647) - 1
  const fade = (n) => Math.min(1, Math.max(0, n))
  const sin = Math.sin
  const engine = (p) =>
    0.44 * sin(p) +
    0.3 * sin(p * 2 + 0.8) +
    0.23 * sin(4 * p) +
    0.1 * sin(6 * p + 0.23) +
    0.08 * sin(8 * p) +
    0.055 * sin(11 * p)
  for (let i = 0; i < pcm.length / 4; i++) {
    const t = i / sampleRate,
      a = t - impact
    const slow = fade(a * 4) * fade((3.69 - a) * 2.6)
    const pass = fade(t - 4.63)
    const sample = Math.min(telemetry.length - 1, Math.floor(t * rate))
    const blend = t * rate - sample
    const tach =
      telemetry[sample] * (1 - blend) + telemetry[Math.min(sample + 1, telemetry.length - 1)] * blend
    const rpm = cockpit ? tach / 60 : (75 + 7 * sin(t * 1.94) + 12 * pass) * (1 - 0.54 * slow)
    phase += (rpm * 2 * Math.PI) / sampleRate
    rival += ((rpm * 0.89 + Math.sin(t * 3) * 2) * 2 * Math.PI) / sampleRate
    const n = noise()
    grit += 0.31 * (n - grit)
    wind += 0.037 * (n - wind)
    rumble += 0.007 * (n - rumble)
    const attack = a < 0 ? 0 : Math.exp(-7 * a)
    const scrape = a < 0 ? 0 : Math.exp(-2.27 * a)
    const slam = a < 0 ? 0 : sin(2 * Math.PI * (40 * a + 7 * (1 - Math.exp(-31 * a)))) * attack
    const pulse = (0.5 + 0.5 * sin(158 * t)) * scrape
    const car = engine(phase) * (1 + 0.12 * sin(phase * 0.5)) * (0.27 - 0.12 * slow)
    const traffic = engine(rival) * (0.125 - 0.09 * pass) * (cockpit ? fade((9 - t) / 4) : 1)
    const road = (0.27 * wind + 0.56 * rumble + 0.05 * n) * (1 - 0.55 * slow)
    const crash =
      0.99 * slam + (0.41 * n + 1.1 * grit) * attack + (0.51 * grit + 0.18 * n + 0.1 * sin(a * 4513)) * pulse
    const ring =
      a < 0 ? 0 : Math.exp(-2.44 * a) * (0.18 * sin(a * 2447) + 0.09 * sin(a * 1341) + 0.05 * sin(a * 5726))
    const end = fade(t * 30) * fade((seconds - t) * 4.1)
    for (let ch = 0; ch < 2; ch++) {
      const level =
        car * (ch ? 0.91 : 1) +
        traffic * (ch ? 1.2 : 0.68) +
        road +
        crash +
        ring +
        noise() * (0.006 + 0.092 * scrape)
      pcm.writeInt16LE(Math.round(21000 * end * Math.tanh(level * 1.5)), 4 * i + ch * 2)
    }
  }
  fs.writeFileSync(path.join(temp, 'mix.raw'), pcm)
}
async function record() {
  const chrome = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const encoder = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-framerate',
      String(rate),
      '-f',
      'image2pipe',
      '-c:v',
      'mjpeg',
      '-i',
      'pipe:0',
      '-vf',
      cockpit ? 'format=yuv420p' : 'tmix=frames=2:weights=1 1,fps=30,format=yuv420p',
      '-c:v',
      'libx264',
      '-threads',
      '4',
      '-crf',
      '19',
      '-preset',
      'fast',
      path.join(temp, 'film.mp4'),
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const done = once(encoder, 'close')
  try {
    const tab = await chrome.newPage({ viewport: { width: 1920, height: 1080 }, offline: true })
    await tab.addInitScript(() => {
      let queue = [],
        clock,
        id = 0
      window.requestAnimationFrame = (fn) => {
        queue.push(fn)
        return ++id
      }
      window.nextFrame = (ms) => {
        if (clock === undefined) clock = performance.now()
        clock += ms
        for (const f of queue.splice(0)) f(clock)
        const c = document.querySelector('#screen')
        return [
          c.toDataURL('image/jpeg', 0.972).split(',')[1],
          document.querySelector('#hits').textContent,
          Number(document.querySelector('#rpm').textContent),
        ]
      }
    })
    await tab.goto(
      pathToFileURL(path.join(out, 'APEX-27.html')).href +
        '?quality=high&adaptive=off' +
        (cockpit ? '&track=shanghai&cockpit=1' : ''),
    )
    await tab.waitForFunction(() => document.querySelector('#loader').hidden, null, { polling: 100 })
    await tab.evaluate((driving) => {
      nextFrame(0)
      if (!driving) document.querySelector('#watch').click()
    }, cockpit)
    if (cockpit) await tab.keyboard.down('w')
    const telemetry = []
    let impact = cockpit ? Infinity : -1
    for (let i = 0; i < frames; i++) {
      // A short lane change and recovery show the fixed sight line while
      // the steering wheel moves. Both inputs go through the live controls.
      if (cockpit) {
        if (i === 90) await tab.keyboard.down('a')
        if (i === 102) await tab.keyboard.up('a')
        if (i === 135) await tab.keyboard.down('d')
        if (i === 147) await tab.keyboard.up('d')
      }
      const [jpg, hits, rpm] = await tab.evaluate((d) => window.nextFrame(d), cockpit || i ? 1000 / rate : 0)
      if (cockpit && hits) throw Error('Unexpected contact during the lane change')
      telemetry.push(rpm)
      if (cockpit && i % 150 === 0) console.log('Frame', i, 'RPM', rpm)
      if (hits && impact < 0) impact = i / rate
      if (jpg.length < 65000) throw new Error('Unexpectedly empty frame ' + i)
      if (!encoder.stdin.write(Buffer.from(jpg, 'base64'))) await once(encoder.stdin, 'drain')
    }
    encoder.stdin.end()
    if ((await done)[0] !== 0 || impact < 0) throw new Error('Failed to encode the collision')
    if (cockpit && Math.max(...telemetry) < 7400) throw Error('The run did not reach the shift lights')
    mix(impact, telemetry)
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      path.join(temp, 'film.mp4'),
      '-f',
      's16le',
      '-ac',
      '2',
      '-ar',
      '48000',
      '-i',
      path.join(temp, 'mix.raw'),
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      '-shortest',
      path.join(out, cockpit ? '上海车手视角.mp4' : 'APEX-27.mp4'),
    ])
    console.log(frames, 'samples', cockpit ? 'Shanghai cockpit' : 'contact at ' + impact + ' seconds')
  } finally {
    if (!encoder.stdin.writableEnded) encoder.stdin.end()
    await chrome.close()
    await done
    fs.rmSync(temp, { force: true, recursive: true })
  }
}
record().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
