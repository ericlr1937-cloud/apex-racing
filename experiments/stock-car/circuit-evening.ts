import * as T from 'three'
import { course, finish } from './race'

// Linear light profiles. Mipmaps keep the individual reflectors from
// scintillating as a whole bank shrinks to a few pixels in the long lens.
function profile(light: (radius: number) => number) {
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot(i % 64 - 31.5, Math.floor(i / 64) - 31.5) / 32
    const value = Math.round(255 * light(r))
    pixels.set([value, value, value, 255], 4 * i)
  }
  const texture = new T.DataTexture(pixels, 64, 64)
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function frameAt(s: number) {
  const c = course(s)
  return new T.Matrix4().makeRotationY(c.heading).setPosition(c.x, c.height, c.z)
}

function local(frame: T.Matrix4, x: number, y: number, z: number, yaw: number, pitch = 0) {
  return new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ'))
    .setPosition(x, y, z).premultiply(frame)
}

export function circuitEvening(scene: T.Scene, twilight: boolean): void {
  // The long buildings use rigid frames in shanghai.ts, not road coordinates
  // sampled separately for each fitting. The two galleries have their own axes.
  const centre = finish + 34
  const pits = frameAt(centre)
  const steel = 0x75818a, silver = 0xcbd0cc, graphite = 0x28343f
  const flush: (() => void)[] = []
  function batch(name: string, geometry: T.BufferGeometry, material: T.Material, shadows = false) {
    const items: { matrix: T.Matrix4; color: T.Color }[] = []
    flush.push(() => {
      const mesh = new T.InstancedMesh(geometry, material, items.length)
      mesh.name = name
      mesh.castShadow = mesh.receiveShadow = shadows
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      mesh.computeBoundingSphere()
      scene.add(mesh)
    })
    return (frame: T.Matrix4, x: number, y: number, z: number, w: number, h: number, d: number,
      tint: number, gain = 1) => {
      const matrix = new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z).premultiply(frame)
      items.push({ matrix, color: new T.Color(tint).multiplyScalar(gain) })
    }
  }

  const cube = new T.BoxGeometry()
  const zinc = new T.MeshStandardMaterial({ roughness: .43, metalness: .46 })
  const box = batch('Roof frames and lighting brackets', cube, zinc, true)
  const oval = batch('Gallery rooflights', new T.CylinderGeometry(.5, .5, 1, 128), zinc, true)
  // Emit into the film's floating-point target. Its lens pass sees the actual
  // occluded sources, including their reflections, without billboard flares.
  const strip = batch('Concourse and service lamps', cube, new T.MeshBasicMaterial())
  const lens = batch('Stadium reflectors', new T.PlaneGeometry(), new T.MeshBasicMaterial({
    map: profile(r => r < .39 ? 1 : r < .72 ? .78 - .68 * (r - .39) :
      r < .79 ? .91 : r < .9 ? .16 : .009),
  }))
  const pool = batch('Pit apron spill', new T.PlaneGeometry(), new T.MeshBasicMaterial({
    map: profile(r => Math.max(0, 1 - r * r) ** 3),
    blending: T.AdditiveBlending, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }))
  const power = twilight ? 1 : .42
  const white = 0xfff2db, cool = 0xdcefff
  function beam(frame: T.Matrix4, x: number, y: number, z: number,
    endX: number, endY: number, endZ: number, gauge: number, tint: number) {
    const v = new T.Vector3(endX - x, endY - y, endZ - z)
    const length = v.length()
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())
    const axis = new T.Matrix4().makeRotationFromQuaternion(q)
      .setPosition((x + endX) / 2, (y + endY) / 2, (z + endZ) / 2).premultiply(frame)
    box(axis, 0, 0, 0, gauge, length, gauge, tint)
  }

  // Raised chords over alternate column lines. The web tapers towards the
  // track and the feet land between the circular vents in the zinc panels.
  for (let z = -160; z <= 160; z += 32) {
    box(pits, -46, 33.03, z, .51, 3.58, .53, steel)
    box(pits, -46, 31.38, z, 1.46, .29, 1.22, graphite)
    beam(pits, -54, 31.39, z, -46, 34.75, z, .32, silver)
    beam(pits, -46, 34.75, z, -14, 31.39, z, .32, silver)
    box(pits, -30, 31.39, z, 32.35, .28, .32, steel)
    for (let j = 0; j < 5; j++) {
      const x = -46 + 6.4 * j, y = 34.75 - .672 * j
      beam(pits, x, y, z, x + 3.2, 31.39, z, .15, steel)
      beam(pits, x + 3.2, 31.39, z, x + 6.4, y - .672, z, .15, steel)
    }
  }
  // Fit the lenses to the five existing angled housings at each eave.
  for (let z = -152; z <= 152; z += 16) {
    const bank = local(pits, -11.49, 28.68, z, Math.PI / 2, .67)
    for (let i = -2; i <= 2; i++)
      lens(bank, i * .63, 0, .059, .52, .62, 1, cool, 4.4 * power)
  }

  // Paired banks splay along the straight, leaving the press box and both
  // bridge landings open. The yokes sit inboard of the pit roof handrail.
  function lights(frame: T.Matrix4, x: number, y: number, z: number, side: number) {
    for (const end of [-1, 1]) {
      const yaw = side * (end > 0 ? .97 : Math.PI - .97)
      const head = local(frame, x, y, z + 1.39 * end, yaw, .38)
      beam(frame, x - side * .96, y - .59, z, x - side * .31, y, z + end * 1.52, .19, steel)
      box(head, 0, 0, -.18, 3.05, 1.53, .38, graphite)
      box(head, 0, .78, .02, 3.17, .085, .54, silver)
      box(head, 0, 0, -.39, 3.01, .13, .16, steel)
      for (const row of [-.36, .36]) for (let i = 0; i < 4; i++)
        lens(head, (i - 1.5) * .74, row, .023, .69, .69, 1, i === 0 ? white : cool, 6.5 * power)
    }
  }
  for (const z of [-155, -86, -54, 54, 86, 155]) {
    box(pits, 25.93, 14.76, z, 1.1, .42, 1.6, graphite)
    box(pits, 25.93, 16.26, z, .29, 2.88, .29, steel)
    for (const end of [-1, 1])
      beam(pits, 25.93, 14.69, z + end * 1.92, 25.93, 16.89, z, .14, steel)
    lights(pits, 24.97, 17.91, z, -1)
  }
  const turn = frameAt(517)
  for (let z = -80; z <= 80; z += 32) {
    box(turn, -18.42, 16.22, z, .21, 1.68, .26, steel)
    lights(turn, -17.46, 16.08, z, 1)
  }

  for (const s of [centre - 132, centre + 132]) {
    const bridge = frameAt(s)
    // Recessed glass under a raised perimeter flashing. Preserve the outline
    // and the gap below the overhanging stand on the west side.
    oval(bridge, 6, 28.82, 0, 131.6, .10, 37.9, graphite)
    oval(bridge, 6, 28.89, 0, 130.4, .11, 36.8, 0xadb3b4)
    oval(bridge, 6, 29.02, 0, 106, .22, 23.1, steel)
    oval(bridge, 6, 29.13, 0, 104.7, .13, 22.1, 0x365062)
    for (let i = -16; i <= 16; i++) {
      const x = i * 3.2
      box(bridge, x + 6, 29.21, 0, .14, .14, 22.48 * Math.sqrt(1 - (x / 52.7) ** 2), silver)
    }
    for (const z of [-5.56, 0, 5.56])
      box(bridge, 6, 29.21, z, z ? 91.5 : 105, .11, .18, steel)
    // Follow the 96 uprights of the curtain wall. Short runs of warm
    // ceiling light alternate with dark suites and pass behind the piers.
    for (let i = 0; i < 96; i++) {
      if (i % 11 < 3 || i % 7 === 2) continue
      const a = (i + .5) * Math.PI / 48
      const dx = 63.11 * Math.cos(a), dz = -17.7 * Math.sin(a)
      const bay = local(bridge, 6 + 63.11 * Math.sin(a), 26.7, 17.7 * Math.cos(a), -Math.atan2(dz, dx))
      const w = Math.hypot(dx, dz) * .049
      strip(bay, 0, 0, 0, w, .12, .055, 0xffce87, power * 2.1)
      if (i % 5 < 3) strip(bay, 0, -2.79, 0, w * .74, .085, .055, white, power * 1.4)
    }
    for (const z of [-6, 6]) for (let x = -27; x <= 39; x += 6)
      strip(bridge, x, 19.25, z, 2.36, .075, .32, white, 3.65 * power)
  }

  for (let i = 0; i < 40; i++) {
    const z = 156 - i * 8
    // The atlas runs towards +Z while the garage numbers run towards -Z.
    // Its third shutter is closed, matching the gap in the crew positions.
    if (i % 4 !== 1) {
      const tint = i % 5 < 2 ? white : cool
      strip(pits, 28.21, 3.83, z, .31, .097, 5.81, tint, 3.4 * power)
      pool(local(pits, 26.09, -.002, z, 0, -Math.PI / 2), 0, 0, 0, 8.4, 9.4, 1, tint, .12 * power)
    }
    if (i % 3 !== 1 || Math.abs(z - 39) < 9) continue
    for (let j = -3; j <= 3; j++)
      strip(pits, 13.248, 1.9, z + j, .018, .08, .68, j % 2 ? 0x77d6fb : 0xf5aa5b, power)
  }
  flush.forEach(add => add())
}
