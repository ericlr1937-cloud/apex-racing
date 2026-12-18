// Reuse the film's trajectories for the motor score and check the entire
// field, including cars outside the shot. Run without arguments for QA.
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const { outputFiles } = await build({
  stdin: {
    contents: "export * from './race'; export * from './track'; export * from './replay-timing'; export * from './chasing-light-race'; export * from './launch'",
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  format: 'esm', bundle: true, write: false,
})
const sim = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
sim.selectShanghai(await readFile(new URL('../../output/stock-car/assets/Shanghai.csv', import.meta.url), 'utf8'))
const { field, blocking, point, course, engine, reaction } = sim
const score = process.argv.includes('--score')
const hz = 96
const cues = { hz, bite: 5.5 + reaction(0), runs: [] }
assert.equal(field.length, 20)

// Oriented rectangles of 6 x 2.2 m using the same steering samples as move().
function pose(i, t, dusk) {
  const { s, d } = blocking(t, i, dusk)
  const bend = course(s)
  assert(d > -bend.left + 1.1 && d < bend.right - 1.1)
  function at(dt) {
    const p = blocking(t + dt, i, dusk)
    return point(p.s, p.d)
  }
  const f = at(.155).sub(at(-.155))
  f.y = 0
  const span = f.length()
  if (span > .3) f.normalize()
  else f.set(-Math.sin(bend.heading), 0, -Math.cos(bend.heading))
  const r = f.clone().set(-f.z, 0, f.x)
  const extent = u => 3 * Math.abs(u.dot(f)) + 1.1 * Math.abs(u.dot(r))
  return { s, pos: point(s, d), speed: span / .31, f, r, extent }
}

for (const [start, end] of [[0, 14.25], [52.5, 65.5], [65.5, 72]]) {
  const dusk = start === 65.5
  const notes = field.map(() => [])
  const state = field.map(() => ({ gear: -1, change: -1, v: 0, down: false }))
  let clearance = Infinity, checks = 0
  for (let k = start * hz; k < end * hz; k++) {
    const t = k / hz
    const cars = field.map((_, i) => pose(i, t, dusk))
    for (const [i, a] of cars.entries()) {
      for (let j = 0; j < i; j++) {
        const b = cars[j], delta = a.pos.clone().sub(b.pos)
        const gap = Math.max(...[a.f, a.r, b.f, b.r].map(u => Math.abs(u.dot(delta)) - a.extent(u) - b.extent(u)))
        assert(gap > 0, 'Car overlap at ' + t + 's, grid ' + i + ' and ' + j)
        clearance = Math.min(clearance, gap)
        checks++
      }
      if (!score || i >= 6) continue
      const p = state[i]
      // Keep the gear engaged as the wheel shot enters slow motion.
      const slow = start === 0 && t > 11.56
      const v = slow ? p.v : a.speed
      const { gear, rpm, load } = engine(t - 5.5, i, v, p.gear)
      if (p.gear >= 0 && gear !== p.gear) {
        p.change = t
        p.down = gear < p.gear
      }
      const dt = t - p.change
      const torque = p.down ? 1 + .26 * Math.exp(-dt * 16) : .24 + .76 * Math.min(1, dt / .082)
      const lift = 1 - .45 * Math.max(0, Math.min(1, (p.v - v) * hz / 19))
      const pitch = slow ? .65 + .35 * a.speed / v : 1
      notes[i].push([Math.round(rpm * pitch + (p.down ? 625 * Math.exp(-dt * 21) : 0)), Math.round(load * torque * lift * 1000)])
      p.gear = gear
      p.v = v
    }
  }
  if (score) cues.runs.push({ start, end, notes: notes.slice(0, 6) })
  else console.log({ start, end, checks, clearance, cars: field.length })
}
if (score) console.log(JSON.stringify(cues))
