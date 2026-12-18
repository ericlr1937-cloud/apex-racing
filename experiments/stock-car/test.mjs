// Exercise the same 120 Hz simulation that ships in the browser.
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
const path = (p) => fileURLToPath(new URL(p, import.meta.url))
const result = await build({ entryPoints: [path('race.ts')], write: false, bundle: true, format: 'esm' })
const simulation = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64')
)
const { Race, course, lap, width, straight, finish } = simulation
const tick = 1 / 120
function run(r, seconds, ...keys) {
  const controls = new Set(keys)
  for (let i = 0; i < Math.round(seconds / tick); i++) r.advance(tick, controls)
}
const ready = new Race('manual')
const before = [ready.player.s, ready.player.d, ready.other.s]
ready.steerOnGrid(0.1, new Set(['right']))
assert(ready.player.steer > 0.1 && ready.player.rack > 0)
assert.deepEqual([ready.player.s, ready.player.d, ready.other.s], before)
assert.equal(ready.time, 0)
ready.steerOnGrid(1, new Set())
assert(Math.abs(ready.player.steer) < 1e-5)
const graphics = await build({ entryPoints: [path('quality.ts')], bundle: true, write: false, format: 'esm' })
const { Resolution } = await import(
  'data:text/javascript;base64,' + Buffer.from(graphics.outputFiles[0].contents).toString('base64')
)
const resolution = new Resolution()
resolution.reset()
for (let i = 0; i < 180; i++) resolution.sample(i === 81 ? 1 : 1 / 60)
assert.equal(resolution.scale, 1)
for (let i = 0; i < 36; i++) resolution.sample(0.3)
assert.equal(resolution.scale, 0.7)
for (let i = 0; i < 1850; i++) resolution.sample(1 / 60)
assert.equal(resolution.scale, 1)
const parked = new Race('garage')
run(parked, 1, 'left')
assert(parked.player.steer < -0.36)
assert.equal(parked.player.v, 0)
run(parked, 1)
assert(Math.abs(parked.player.steer) < 0.001)
// A tap should be progressive and less sensitive at very high speed.
function laneChange(speed, duration, ...keys) {
  const r = new Race('manual')
  r.player.v = speed
  r.other.s = 290
  run(r, duration, 'right', ...keys)
  return r
}
const slowTap = laneChange(5, 0.25)
const normalTap = laneChange(25, 0.25)
const fastTap = laneChange(65, 0.25)
assert(slowTap.player.d < normalTap.player.d && fastTap.player.d < normalTap.player.d)
run(normalTap, 1)
assert(normalTap.player.d > 0.55 && normalTap.player.d < 1.1 && normalTap.player.side < 0.1)
const stop = laneChange(10, 1 / 3)
for (let i = 0; i < 240 && stop.player.v > 0; i++) {
  run(stop, tick, 'brake')
  assert(Math.abs(stop.player.side) <= stop.player.v)
}
assert.equal(stop.player.v, 0)
assert.equal(stop.player.side, 0)
const atRest = stop.player.d
run(stop, 1, 'left')
assert.equal(stop.player.d, atRest)
const trail = laneChange(25, 0.4, 'brake').player,
  coastTurn = laneChange(25, 0.4).player
assert(trail.pitch < coastTurn.pitch && trail.d < coastTurn.d && trail.scrub > 0.25)
console.log(
  '25 m/s steering tap and one second release:',
  normalTap.player.d.toFixed(3),
  'm. No creep at rest.',
)
const wall = new Race('manual')
run(wall, 3, 'gas', 'right')
assert(wall.hits > 0 && wall.player.damage > 0 && wall.player.d < width)
run(wall, 3, 'brake')
assert.equal(wall.player.v, 0)
// Isolate the impulse from tyre forces. v is the magnitude of the planar
// velocity, so both components must be recovered before testing momentum.
const along = (c) => Math.sqrt(Math.max(0, c.v ** 2 - c.side ** 2))
for (const separation of [0, 2.5, -2.5]) {
  const pair = new Race('manual')
  const a = simulation.car(100, 0, 24)
  const b = simulation.car(100 + separation, 1.92, 24)
  a.side = 8
  const momentum = along(a) + along(b)
  const energy = a.v ** 2 + b.v ** 2
  pair.contact(a, b)
  assert.equal(pair.events.length, 2)
  assert(Math.abs(along(a) + along(b) - momentum) < 1e-9)
  assert(Math.abs(a.side + b.side - 8) < 1e-9)
  assert.equal(Math.sign(a.yawRate), Math.sign(separation))
  assert(a.v ** 2 + b.v ** 2 + 2.25 * (a.yawRate ** 2 + b.yawRate ** 2) < energy)
}
for (const side of [-1, 1]) {
  const r = new Race('manual')
  const c = simulation.car(100, width * side, 30)
  c.side = side * 5
  r.walls(c)
  assert(c.side * side < 0 && Math.abs(c.side) < 2)
  assert(c.v < 30 && c.v > 25 && Math.abs(c.d) <= width - 0.97)
}
const demo = new Race('demo')
for (let i = 1; i < 160; i++) demo.advance(tick, new Set())
assert.equal(demo.hits, 0)
demo.advance(tick, new Set())
assert.equal(demo.events.length, 2)
assert(demo.slow && demo.player.damage > 0 && demo.other.damage > 0)
assert(demo.events[0].side * demo.events[1].side < 0)
assert(demo.events[0].force > 4)
run(demo, 4.5)
assert.equal(demo.hits, 1)
assert(demo.finished)
const free = new Race('manual')
free.player.v = 29
free.other.v = 29
free.other.s = free.player.s
run(free, 1)
assert.equal(free.hits, 0)
const around = new Race('manual')
around.player.s = lap - 1
around.other.s = 3.65
around.other.d = around.player.d
around.player.v = 28
around.other.v = 22
const momentum = around.player.v + around.other.v
run(around, tick)
assert.equal(around.hits, 1)
assert(Math.abs(around.player.v + around.other.v - momentum) < 0.15)
for (let s = 0; s <= lap; s += 0.5) {
  const f = course(s),
    g = course(s + 0.5)
  assert(Math.hypot(f.x - g.x, f.z - g.z) < 0.501 && Math.abs(f.bank - g.bank) < 0.003)
}
const mounts = await build({ entryPoints: [path('pose.ts')], write: false, bundle: true, format: 'esm' })
const { carCamera, samplePose, setCarPose, setRoadPose } = await import(
  'data:text/javascript;base64,' + Buffer.from(mounts.outputFiles[0].contents).toString('base64')
)
// A 90 Hz display alternates one and two 120 Hz physics ticks per frame.
// At constant speed every displayed step should still cover the same distance.
{
  const target = simulation.car(0, 0, 0)
  let last = lap - 1
  for (let i = 1; i <= 90; i++) {
    const ticks = i * 120 / 90
    const s = lap - 1 + Math.floor(ticks) * 0.25
    const a = Object.freeze({ ...simulation.car(s, 0, 30), spin: 0.1 - Math.PI * 2 })
    const b = Object.freeze({ ...simulation.car(s + 0.25, 1, 30), spin: -0.1 })
    const alpha = ticks - Math.floor(ticks)
    const shown = samplePose(a, b, alpha, target)
    assert.equal(shown, target)
    assert(Math.abs(shown.s - last - 30 / 90) < 1e-9)
    assert(Math.abs(shown.spin - a.spin + 0.2 * alpha) < 1e-9)
    assert.equal(shown.d, alpha)
    last = shown.s
  }
}
const root = new T.Group()
const camera = new T.PerspectiveCamera(31, 16 / 9, 0.055, 1000)
const offset = new T.Vector3(0, 0.55, -2.38)
const rotation = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.018)
const inverse = new T.Quaternion()
const local = new T.Vector3()
const relative = new T.Quaternion()
function checkMount(state) {
  setCarPose(root, state)
  carCamera(camera, root, '保险杠')
  inverse.copy(root.quaternion).invert()
  local.copy(camera.position).sub(root.position).applyQuaternion(inverse)
  relative.copy(inverse).multiply(camera.quaternion)
  assert(local.distanceTo(offset) < 1e-10)
  assert(1 - Math.abs(relative.dot(rotation)) < 1e-12)
  assert.equal(camera.fov, 58)
}
// A/D and lateral slip must never rotate the cockpit, mirrors or other manual
// cameras at a given road station. The external car may still face sideways.
for (const s of [100, straight + 80, lap - 20]) {
  for (const side of [-1, 1]) {
    // At a bank transition the road grade itself depends on the lane.
    const state = simulation.car(s, 2 * side, 12)
    setRoadPose(root, state)
    const base = root.quaternion.clone()
    state.yaw = 0.48 * side
    state.steer = 0.35 * side
    state.side = 5 * side
    setRoadPose(root, state)
    assert(root.quaternion.angleTo(base) < 1e-6)
    for (const name of ['保险杠', '跟车', '引擎盖', '回望']) {
      carCamera(camera, root, name)
      const q = camera.quaternion.clone()
      setRoadPose(root, { ...state, yaw: -state.yaw, steer: -state.steer, v: 65 })
      carCamera(camera, root, name)
      assert(q.angleTo(camera.quaternion) < 1e-6)
    }
    setCarPose(root, state)
    assert(Math.abs(root.quaternion.angleTo(base) - 0.48) < 1e-6)
  }
}
assert.equal(Math.round((course(straight + 100).bank * 180) / Math.PI), 15)
assert(course(straight + 10).bendRadius > course(straight + 100).bendRadius)
const timed = new Race('manual')
const gas = new Set(['gas']),
  coast = new Set()
const gears = new Set()
for (let i = 0; i < 120 * 70 && timed.lapNumber < 3; i++) {
  timed.advance(tick, timed.player.v < 44 ? gas : coast)
  checkMount(timed.player)
  gears.add(timed.gear)
  assert(timed.rpm >= 1100 && timed.rpm <= 8000)
  if (timed.player.s < finish) assert.equal(timed.lapTime, 0)
  if (timed.lapNumber < 2) assert.equal(timed.bestLap, 0)
}
assert.equal(timed.lapNumber, 3)
assert.equal(timed.hits, 0)
assert(timed.lapTime < tick && Math.abs(timed.bestLap - lap / 44) < 0.1)
assert.deepEqual([...gears], [1, 2, 3, 4])
const bump = new Race('manual')
bump.other.d = 0
bump.other.s = bump.player.s + 4.77
bump.player.v = 40
run(bump, tick)
assert.equal(bump.hits, 1)
checkMount(bump.player)
assert(bump.other.s - bump.player.s - 2.233 > Math.abs(offset.z) + camera.near)
const slide = new Race('manual')
for (let i = 0; i < 120 * 26; i++) {
  slide.advance(tick, i < 360 ? new Set(['right', 'gas']) : gas)
  checkMount(slide.player)
}
assert(slide.player.damage > 0)
assert.equal(slide.gear, 6)
run(slide, 7, 'brake')
assert.equal(slide.gear, 1)
assert.equal(slide.rpm, 1100)
console.log(
  'Rigid bumper verified in bends and on impact. Two timed laps, fastest:',
  timed.bestLap.toFixed(3),
)
const glb = await readFile(path('../../output/stock-car/XZ-27.glb'))
assert.equal(glb.toString('ascii', 0, 4), 'glTF')
assert.equal(glb.readUInt32LE(8), glb.length)
const meta = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
assert(meta.images.every((image) => !image.uri && Number.isInteger(image.bufferView)))
const node = (name) => meta.nodes.find((n) => n.name === name)
for (const corner of ['FL', 'FR', 'RL', 'RR']) {
  const mount = node('Steer_' + corner)
  const names = mount.children.map((idx) => meta.nodes[idx].name)
  assert(names.includes('Wheel_' + corner) && names.includes('Brake_' + corner))
  const wheel = meta.meshes[node('Wheel_' + corner).mesh]
  const bottom = Math.min(...wheel.primitives.map((prim) => meta.accessors[prim.attributes.POSITION].min[1]))
  assert(Math.abs(mount.translation[1] + bottom) < 0.001)
}
assert(!node('XZ_body').rotation && !node('XZ_glass').rotation)
const rival = await readFile(path('../../output/stock-car/XZ-91.glb'))
const blue = JSON.parse(rival.toString('utf8', 20, 20 + rival.readUInt32LE(12)))
assert(blue.nodes.some((n) => n.name === 'XZ91') && blue.images.every((x) => !x.uri))
assert.deepEqual(blue.meshes, meta.meshes)
const tris = meta.nodes
  .filter((n) => Number.isInteger(n.mesh))
  .reduce(
    (total, n) =>
      total + meta.meshes[n.mesh].primitives.reduce((sum, p) => sum + meta.accessors[p.indices].count / 3, 0),
    0,
  )
console.log('Triangles in each source GLB:', tris)
console.log(
  'Steering, impact, braking, separation, wraparound, banking, embedded maps and wheel clearance passed.',
)

const shanghaiCSV = await readFile(path('../../output/stock-car/assets/Shanghai.csv'), 'utf8')
simulation.selectShanghai(shanghaiCSV)
const length = simulation.lap
console.log('Shanghai centreline', length)
assert.equal(length, 5451)
const profile = Array.from({ length }, (_, m) => course(finish + m))
const heights = profile.map(c => c.height)
assert(Math.abs(Math.max(...heights) - Math.min(...heights) - 7.4) < .001)
assert(Math.abs(heights.indexOf(Math.max(...heights)) - 747) < 2)
assert(heights[4350] === Math.min(...heights))
let distance3D = 0
for (const [i, a] of profile.entries()) {
  const b = profile[(i + 1) % length]
  distance3D += Math.hypot(b.x-a.x, b.z-a.z, b.height-a.height)
  assert(Math.abs(a.height - b.height) < .07)
}
assert(Math.abs(distance3D - length) < .1)
assert(profile[650].leftWall - profile[650].left > 25)
assert(profile[3145].rightWall - profile[3145].right > 20)
console.log('Shanghai 1 m chords, 3D length', distance3D, 'height range', Math.max(...heights)-Math.min(...heights))
assert(Math.hypot(course(100).x, course(100).z, course(100).heading) < 1e-8)
assert(course(finish + 590).bendRadius < 0)
let tightest = 100
for (let s = 0; s < length; s += 0.5) {
  const a = course(s),
    b = course(s + length),
    c = course(s + 0.5)
  tightest = Math.min(tightest, Math.abs(a.bendRadius))
  assert(Math.hypot(a.x - b.x, a.z - b.z, a.heading - b.heading) < 1e-6)
  assert(Math.hypot(a.x - c.x, a.z - c.z) < 0.52 && Math.cos(a.heading - c.heading) > 0.99)
  assert(a.left > 4 && a.right > 4 && a.limit >= 6)
  // A forward step on either barrier must also move forward in the track
  // frame. This catches the inside-wall reversal at the two tight hairpins.
  for (const side of [-1, 1]) {
    const d = side * simulation.wallAt(a, side)
    const next = side * simulation.wallAt(c, side)
    const dx = c.x + next * Math.cos(c.heading) - a.x - d * Math.cos(a.heading)
    const dz = c.z - next * Math.sin(c.heading) - a.z + d * Math.sin(a.heading)
    assert(-dx * Math.sin(a.heading) - dz * Math.cos(a.heading) > 0, 'Wall folds at ' + s)
  }
}
// The Shanghai runoff beyond the painted edge has lower grip and more drag.
const lane = new Race('manual'),
  verge = new Race('manual')
lane.player.v = verge.player.v = 25
verge.player.d = -course(100).left - 1
for (const r of [lane, verge]) run(r, 0.3, 'right')
assert(verge.player.v < lane.player.v && verge.player.side < lane.player.side)
assert.equal(verge.hits, 0)
const sh = new Race('manual')
let leftTurn = false,
  rightTurn = false,
  braking = 0
for (let i = 0; i < 120 * 210 && sh.lapNumber < 2; i++) {
  sh.advance(tick, gas)
  assert(Math.abs(sh.player.d) < 0.1 && Number.isFinite(sh.player.v))
  if (sh.player.braking) braking++
  leftTurn ||= sh.player.steer < -0.04
  rightTurn ||= sh.player.steer > 0.04
}
console.log('Shanghai', sh.bestLap, 's, contacts', sh.hits, 'tightest radius', tightest)
assert.equal(sh.hits, 0)
assert(sh.bestLap > 65 && braking && leftTurn && rightTurn)
assert.equal(sh.timing.lastLap, sh.bestLap)
assert(Number.isFinite(sh.timing.delta))
const contact = new Race('manual')
run(contact, 4, 'gas', 'left')
assert(contact.player.damage > 0 && contact.hits > 0)
const shanghaiDemo = new Race('demo')
run(shanghaiDemo, 5.7)
assert(shanghaiDemo.finished && shanghaiDemo.hits === 1)
console.log('Shanghai walls, timed lap, braking, both steering directions, wall and car contact passed.')

// Exercise the classic edition's real startup condition without changing Node globals.
function classicModule(bundle) {
  const marker = "const document={getElementById:id=>id==='data-classic'}, location={search:''};\n"
  return import('data:text/javascript;base64,' + Buffer.from(marker + bundle.outputFiles[0].text).toString('base64'))
}
const classic = await classicModule(result)
const classicPose = await classicModule(mounts)
assert(!simulation.isClassic && classic.isClassic)
const rolling = new classic.Race('manual')
rolling.player.v = 20
run(rolling, 0.5)
assert(Math.abs(rolling.player.spin + ((rolling.player.s - 100) / 0.3202) % (2 * Math.PI)) < 1e-9)
const slope = classic.car(300, 4, 25)
classicPose.setRoadPose(root, slope)
const rise = 4 * (classic.course(301.2503).bank - classic.course(298.9367).bank)
assert(Math.abs(root.rotation.x - Math.atan2(rise, 2.3136)) < 1e-10)
const pair = new classic.Race('manual')
const front = classic.car(104.38, 0, 20)
const back = classic.car(100, 0, 28)
pair.contact(back, front)
assert.equal(pair.events.length, 0)
front.s -= 0.02
pair.contact(back, front)
assert.equal(pair.events.length, 2)
assert(Math.abs(front.s - back.s - 4.3702) < 1e-8)
for (const name of ['保险杠', '回望']) {
  classicPose.setRoadPose(root, back)
  classicPose.carCamera(camera, root, name)
  assert(camera.position.distanceTo(root.position) > 2)
  assert(Math.abs(camera.position.z - root.position.z) + camera.near < 2.185)
}
for (const csv of [null, shanghaiCSV]) {
  if (csv) classic.selectShanghai(csv)
  const replay = new classic.Race('demo')
  run(replay, 5.7)
  assert(replay.finished && replay.hits === 1 && replay.player.damage > 0 && replay.other.damage > 0)
}
console.log('930 wheel rotation, bank sampling, bumper clearance and both collision demos passed.')
