import * as T from 'three'
import { stamp } from './track'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// A distant tree line masks part of the sky in the glossy reflections.
// Bake only the silhouettes. Glass and paint share this one angular map.
export function skyline() {
  const sky = stamp(2048, 384, (g) => {
    let seed = 170
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    g.strokeStyle = g.fillStyle = '#fff'
    g.lineCap = 'round'
    for (const centre of [96, 364, 467, 734, 948, 1160, 1214, 1425, 1614, 1775, 1914]) {
      const height = 118 + rand() * 125
      const root = centre + rand() * 28
      for (let i = 0; i < 54; i++) {
        const x = centre + (rand() - 0.5) * 145
        const y = 343 - height * (0.55 + rand() * 0.56) + Math.abs(x - centre) * 0.52
        g.beginPath()
        g.moveTo(root, 383)
        g.quadraticCurveTo(root, 348 - height * 0.47, x, y)
        g.lineWidth = 1.45 + rand() * 1.9
        g.stroke()
        g.beginPath()
        for (let j = 0; j < 118; j++) {
          const dx = rand() * 47 - 23.5,
            dy = (rand() - 0.5) * 31
          g.moveTo(x + dx + 3, y + dy)
          g.ellipse(x + dx, y + dy, 1 + rand() * 3, 1 + rand() * 1.8, rand() * 2.9, 0, Math.PI * 2)
        }
        g.fill()
      }
    }
  })
  sky.wrapS = T.RepeatWrapping
  return sky
}

// The trees live against the masonry. Put them in the same local frame as
// the facade so a camera outside the yard also hides the near-side planting.
export function plantCourt(scene: T.Scene, wall: T.Group, rear: T.Group, compact: boolean) {
  let seed = 537
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const leaf = new T.PlaneGeometry(1, 1, 2, 4)
  const pos = leaf.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = pos.getY(i) + 0.5
    const taper = Math.sin(v * Math.PI) ** 0.72
    pos.setXYZ(i, 0.47 * u * taper, v, 0.14 * Math.abs(u) * taper + 0.13 * Math.sin(v * 4.2))
  }
  leaf.computeVertexNormals()
  const foliage = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.8 })
  const ridges = stamp(512, 256, (g) => {
    g.fillStyle = '#baafa0'
    g.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 1600; i++) {
      const x = rand() * 600 - 88,
        y = rand() * 256
      g.strokeStyle = rand() > 0.33 ? '#311d1266' : '#e5d7ba55'
      g.lineWidth = rand() * 1.5 + 0.5
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo(x + 15, y - 4 + rand() * 7, x + rand() * 55 + 25, y + rand() * 6 - 3)
      g.stroke()
    }
  })
  const bark = new T.MeshStandardMaterial({
    color: 0x574834,
    map: ridges,
    bumpMap: ridges,
    bumpScale: 0.04,
    roughness: 1,
    vertexColors: true,
  })
  const grille = stamp(256, 256, (g) => {
    g.translate(128, 128)
    g.fillStyle = '#191714'
    g.fillRect(-128, -128, 256, 256)
    g.strokeStyle = '#514942'
    g.lineWidth = 3
    for (let r = 44; r <= 124; r += 8) {
      g.beginPath()
      g.arc(0, 0, r, 0, Math.PI * 2)
      g.stroke()
    }
    for (let i = 0; i < 24; i++) {
      g.rotate(Math.PI / 12)
      g.fillStyle = '#403c38'
      g.fillRect(-2, 42, 4, 84)
    }
  })
  const iron = new T.MeshStandardMaterial({ map: grille, roughness: 0.68 })
  const frame = new T.Object3D()
  const color = new T.Color()
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  for (const facade of [wall, rear]) {
    const sticks: T.BufferGeometry[] = []
    const density = compact ? 11 : 21
    const leaves = new T.InstancedMesh(leaf, foliage, 2 * 12 * 7 * density)
    let count = 0
    function stem(points: T.Vector3[], radius: number, tip: number) {
      const curve = new T.CatmullRomCurve3(points)
      const sides = radius > 0.025 ? 9 : 4
      const steps = points.length * 2
      const geo = new T.TubeGeometry(curve, steps, 1, sides, false)
      const xyz = geo.attributes.position,
        rgb = []
      for (let i = 0; i <= steps; i++) {
        const p = curve.getPointAt(i / steps)
        const r = tip + (radius - tip) * (1 - i / steps) ** 1.4
        for (let j = 0; j <= sides; j++) {
          const idx = i * (sides + 1) + j
          const k = 0.74 + 0.19 * Math.sin(j * 5.1) + rand() * 0.28
          const q = v(0, 0, 0)
            .fromBufferAttribute(xyz, idx)
            .sub(p)
            .multiplyScalar(r * (0.8 + k * 0.25))
            .add(p)
          xyz.setXYZ(idx, q.x, q.y, q.z)
          rgb.push(k, k, k)
        }
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
      sticks.push(geo)
    }
    for (const side of [-1, 1]) {
      const x = side * (facade === wall ? (side < 0 ? 4.14 : 4.39) : 5.65)
      const base = v(x, 0, 1.07)
      const lean = side * (0.08 + rand() * 0.21)
      const fork = v(x + lean, 1.29 + rand() * 0.36, 1.05)
      stem([base, v(x + lean * 0.22, 0.35, 1.01), v(x + lean * 0.38, 0.91, 1.14), fork], 0.205, 0.114)
      // Three irregular boughs, each splitting at a different height. Sample
      // the branch curve itself so no twig floats away from its parent.
      for (let limb = 0; limb < 3; limb++) {
        const sign = limb === 0 ? -side : limb === 1 ? side : 0
        const elbow = fork
          .clone()
          .add(v(sign * (0.16 + rand() * 0.23), 0.39 + rand() * 0.4, limb === 1 ? -0.17 : 0.16))
        const split = elbow
          .clone()
          .add(v(sign * (0.19 + rand() * 0.25) + 0.09, 0.22 + rand() * 0.44, rand() * 0.26 - 0.13))
        const points = [fork, elbow, split, split.clone().add(v(sign * 0.37 - 0.13, 0.43, 0.1))]
        stem(points, 0.094 - limb * 0.011, 0.028)
        const branch = new T.CatmullRomCurve3(points)
        for (let i = 0; i < 4; i++) {
          const startAt = i === 3 ? 1 : 0.3 + i * 0.19 + rand() * 0.13
          const root = branch.getPoint(startAt)
          const dx = sign * (0.45 + rand() * 1.04) + rand() * 0.67 - 0.36
          const tip = root
            .clone()
            .add(
              v(dx, (i === 0 ? -0.14 : 0.26) + rand() * 0.97 + (limb === 2 ? 0.67 : 0), rand() * 1.24 - 0.62),
            )
          const middle = root.clone().lerp(tip, 0.49)
          middle.y += 0.15 + rand() * 0.22
          middle.x += rand() * 0.4 - 0.2
          const points = [
            root,
            root
              .clone()
              .lerp(middle, 0.4)
              .add(v(0.07, 0.03, 0.07)),
            middle,
            tip,
          ]
          stem(points, 0.036 + rand() * 0.012, 0.009)
          const twig = new T.CatmullRomCurve3(points)
          for (let j = 0; j < 7; j++) {
            const start = twig.getPoint(0.53 + rand() * 0.47)
            const end = tip.clone().add(v((rand() - 0.5) * 1.45, rand() * 0.96 - 0.55, (rand() - 0.5) * 0.85))
            const bend = start.clone().lerp(end, 0.5)
            bend.y += 0.18
            stem([start, bend, end], 0.014, 0.002)
            const light = 0.55 + rand() * 0.65
            for (let k = 0; k < density; k++) {
              const p = Math.sqrt(rand())
              frame.position.lerpVectors(start, end, p)
              frame.position.y += 0.52 * p * (1 - p)
              frame.position.add(v(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.29 * p))
              frame.rotation.set(rand() * 3, rand() * 6.28, rand() * 6.28)
              frame.scale.setScalar(0.116 + 0.16 * rand())
              frame.updateMatrix()
              leaves.setMatrixAt(count, frame.matrix)
              leaves.setColorAt(
                count++,
                color.setHSL(0.187 + rand() * 0.068, 0.33 + rand() * 0.36, (0.026 + rand() * 0.083) * light),
              )
            }
          }
        }
      }
      // A sunken tree grate grounds the trunk in the paving.
      const plate = new T.Mesh(new T.CylinderGeometry(0.65, 0.67, 0.026, 40), iron)
      plate.position.copy(base)
      plate.receiveShadow = true
      facade.add(plate)
    }
    const branches = new T.Mesh(mergeGeometries(sticks), bark)
    branches.receiveShadow = branches.castShadow = leaves.castShadow = leaves.receiveShadow = true
    facade.add(branches, leaves)
  }
  const fallen = new T.InstancedMesh(leaf, foliage, 145)
  let count = 0
  for (let i = 0; i < 145; i++) {
    const x = rand() * 8 - 4,
      z = rand() * 8 - 4
    if (Math.abs(x) < 1.1 && Math.abs(z) < 2.27) continue
    frame.position.set(x, 0.009, z)
    frame.rotation.set(Math.PI / 2 + 0.08 * rand(), 0, rand() * Math.PI * 2, 'YXZ')
    frame.scale.setScalar(0.035 + 0.048 * rand())
    frame.updateMatrix()
    fallen.setMatrixAt(count, frame.matrix)
    fallen.setColorAt(
      count++,
      color.setHSL(0.06 + rand() * 0.11, 0.46 + 0.42 * rand(), 0.065 + 0.18 * rand()),
    )
  }
  fallen.count = count
  fallen.receiveShadow = true
  scene.add(fallen)
}
