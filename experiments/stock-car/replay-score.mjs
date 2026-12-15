// Offline engine controls, sampled from exactly the same path as the renderer.
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const bundle = await build({
  stdin: {
    contents: `export * from './race'; export * from './replay-timing'; export * from './replay-path';
               export * from './replay-shots'; export * from './launch'`,
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  format: 'esm', bundle: true, write: false,
})
const sim = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
sim.selectShanghai(await readFile(new URL('../../output/stock-car/assets/Shanghai.csv', import.meta.url), 'utf8'))
const { montage, stripe, field, reaction, engine, sample, roadDistance, course, finish } = sim
const lines = sim.passingLines()
function pos(car, time) {
  const s = roadDistance(sample(car, time).travel)
  const d = lines(car, time, s)
  const p = course(s + finish)
  return [p.x + d * Math.cos(p.heading), p.z - d * Math.sin(p.heading)]
}
const release = -montage(0).time / 1000
const wheel = montage(stripe - 1).start
const jump = montage(wheel).time
assert.equal(montage(stripe).time, field[0].end)
assert.equal(montage(release).time, 0)
assert.equal(montage(release).start, montage(release + .7).start)
assert(montage(release).view.signal && montage(24).view.onboard)
assert.equal(wheel, 40.5)
assert(montage(wheel).view.portrait)
const hz = 100
const timeline = Array.from({ length: 48 * hz + 1 }, (_, i) => {
  const t = i / hz, cut = montage(t)
  if (t < wheel) assert(Math.abs(cut.time - (t - release) * 1000) < 1e-6)
  return cut.time
})
const notes = field.slice(0, 19).map((car, grid) => {
  let last = -1, shift = -1, down = false, speed = 0
  return timeline.slice(0, (grid === 0 ? 48 : grid < 6 ? 41 : 24) * hz + 1).map((ms, i) => {
    const a = pos(car, ms - 155), b = pos(car, ms + 155)
    const v = Math.hypot(a[0] - b[0], a[1] - b[1]) / .31
    if (ms === jump) { last = -1; speed = v; shift = -1 }
    const { rpm, gear, load } = engine(ms / 1000, grid, v, last)
    if (last >= 0 && last !== gear) { shift = i; down = gear < last }
    const dt = shift < 0 ? 1 : (i - shift) / hz
    const lift = Math.max(0, Math.min(1, (speed - v) * hz / 19))
    const torque = down ? 1 + .26 * Math.exp(-dt * 16) : .25 + .75 * Math.min(1, dt / .085)
    speed = v
    last = gear
    return [Math.round(rpm + (down ? 510 * Math.exp(-dt * 21) : 0)), Math.round(1000 * load * torque * (1 - .42 * lift)), Math.round(v * 10)]
  })
})
console.log(JSON.stringify({ hz, release, bite: release + reaction(0), stripe, wheel, notes }))
