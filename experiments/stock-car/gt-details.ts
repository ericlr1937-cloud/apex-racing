import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stamp } from './track'
import { quality } from './quality'

type Point = [number, number, number]
const silver = 0xc0c6ce
const graphite = 0x15181c
const turn = 2 * Math.PI

// One indexed batch per finish. All four corners and both cars share the buffers.
function batch() {
  const shapes: T.BufferGeometry[] = []
  function add(shape: T.BufferGeometry, tint: number, x = 0, y = 0, z = 0) {
    shape.translate(x, y, z)
    const color = new T.Color(tint)
    const count = shape.attributes.position.count
    const rgb = new T.BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; ++i) rgb.setXYZ(i, color.r, color.g, color.b)
    shape.setAttribute('color', rgb)
    shape.deleteAttribute('uv')
    shapes.push(shape)
  }
  function bar(a: Point, b: Point, r: number, tint: number) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a))
    const shape = new T.CylinderGeometry(r, r, v.length(), 6)
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()))
    add(shape, tint, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  }
  function build(name: string, material: T.Material) {
    const mesh = new T.Mesh(mergeGeometries(shapes), material)
    mesh.name = name
    mesh.receiveShadow = true
    return mesh
  }
  return { add, bar, build }
}

function optics() {
  const cups = batch()
  const diodes = batch()
  for (const s of [-1, 1]) {
    // The original LED rings remain lit. Seat them in alloy cups with an
    // inner aperture and a shallow convex lens behind each light source.
    for (const [x, y, z, r] of [
      [0.4882, 0.5532, -2.134, 0.035],
      [0.6136, 0.5596, -2.062, 0.04],
    ]) {
      cups.add(new T.TorusGeometry(r + 0.006, 0.0032, 5, 32), silver, s * x, y, z - 0.002)
      cups.add(new T.TorusGeometry(r - 0.009, 0.004, 5, 32), graphite, s * x, y, z - 0.004)
      cups.add(new T.TorusGeometry(0.018, 0.0018, 5, 24), 0x96b9d1, s * x, y, z - 0.005)
      cups.add(new T.SphereGeometry(0.017, 20, 9).scale(1, 1, 0.32), 0x3a81b5, s * x, y, z - 0.004)
      diodes.add(new T.CircleGeometry(0.007, 16).rotateY(Math.PI), 0xe3faff, s * x, y, z - 0.01)
    }
    // Follow the compound curve just inside the upper lip of the stock lens.
    const rim: Point[] = [
      [s * 0.449, 0.573, -2.188],
      [s * 0.478, 0.597, -2.166],
      [s * 0.555, 0.608, -2.115],
      [s * 0.633, 0.617, -2.059],
      [s * 0.687, 0.62, -2.013],
      [s * 0.738, 0.62, -1.968],
    ]
    for (let i = 1; i < rim.length; ++i) {
      const a = rim[i - 1],
        b = rim[i]
      cups.bar(a, b, 0.007, graphite)
      diodes.bar([a[0], a[1], a[2] - 0.008], [b[0], b[1], b[2] - 0.008], 0.0035, 0xe4f6ff)
    }
    for (let i = 0; i < 5; ++i) {
      const x = 0.699 + i * 0.011,
        z = -2.075 + i * 0.009
      diodes.bar([s * x, 0.539, z], [s * (x + 0.008), 0.576, z + 0.033], 0.003, 0xffac39)
    }
  }
  const group = new T.Group()
  group.add(
    cups.build(
      'Projector housings',
      new T.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.71,
        roughness: 0.17,
      }),
    ),
    diodes.build('Running lights', new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
  )
  return group
}

function brakeDisc() {
  // The cap UVs span the full circle. Concentric wear and countersunk holes
  // share one mipmapped colour/bump texture, including the rotating fasteners.
  const map = stamp(512, 512, (g) => {
    g.translate(256, 256)
    function disc(x: number, y: number, r: number, color: string) {
      g.beginPath()
      g.arc(x, y, r, 0, turn)
      g.fillStyle = color
      g.fill()
    }
    g.fillStyle = '#625e5c'
    g.fillRect(-256, -256, 512, 512)
    disc(0, 0, 253, '#b8b4ab')
    for (let i = 124; i < 253; ++i) {
      g.beginPath()
      g.arc(0, 0, i, 0, turn)
      g.strokeStyle = '#514942'
      g.globalAlpha = 0.09 + 0.08 * Math.sin(i * 14.73) + 0.06 * Math.sin(i * 0.193) ** 2
      g.stroke()
    }
    g.globalAlpha = 1
    disc(0, 0, 129, '#6b6865')
    disc(0, 0, 126, '#393839')
    disc(0, 0, 86, '#202021')
    for (let i = 0; i < 24; ++i) {
      g.rotate(turn / 24)
      if (i % 2 === 0) {
        disc(0, 106, 12, '#151616')
        disc(0, 106, 9, '#c7ad86')
        disc(0, 106, 5, '#383738')
      }
      for (let j = 0; j < 3; ++j) {
        const x = 10 * j,
          y = 150 + 35 * j + (i % 2) * 15
        disc(x, y + 1.5, 6.6, '#efebe3')
        disc(x, y, 6.2, '#565452')
        disc(x, y, 4.4, '#1d1c1c')
      }
    }
  })
  const geometry = new T.CylinderGeometry(0.1646, 0.1646, 0.018, 64)
  geometry.rotateZ(Math.PI / 2).translate(-0.074, 0, 0)
  return new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      name: 'Rotor',
      map,
      bumpMap: map,
      bumpScale: 0.00045,
      metalness: 0.72,
      roughness: 0.34,
    }),
  )
}

function brakeBody(source: T.BufferGeometry) {
  const body = batch()
  body.add(source.clone(), 0xcf2110)
  // Align the casting ribs, pad retainer and bolt heads to the inclined face
  // of the original caliper. Its parent steers but does not spin.
  const angle = -0.385
  function casting(shape: T.BufferGeometry, tint: number, x: number, y: number, z: number) {
    shape.translate(0, y, z).rotateX(angle)
    body.add(shape, tint, x, -0.04, -0.096)
  }
  for (const side of [-1, 1]) {
    casting(new T.BoxGeometry(0.006, 0.138, 0.006), 0xe43515, -0.106, 0, side * 0.012)
    casting(new T.BoxGeometry(0.009, 0.012, 0.04), 0x931109, -0.104, side * 0.064, -0.004)
    casting(
      new T.CylinderGeometry(0.006, 0.006, 0.004, 6).rotateZ(Math.PI / 2),
      silver,
      -0.11,
      side * 0.064,
      -0.005,
    )
    casting(
      new T.CylinderGeometry(0.003, 0.003, 0.002, 6).rotateZ(Math.PI / 2),
      graphite,
      -0.112,
      side * 0.064,
      -0.005,
    )
  }
  casting(new T.BoxGeometry(0.012, 0.094, 0.025), 0xf43b14, -0.104, 0, -0.002)
  for (const i of [-1, 0, 1]) {
    casting(new T.BoxGeometry(0.002, 0.008, 0.017).rotateX(0.42), 0xfff5de, -0.111, i * 0.014, -0.002)
  }
  return body.build(
    'Caliper',
    new T.MeshStandardMaterial({
      name: 'Caliper',
      vertexColors: true,
      roughness: 0.27,
      metalness: 0.38,
    }),
  )
}

function distantHub() {
  // Retain the actual tyre, its lettering and the original steering and spin.
  // Only the geometry inside the bead is replaced.
  const hub = batch()
  function disk(radius: number, depth: number, x: number, tint: number) {
    hub.add(new T.CylinderGeometry(radius, radius, depth, 20).rotateZ(Math.PI / 2), tint, x)
  }
  disk(0.254, 0.18, 0.026, graphite)
  disk(0.165, 0.016, -0.074, 0xa39c93)
  disk(0.056, 0.042, -0.103, 0x474341)
  hub.add(new T.TorusGeometry(0.243, 0.01, 4, 20).rotateY(Math.PI / 2), 0x827c77, -0.132)
  for (let i = 0; i < 10; ++i) {
    const spoke = new T.BoxGeometry(0.018, 0.21, 0.021)
    spoke.translate(0, 0.144, 0).rotateX((turn * i) / 10)
    hub.add(spoke, 0x645f5b, -0.121)
  }
  return hub.build(
    'Distant hub',
    new T.MeshStandardMaterial({
      metalness: 0.64,
      roughness: 0.42,
      vertexColors: true,
    }),
  )
}

const headlights = optics()
const rotor = brakeDisc()
const simpleHub = distantHub()
let caliper: T.Mesh | undefined
const distances = { standard: [11.5, 30], high: [15, 45], cinema: [19, 60] }

export function fitDistanceDetails(
  root: T.Group,
  chassis: T.Object3D,
  corners: { wheel: T.Object3D; pivot: T.Object3D }[],
  contactShadows: T.Mesh[],
) {
  const lamps = headlights.clone()
  chassis.add(lamps)
  const equipment = chassis.getObjectByName('GT equipment')!
  const parts = corners.map(({ wheel, pivot }) => {
    const brake = pivot.getObjectByName(pivot.name.replace('Steer_', 'Brake_')) as T.Mesh
    caliper ??= brakeBody(brake.geometry)
    const detailedBrake = caliper
    const hub = simpleHub.clone()
    const meshes = wheel.children.filter(
      (o): o is T.Mesh<T.BufferGeometry, T.Material> => o instanceof T.Mesh && !Array.isArray(o.material),
    )
    const disc = meshes.find((o) => o.material.name === 'Rotor')!
    const inner = meshes.filter((o) => o.material.name !== 'Rubber')
    const trim = wheel.getObjectByName('Wheel hardware')!
    const stockBrake = { geometry: brake.geometry, material: brake.material }
    const stockDisc = { geometry: disc.geometry, material: disc.material }
    wheel.add(hub)
    return (near: boolean, far: boolean) => {
      hub.visible = far
      for (const part of inner) part.visible = !far
      trim.visible = near
      brake.visible = !far
      const b = near ? detailedBrake : stockBrake
      const d = near ? rotor : stockDisc
      brake.geometry = b.geometry
      brake.material = b.material
      disc.geometry = d.geometry
      disc.material = d.material
    }
  })
  let near = false,
    far = true
  function updateLOD(position: T.Vector3) {
    const distance = root.position.distanceTo(position)
    const [detail, simplify] = distances[quality.level]
    // Separate entry and exit radii prevent cycling at passing speed or while
    // orbit damping settles. No alpha blend or duplicate body draw is needed.
    const nextNear = distance < detail * (near ? 1.12 : 1)
    const nextFar = distance > simplify * (far ? 0.88 : 1)
    if (nextNear === near && nextFar === far) return
    near = nextNear
    far = nextFar
    lamps.visible = near
    equipment.visible = !far
    for (const shadow of contactShadows) shadow.visible = !far
    for (const apply of parts) apply(near, far)
  }
  updateLOD(root.position)
  return updateLOD
}
