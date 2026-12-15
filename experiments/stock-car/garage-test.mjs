import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
const resolve = (f) => fileURLToPath(new URL(f, import.meta.url))
const out = '../../output/stock-car/'
const { outputFiles } = await build({
  entryPoints: [resolve('race.ts')],
  bundle: true,
  format: 'esm',
  write: false,
})
const sim = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const html = await readFile(resolve(out + 'APEX.html'), 'utf8')
const { cars, tracks, paths, surfaces, candidates } = JSON.parse(
  html.match(/id="catalog">(.+?)<\/script>/)[1]
)
const statement = await readFile(resolve(out + '模型与环境素材声明.md'), 'utf8')
for (const c of [...cars, ...candidates]) {
  assert(c.author && c.license && statement.includes(c.name) && statement.includes(c.author))
  assert(c.license === 'Original' || (c.source.startsWith('https://') && statement.includes(c.source)))
}
for (const c of candidates) assert(!c.file && !cars.some((item) => item.source === c.source))
const closeup = await readFile(resolve(out + paths.portrait))
assert(closeup.length < 6e6)
const mc = JSON.parse(closeup.toString('utf8', 20, 20 + closeup.readUInt32LE(12)))
for (const name of ['shunqi', 'MCL39', mc.asset.extras.source]) {
  assert(surfaces.includes(name) && statement.includes(name) && mc.asset.copyright.includes(name))
}
assert(!candidates.some(c => c.source === mc.asset.extras.source))
assert(mc.images.every(i => i.bufferView !== undefined && !i.uri))
assert(mc.extensionsRequired.includes('EXT_meshopt_compression'))
const closeFaces = mc.meshes.flatMap(m => m.primitives).reduce((n,p) => n+mc.accessors[p.indices].count/3,0)
assert(closeFaces < 330000 && closeFaces > 150000)
for (const id of ['FL','FR','RL','RR']) {
  const pivot = mc.nodes.find(n => n.name === 'Steer_' + id)
  const tilt = mc.nodes[pivot.children[0]]
  const wheel = mc.nodes[tilt.children[0]]
  assert.equal(wheel.name,'Wheel_' + id)
  assert.equal(tilt.name,'Camber_' + id)
  const front = id.startsWith('F')
  assert(Math.abs(pivot.translation[2] - (front ? -1.56 : 2.008)) < .002)
  assert.equal(Math.sign(tilt.rotation[2]) || 0, front ? (id.endsWith('L') ? -1 : 1) : 0)
  const rubber = mc.meshes[wheel.mesh].primitives.find(p => mc.materials[p.material].name.endsWith('_tire'))
  const { min,max } = mc.accessors[rubber.attributes.POSITION]
  for (const axis of [1,2]) {
    assert(Math.abs(min[axis]+max[axis]) < .002 && Math.abs(max[axis]-.36) < .002)
  }
}
for (const part of ['rooftop-packaged-air-conditioning-unit', 'rooftop-vent-stacks']) {
  assert(surfaces.includes(part) && statement.includes(part))
}
const roof = await readFile(resolve(out + paths.pitKit))
assert.equal(roof.toString('ascii', 0, 4), 'glTF')
const kit = JSON.parse(roof.toString('utf8', 20, 20 + roof.readUInt32LE(12)))
assert.equal(kit.meshes.length, 1)
assert.equal(kit.meshes[0].primitives.length, 1)
assert.equal(kit.images?.length ?? 0, 0)
assert.equal(kit.nodes[0].name, 'Shanghai pit plant')
assert(kit.accessors[kit.meshes[0].primitives[0].indices].count <= 2600 * 3)
for (const preset of ['sunset', 'overcast']) {
  const name = paths[preset].split('/').pop().replace('_1k.hdr', '')
  assert(surfaces.includes(name) && statement.includes(name))
}
assert(!html.includes('id="data-930"'))
const gas = new Set(['gas'])
const coast = new Set()
for (const c of cars) assert.equal(c.colors.length, 16)
assert.equal((await readFile(resolve(out + paths.surveyIMS))).length, 576 * 1024 * 4)
const gearbox = new sim.Race('manual')
assert(!gearbox.shift(-1))
assert(gearbox.shift(1))
assert(!gearbox.automatic)
gearbox.player.v = 24
assert(!gearbox.shift(-1), 'Reject a downshift that would exceed the limiter')
assert.equal(gearbox.gear, 2)
gearbox.player.v = 12
assert(gearbox.shift(-1))
for (let step = 0; step < 480; step++) gearbox.advance(1 / 120, gas)
assert(gearbox.player.v < 18.2 && gearbox.gear === 1)
assert(gearbox.shiftCue, 'Manual first gear at the limiter should request an upshift')
const top = new sim.Race('manual')
top.gear = 6
top.rpm = 7990
assert(!top.shiftCue, 'Do not request a seventh gear')
gearbox.toggleGearbox()
for (let step = 0; step < 240; step++) gearbox.advance(1 / 120, gas)
assert(gearbox.player.v > 18 && gearbox.gear >= 2)
sim.setChassis(sim.turbo)
const classic = new sim.Race('manual')
classic.toggleGearbox()
for (let step = 0; step < 540; step++) classic.advance(1 / 120, gas)
assert(classic.gear === 1 && classic.shiftCue && classic.rpm >= 6400 && classic.rpm < 6750)
assert(classic.shift(1) && !classic.shiftCue && classic.rpm < 4300)
assert(classic.shift(1) && classic.shift(1))
assert.equal(classic.gear, 4)
classic.rpm = 6690
assert(!classic.shiftCue && !classic.shift(1), 'The 1975 Turbo has four forward gears')
const cruise = new sim.Race('manual')
cruise.player.v = 73
cruise.advance(1 / 120, gas)
for (let step = 0; step < 25; step++) cruise.advance(1 / 120, gas)
assert.equal(cruise.gear, 4)
assert(cruise.rpm <= cruise.redline && cruise.rpm > 6500)
let fails = 0
for (const venue of tracks) {
  sim.setRoute(venue.id, venue.file ? await readFile(resolve(out + paths[venue.id]), 'utf8') : '')
  assert.equal(venue.km, (sim.lap / 1000).toFixed(3))
  if (venue.id === 'ims') {
    const frames = Array.from({ length: 4023 }, (_, s) => sim.course(s))
    const height = frames.map((c) => c.height)
    const bank = frames.map((c) => c.bank)
    assert(Math.abs(Math.max(...height) - Math.min(...height) - 4.22) < 0.1)
    assert(Math.abs((Math.max(...bank) * 180) / Math.PI - 9.52) < 0.1)
    for (let i = 0; i < frames.length; i++) {
      const k = (i + 1) % frames.length
      assert(Math.abs(height[i] - height[k]) < 0.05 && Math.abs(bank[i] - bank[k]) < 0.02)
    }
  }
  let time = 0
  for (const model of cars) {
    sim.setChassis(model)
    const live = new sim.Race('manual')
    let drift = 0
    const max = venue.file ? 350 : 90
    for (let i = 0; i < max * 120 && live.lapNumber < 2; i++) {
      live.advance(1 / 120, venue.file || live.player.v < 44 ? gas : coast)
      drift = Math.max(drift, Math.abs(live.player.d))
    }
    time = live.bestLap
    const demo = new sim.Race('demo')
    let contacts = 0
    for (let i = 0; i < 700; i++) {
      demo.advance(1 / 120, new Set())
      contacts += demo.events.filter((h) => !h.wall).length
    }
    if (
      !Number.isFinite(time) ||
      time <= 0 ||
      live.hits ||
      !contacts ||
      !demo.finished ||
      !demo.player.damage ||
      !demo.other.damage ||
      demo.hits !== 1
    ) {
      console.log('CHECK', model.id, venue.id, { time, drift, hits: live.hits, demo: demo.hits, contacts })
      fails++
    }
  }
  console.log(venue.id, venue.km, time.toFixed(2) + 's')
}
assert.equal(fails, 0)
console.log(cars.length + ' cars × ' + tracks.length + ' tracks, assisted laps and car contacts passed')
