// Run with node rally-check.mjs. Load the same GLB and terrain as the film,
// including its stage timing. No renderer or video output is needed.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * as T from 'three'
      export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
      export { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder.module.js'
      export { mountain, rallyGround, bend } from './crosscut-mountain'
      export { stageDistance } from './chasing-light'
      export { rig } from './crosscut-rig'
      export { rallyInsert } from './relay'
    `,
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  bundle: true, format: 'iife', globalName: 'probe', write: false,
})
const source = new URL('../../output/stock-car/assets/expansion/leszkikrov.glb', import.meta.url)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: outputFiles[0].text })
  const results = await page.evaluate(async base64 => {
    const { T, GLTFLoader, MeshoptDecoder, mountain, rallyGround, bend, stageDistance, rig, rallyInsert } = window.probe
    const glb = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
    const { scene: car } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb.buffer, '')
    const scene = new T.Scene()
    const dust = mountain(scene, { wall: new T.Texture(), grit: new T.Texture(), grass: new T.Texture(), normal: new T.Texture() }, true, true)
    const ground = rallyGround(scene)
    const drive = rig(scene, car, true, new T.CubeTexture())
    rallyInsert(car)
    const road = scene.getObjectByName('road').geometry
    const result = { poses: 0, terrainError: 0, lowestContact: Infinity, highestContact: -Infinity,
      body: Infinity, arch: Infinity, stones: 0, trunks: 0, nearestDust: [] }
    const v = new T.Vector3(), centre = new T.Vector3()
    // Check the surface sampler against actual triangle centroids.
    for (let i = 0; i < road.index.count; i += 3 * 139) {
      centre.setScalar(0)
      for (let j = 0; j < 3; j++) centre.add(v.fromBufferAttribute(road.attributes.position, road.index.getX(i + j)))
      centre.divideScalar(3)
      result.terrainError = Math.max(result.terrainError, Math.abs(ground(centre.x, -centre.z) - centre.y))
    }
    const points = mesh => {
      const p = mesh.geometry.attributes.position
      return Array.from({ length: p.count }, (_, i) => new T.Vector3().fromBufferAttribute(p, i))
    }
    const matrix = new T.Matrix4()
    for (const instance of scene.children) {
      if (!instance.isInstancedMesh) continue
      const type = instance.geometry.type
      if (!['CylinderGeometry', 'IcosahedronGeometry'].includes(type)) continue
      const vertices = points(instance)
      for (let i = 0; i < instance.count; i++) {
        instance.getMatrixAt(i, matrix)
        const buried = vertices.some(vertex => {
          v.copy(vertex).applyMatrix4(matrix)
          return v.y <= ground(v.x, -v.z)
        })
        if (!buried) throw Error('Floating ' + type + ' ' + i)
      }
      if (type === 'CylinderGeometry') result.trunks += instance.count
      else result.stones += instance.count
    }
    // The crest shot uses a five-second offset from the shared stage time.
    for (const frame of [1193,1194]) {
      const t = frame / 24, travel = time => stageDistance(time + 5)
      drive(travel(t))
      dust(t, travel)
      const visible = scene.children.filter(c => c.isSprite && c.material.opacity >= .1)
      result.nearestDust.push(Math.min(...visible.map(c => c.position.distanceTo(car.position))))
    }
    const underbody = [], panels = []
    for (const name of ['LK4_interior', 'LK4_body']) {
      const mesh = car.getObjectByName(name)
      const vertices = points(mesh), ids = mesh.geometry.index.array
      underbody.push({ mesh, low: vertices.filter(p => p.y < .27) })
      for (let i = 0; i < ids.length; i += 3) panels.push([vertices[ids[i]], vertices[ids[i+1]], vertices[ids[i+2]]])
    }
    const sump = car.getObjectByName('Rally sump')
    underbody.push({ mesh: sump, low: points(sump) })
    const chassis = car.getObjectByName('Chassis')
    car.updateMatrixWorld(true)
    result.hardwareRadiusMargin = Infinity
    result.hardwareArch = Infinity
    result.hardwareGround = Infinity
    result.hardwareInstances = 0
    const wheels = ['FL', 'FR', 'RL', 'RR'].map(name => {
      const tyre = car.getObjectByName('Tyre_' + name), pivot = car.getObjectByName('Steer_' + name)
      const rubber = points(tyre), side = Math.sign(pivot.position.x)
      const radius = Math.max(...rubber.map(p => Math.hypot(p.y, p.z)))
      const halfWidth = Math.max(...rubber.map(p => Math.abs(p.x)))
      let hardwareWidth = 0, hardwareRadius = 0
      // Work in upright coordinates. Hub rotation preserves both radial
      // distance and axial offset, including the instanced studs and vents.
      const inverse = pivot.matrixWorld.clone().invert()
      pivot.traverse(mesh => {
        if (!mesh.isMesh || mesh === tyre) return
        const toPivot = inverse.clone().multiply(mesh.matrixWorld)
        const vertices = points(mesh)
        for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
          if (mesh.isInstancedMesh) mesh.getMatrixAt(i, matrix)
          else matrix.identity()
          matrix.premultiply(toPivot)
          result.hardwareInstances++
          for (const p of vertices) {
            v.copy(p).applyMatrix4(matrix)
            hardwareWidth = Math.max(hardwareWidth, Math.abs(v.x))
            hardwareRadius = Math.max(hardwareRadius, Math.hypot(v.y, v.z))
          }
        }
      })
      result.hardwareRadiusMargin = Math.min(result.hardwareRadiusMargin, (radius - hardwareRadius) * pivot.scale.y)
      const tread = rubber.filter(p => Math.hypot(p.y, p.z) > radius - .03)
      const arches = panels.filter(t => t.some(p => side * p.x > .49) && t.some(p => p.y < .81)
        && t.some(p => p.z < pivot.position.z + .57) && t.some(p => p.z > pivot.position.z - .57))
      const cylinders = [[halfWidth, radius, 'arch'], [hardwareWidth, hardwareRadius, 'hardwareArch']]
      // Sample the bottom of an enclosing box under the hub and brake parts.
      const box = []
      for (const x of [-hardwareWidth, 0, hardwareWidth]) {
        for (const z of [-hardwareRadius, 0, hardwareRadius]) box.push(new T.Vector3(x, -hardwareRadius, z))
      }
      return { tyre, pivot, tread, arches, cylinders, box }
    })
    const tri = new T.Triangle(), zero = new T.Vector3(), local = new T.Matrix4()
    const points5 = () => Array.from({ length: 5 }, () => new T.Vector3())
    const src = points5(), tmp = points5(), clipped = points5()
    function clip(poly, count, out, edge) {
      let n = 0, a = poly[count - 1]
      for (let i = 0; i < count; i++) {
        const b = poly[i]
        const keepA = edge > 0 ? a.x <= edge : a.x >= edge
        const keepB = edge > 0 ? b.x <= edge : b.x >= edge
        if (keepA !== keepB) out[n++].lerpVectors(a, b, (edge - a.x) / (b.x - a.x))
        if (keepB) out[n++].copy(b)
        a = b
      }
      return n
    }
    const clearance = (p, matrix) => {
      v.copy(p).applyMatrix4(matrix)
      return v.y - ground(v.x, -v.z)
    }
    function check(s) {
      drive(s)
      car.updateMatrixWorld(true)
      if (car.position.x !== bend(s) || car.position.z !== -s) throw Error('Off route at ' + s)
      result.poses++
      for (const { mesh, low } of underbody) {
        for (const p of low) result.body = Math.min(result.body, clearance(p, mesh.matrixWorld))
      }
      for (const { tyre, pivot, tread, arches, cylinders, box } of wheels) {
        for (const p of box) result.hardwareGround = Math.min(result.hardwareGround, clearance(p, pivot.matrixWorld))
        let low = Infinity
        for (const p of tread) low = Math.min(low, clearance(p, tyre.matrixWorld))
        result.lowestContact = Math.min(result.lowestContact, low)
        result.highestContact = Math.max(result.highestContact, low)
        // The studs project beyond the tyre but are much closer to the hub.
        // Bound them separately so we don't invent a tread at stud width.
        local.copy(pivot.matrixWorld).invert().multiply(chassis.matrixWorld)
        for (const [halfWidth, radius, key] of cylinders) for (const t of arches) {
          for (let i = 0; i < 3; i++) src[i].copy(t[i]).applyMatrix4(local)
          const n = clip(tmp, clip(src, 3, tmp, halfWidth), clipped, -halfWidth)
          for (let i = 0; i < n; i++) clipped[i].x = 0
          for (let i = 2; i < n; i++) {
            tri.set(clipped[0], clipped[i-1], clipped[i])
            tri.closestPointToPoint(zero, v)
            const gap = (v.length() - radius) * pivot.scale.y
            if (key === 'arch' && gap < result.arch) result.closestArch = { station: s, tyre: tyre.name }
            result[key] = Math.min(result[key], gap)
          }
        }
      }
    }
    for (let k = 36*48; k <= 57.5*48; k++) check(stageDistance(k / 48))
    for (let s = 271; s <= 285; s += .25) check(s)
    return result
  }, (await readFile(source)).toString('base64'))
  console.log('Rally clearance in metres', results)
  assert(results.terrainError < .00002, 'Terrain interpolation')
  assert(results.lowestContact > -.005 && results.highestContact < .001, 'Tyre contact')
  assert(results.body > .2, 'Skid plate and floor')
  assert(results.hardwareInstances > 0 && results.hardwareRadiusMargin > .005, 'Hub and brake hardware')
  assert(results.hardwareGround > .005, 'Hub and brake ground clearance')
  assert(results.arch > .01 && results.hardwareArch > .01, 'Wheel arches')
  assert(results.stones > 0 && results.trunks > 0, 'Missing scenery')
  assert(results.nearestDust.every(d => d < 2.5), 'No dust at rear axle across cut')
} finally {
  await browser.close()
}
