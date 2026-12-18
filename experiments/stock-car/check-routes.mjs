// Run from the repo or the source bundle with node experiments/stock-car/check-routes.mjs
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const modules = await build({
  stdin: {
    contents: "export * from './race'; export * from './tracks'",
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  write: false,
  bundle: true,
  format: 'esm',
})
const sim = await import(
  'data:text/javascript;base64,' + Buffer.from(modules.outputFiles[0].contents).toString('base64')
)
const { course, Race, tracks } = sim
// TUMFTM/racetrack-database at e59595d1f3573b30d1ded6a08984935b957688e0,
// tracks/*.csv, plus the original APEX control points in Quays.csv.
const digests = {
  // Original APEX layout, independent of the fourteen upstream CSV files.
  quays: '25c2ceb2032c7ab724523f886d1eb358cde6f52144f5af84512a2c18626ee2da',
  austin: '60d46180320177ba49bec61bad390872039222dbab225fe12781ca662becda55',
  saopaulo: '7383caa2b7af9af6c321aa5442cc5b47b6cfe1a56f70b56f3216ba1a3c015a04',
  melbourne: 'f9ea4395a25dc4189d8b8c692ce9656682de62ad7b784dfd7c024ac8d4f245e9',
  sakhir: 'bc3c23da42f9474dbf5700341037bb45521acaa2ad1389bd0a48540fe179ee7a',
  sepang: '89ee026fd439e9b41311fc742b44efb120c3c1148f55e5963b38b62971352eaf',
  mexicocity: 'fc16f83e3e81308a47b8726439f0ff3bb7ce7593f0fdcea053d61e47a14c89f3',
  ims: '4254dc23f263bbe6c85c67e48d9a466e4f710da03f1370dff3fdc378de705471',
  shanghai: '3bef7580e6ec9f8e2daac23445c4c81ae23e13aa6b92e4204281e143eabee277',
  monza: '4b5993986e67950df1b89efa03a4df02127f07b7213985917f0bad27ad3d48b6',
  silverstone: '27c51454e81780a75c353d3e6c9f73dbbcd1e82139782e95bd722ade19736e39',
  spa: '952673dfa772427be8a9013b8c1cb5ff5935f85c0c21d2a223adb04c6d640c8a',
  catalunya: '8d6dc9d50e98bdecd818cb880a4b12bb5cec25d699a6b774e0b593c0f8a9da5e',
  spielberg: '277b2854c4323021b10b6b63ebfe6a6cc971f494c0728202e910d67d7d65dc8c',
  hockenheim: '5eb6b7d8ff7b9fc905b38caed9a65d8e76e4bd7af5af9ba82aecdf4a6e0eacc5',
}
assert.equal(new Set(tracks.map((t) => t.id)).size, tracks.length)
assert.deepEqual(tracks.map((t) => t.id).sort(), [...Object.keys(digests), 'oval'].sort())

function cap(c, side) {
  const wall = sim.wallAt(c, side)
  const edge = side > 0 ? c.right : c.left
  const d = side * (wall + 0.0875 * (wall - edge)) * Math.cos(c.bank)
  return { x: c.x + d * Math.cos(c.heading), z: c.z - d * Math.sin(c.heading) }
}

// Check the plan view at the actual mesh resolution, including the outer
// edges of the steel caps. A simple centreline can still have folded rails.
function checkStrips(id) {
  const steps = Math.ceil(sim.lap / 1.35)
  const sections = Array.from({ length: steps }, (_, i) => {
    const c = course((i * sim.lap) / steps)
    return [cap(c, -1), c, cap(c, 1)]
  })
  const cross = (a, b, p) => (b.x - a.x) * (p.z - a.z) - (p.x - a.x) * (b.z - a.z)
  const segments = []
  for (let i = 0; i < steps; i++) {
    const a = sections[i],
      b = sections[(i + 1) % steps]
    for (let j = 0; j < 3; j++) {
      if (j < 2) {
        assert(
          cross(a[j], a[j + 1], b[j]) < 0 && cross(a[j + 1], b[j + 1], b[j]) < 0,
          id + ' reversed triangle in section ' + i
        )
      }
      const p = a[j],
        q = b[j]
      segments.push({ p, q, start: Math.min(p.x, q.x), end: Math.max(p.x, q.x) })
    }
  }
  segments.sort((a, b) => a.start - b.start)
  for (let i = 0; i < segments.length; i++) {
    const { p, q, end } = segments[i]
    for (let j = i + 1; j < segments.length && segments[j].start <= end; j++) {
      const { p: r, q: s } = segments[j]
      if (
        p === s ||
        q === r ||
        Math.min(p.z, q.z) > Math.max(r.z, s.z) ||
        Math.max(p.z, q.z) < Math.min(r.z, s.z)
      )
        continue
      assert(
        cross(p, q, r) * cross(p, q, s) > 0 || cross(r, s, p) * cross(r, s, q) > 0,
        id + ' crossed segments'
      )
    }
  }
}

// A position-continuous road can still alternate between going straight and
// snapping into a turn. Probe the sparse Harbour Drive layout at 120 km/h.
function checkHarbourTurns() {
  const hz = 60
  const step = 120 / 3.6 / hz
  const rate = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle)) * hz * 180 / Math.PI
  let peakChange = 0
  for (let s = 0; s < sim.lap; s += step) {
    const heading = course(s).heading
    const before = rate(heading - course(s - step).heading)
    const after = rate(course(s + step).heading - heading)
    peakChange = Math.max(peakChange, Math.abs(after - before))
  }
  assert(peakChange < 1, 'Harbour Drive yaw rate jumped by ' + peakChange + ' deg/s in one frame')
}

const results = []
for (const { id, file } of tracks) {
  const csv = file ? await readFile(new URL('../../output/stock-car/' + file, import.meta.url), 'utf8') : ''
  if (file) assert.equal(createHash('sha256').update(csv).digest('hex'), digests[id])
  sim.setRoute(id, csv)
  if (id === 'quays') checkHarbourTurns()
  assert.equal(sim.trackId, id)
  assert.equal(sim.isRoadCourse, id !== 'oval')
  const spawn = course(100)
  assert(Math.hypot(spawn.x, spawn.z, spawn.heading) < 1e-6)
  assert(course(112).right > 3.85)
  let narrowest = Infinity,
    margin = Infinity
  for (let s = 0; s < sim.lap; s += 0.5) {
    const a = course(s),
      b = course(s + sim.lap),
      next = course(s + 0.5)
    assert(
      Math.hypot(
        a.x - b.x,
        a.z - b.z,
        Math.sin(a.heading - b.heading),
        a.leftWall - b.leftWall,
        a.rightWall - b.rightWall,
        a.limit - b.limit
      ) < 1e-6
    )
    assert(Math.hypot(next.x - a.x, next.z - a.z) < 0.52 && Math.cos(a.heading - next.heading) > 0.99)
    assert(Math.min(a.left, a.right) > 3 && a.limit > 6 && Number.isFinite(a.limit))
    narrowest = Math.min(narrowest, a.left + a.right)
    margin = Math.min(margin, a.leftWall - a.left, a.rightWall - a.right)
    for (const side of [-1, 1]) {
      const p = cap(a, side),
        q = cap(next, side)
      assert(
        (p.x - q.x) * Math.sin(a.heading) + (p.z - q.z) * Math.cos(a.heading) > 0,
        id + ' rail folds at ' + s
      )
    }
  }
  assert(margin >= (file ? 0.44 : 0))
  checkStrips(id)
  const times = []
  const gas = new Set(['gas'])
  for (const model of [sim.gt, sim.turbo]) {
    sim.setChassis(model)
    const demo = new Race('demo')
    for (let i = 0; i < 684; i++) demo.advance(1 / 120, gas)
    assert(demo.finished && demo.hits === 1, id + ' demo')
    const race = new Race('manual')
    for (let i = 0; i < 270 * 120 && race.lapNumber < 2; i++) race.advance(1 / 120, gas)
    assert(race.bestLap > 0 && race.timing.lastLap === race.bestLap)
    // Only the flat routes have corner braking assistance. The oval allows
    // contact under uninterrupted throttle, as in the original lap test.
    if (file) assert.equal(race.hits, 0, id + ' assisted lap')
    times.push(race.bestLap.toFixed(2))
  }
  results.push({
    id,
    metres: sim.lap.toFixed(2),
    minWidth: narrowest.toFixed(2),
    minVerge: margin.toFixed(2),
    gtSeconds: times[0],
    turboSeconds: times[1],
  })
}
console.table(results)
