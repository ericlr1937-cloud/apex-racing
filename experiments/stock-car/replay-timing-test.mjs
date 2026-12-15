import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const base = fileURLToPath(new URL('.', import.meta.url))
const { outputFiles } = await build({
  stdin: {
    contents: "export * from './race'; export * from './replay-timing'; export * from './replay-clock'; export * from './replay-path'; export * from './launch'; export * from './replay-shots'",
    resolveDir: base,
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const sim = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
sim.selectShanghai(
  await readFile(new URL('../../output/stock-car/assets/Shanghai.csv', import.meta.url), 'utf8'),
)
const { sample, passingLines, field, endTime, results, lap } = sim
const lateral = passingLines()
assert.deepEqual(
  results.filter((c) => c.position > 0).map((c) => c.number),
  [81, 4, 63, 1, 31, 12, 23, 87, 18, 55, 6, 30, 7, 5, 27, 22],
)
assert.deepEqual(
  results.filter((c) => c.position === -1).map((c) => c.number),
  [44, 16, 10],
)
assert.equal(field[0].end, 5455026)
// Frame-level continuity around lights out, the pass and the finish.
for (const car of field.slice(0,19)) {
  const wait = sim.reaction(car.grid) * 1000
  assert.equal(sample(car, wait - 1).travel, sample(car, -500).travel)
  assert.ok(sample(car, wait + 120).travel > sample(car, 0).travel)
}
const launch = sim.montage(16)
assert.equal(launch.time, 0)
assert.ok(launch.view.signal && launch.start === sim.montage(15.1).start && launch.start === sim.montage(16.9).start)
for (let i = 0; i < 40.5 * 24; i++) assert.ok(Math.abs(sim.montage(i / 24).time - (i / 24 - 16)*1000) < 1e-6)
assert.deepEqual(field.slice(0,3).sort((a,b) => sample(b,23800).travel - sample(a,23800).travel).map(c=>c.number), [81,4,63])
const gap = t => sample(field[5],t).travel - sample(field[3],t).travel
assert.ok(gap(16000) < -4 && Math.abs(gap(20000)) < 1 && gap(23200) > 5.6)
assert.equal(sim.montage(sim.stripe).time, field[0].end)
assert.equal(sim.engine(8, 0, 77.1, 5).gear, 6)
assert.equal(sim.engine(8, 0, 76.9, 6).gear, 6)
assert.equal(sim.engine(8, 0, 66, 6).gear, 5)

// Estimate lateral acceleration from 125 ms chords of the rendered path.
// This bounds sharp lateral kinks during side-by-side turns, not tyre grip.
for (const car of field.slice(0,6)) {
  const pos = t => {
    const s = sim.roadDistance(sample(car,t).travel)
    const p = sim.course(s + sim.finish), d = lateral(car,t,s)
    return { x: p.x + d*Math.cos(p.heading), z: p.z - d*Math.sin(p.heading) }
  }
  let peak = 0
  for (let t = 7000; t <= 24400; t += 20) {
    const a = pos(t-125), b = pos(t), c = pos(t+125)
    const dx = b.x-a.x, dz = b.z-a.z, ex = c.x-b.x, ez = c.z-b.z
    const yaw = Math.atan2(ex*dz - dx*ez, dx*ex + dz*ez) * 8
    const speed = Math.hypot(dx+ex, dz+ez) * 4
    peak = Math.max(peak, speed * Math.abs(yaw) / 9.81)
  }
  console.log('First complex', car.number, peak.toFixed(2), 'g')
  assert.ok(peak < 5.8)
}
assert.equal(endTime, 5536173)
assert.equal(field.flatMap((c) => c.sectors).length, 1065)
assert.equal(
  field.reduce((total, c) => total + c.stops.size, 0),
  25,
)
assert.equal(results[12].penalty, 10000)
const dt = 1000 / 60
const clock = new sim.RaceClock()
assert.equal(clock.step(0), 0)
const hitch = clock.step(80)
assert.ok(hitch > 0 && hitch < 30)
let elapsed = hitch
for (let i = 0; i < 40; i++) elapsed += clock.step(dt)
assert.ok(Math.abs(elapsed - 80 - 40 * dt) < 0.001)
clock.step(800)
clock.reset()
assert.equal(clock.step(dt), dt)
function change(c, time) {
  const here = sample(c, time).travel
  return Math.abs(sample(c, time + dt).travel + sample(c, time - dt).travel - 2 * here) * 60
}
let worst = 0
for (let t = dt; t < field[0].starts[1] - dt; t += dt) worst = Math.max(worst, change(field[0], t))
assert.ok(worst < 1, 'Check interpolation between 200 ms samples')
let boundary = 0
for (const c of field) {
  assert.equal(sample(c, -1000).n, 0)
  for (const [n, t] of c.starts.entries()) {
    if (!n) continue
    assert.equal(sample(c, t - 1).n, n - 1)
    assert.equal(sample(c, t).n, n)
    assert.ok(Math.abs(sample(c, t).travel - lap * n) < 0.0001)
    const [, b, cc] = c.sectors[n - 1]
    const origin = lap * (n - 1)
    for (const [at, distance] of [[t-cc-b, 1430], [t-cc, 2999]]) {
      const metres = sample(c, at).travel
      assert.ok(Math.abs(metres - origin - distance) < .0001)
      assert.ok(Math.abs(sim.roadDistance(metres) - origin - distance) < .1)
    }
    boundary = Math.max(boundary, change(c, t - cc), change(c, t - cc - b))
    if (t !== c.end || c.position !== 0) boundary = Math.max(boundary, change(c, t))
    if (c.stops.has(n)) {
      assert.equal(sample(c, t).pit, 1)
      const stop = c.stops.get(n)
      const at = t + 2400 + (c.grid % 10) * 1000
      assert.equal(sample(c, at).travel, sample(c, at + stop.service).travel)
      boundary = Math.max(boundary, change(c, t + stop.lane - 1600))
    }
  }
  assert.equal(sample(c, c.end).retired, c.number === 14)
  assert.equal(sample(c, c.end).done, true)
}
assert.ok(boundary < 0.5, 'Abrupt speed change at a timing boundary or pit exit')
// Compare the old centreline and the actual new driven line over T16 using
// the same clock and 125 ms chords. These are motion checks, not telemetry.
function corner(driven) {
  const pt = (t) => {
    const travel = sample(field[0], t).travel
    const s = driven ? sim.roadDistance(travel) : travel
    const d = driven ? lateral(field[0], t, s) : 0
    const c = sim.course(sim.finish + s)
    return { x: c.x + d * Math.cos(c.heading), z: c.z - d * Math.sin(c.heading) }
  }
  let peak = 0, low = Infinity
  for (let t = 93350; t < 95150; t += 25) {
    const a = pt(t - 125), b = pt(t), c = pt(t + 125)
    const dx = b.x - a.x, dz = b.z - a.z, x = c.x - b.x, z = c.z - b.z
    peak = Math.max(peak, Math.abs(Math.atan2(x * dz - z * dx, dx * x + dz * z)) * 8 * 180 / Math.PI)
    low = Math.min(low, Math.hypot(c.x - a.x, c.z - a.z) * 14.4)
  }
  return { peak, low }
}
const before = corner(false), after = corner(true)
console.log('T16 peak direction change (deg/s) and lowest speed (km/h)', { before, after })
assert.ok(after.peak < 80 && after.low > 160)
assert.ok(lateral(field[0], 8900) < -3 && lateral(field[0], 11000) > 1)
assert.ok(lateral(field[0], 92900) > 3 && lateral(field[0], 94080) < -2 && lateral(field[0], 95500) > 3)
for (let i = 1; i <= Math.ceil(lap); i++) {
  assert.ok(sim.roadDistance(i) > sim.roadDistance(i - 1))
}
assert.ok(Math.abs(sim.roadDistance(lap) - lap) < 1e-5)
console.log(
  '60 Hz peak change in speed, m/s: leader lap one',
  worst.toFixed(3),
  'at timing and pit boundaries',
  boundary.toFixed(3),
)
// Test close passes in road coordinates, including backmarkers. This is an
// interpolation guard, not a claim about exact contact between 3D meshes.
let closest = Infinity
for (let t = 0; t <= endTime; t += 125) {
  const frames = field.map((c) => sample(c, t)).filter((f) => !f.retired && t <= f.c.end + 6500)
  for (const [i, f] of frames.entries()) {
    const y = lateral(f.c, t)
    assert.ok(Number.isFinite(f.travel + y))
    assert.ok(sample(f.c, t + 100).travel >= f.travel - 0.0001)
    for (let j = 0; j < i; j++) {
      const other = frames[j],
        gap = Math.abs(other.travel - f.travel) % lap
      if (Math.min(gap, lap - gap) < 5.6) closest = Math.min(closest, Math.abs(y - lateral(other.c, t)))
    }
  }
}
assert.ok(closest > 2.1)
console.log(
  '20 entries, 1065 crossings, 25 stops. Closest lateral spacing in 125 ms samples:',
  closest.toFixed(3),
  'm',
)
