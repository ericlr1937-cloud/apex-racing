import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stamp } from './track'

// The two cars share the XZ UV layout. Keep the tread, sidewall and perforated
// rotor from the source atlas. Printing on the wheel itself avoids a second shell.
let rubber: T.Texture | undefined
function sidewall(original: T.Texture) {
  if (rubber) return rubber
  rubber = stamp(1536, 1536, (g) => {
    g.drawImage(original.image, 0, 0, 1536, 1536)
    g.translate(384.5, 383)
    g.fillStyle = '#0d0e11a8'
    g.beginPath()
    g.arc(0, 0, 364, 0, 2 * Math.PI)
    g.arc(0, 0, 301, 0, 2 * Math.PI, true)
    g.fill()
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    function print(word: string, angle: number, size: number, pitch: number, color: string) {
      g.font = 'italic 900 ' + size + 'px "Arial Black", Arial, sans-serif'
      g.fillStyle = color
      for (let i = 0; i < word.length; ++i) {
        g.save()
        g.rotate(angle + (i - (word.length - 1) / 2) * pitch)
        g.fillText(word[i], 0, -338)
        g.restore()
      }
    }
    print('APEX', 0, 51, 0.12, '#fff4c9')
    print('MOTORSPORT', Math.PI, 37, 0.091, '#fff4c9')
    print('GT  03', Math.PI / 2, 23, 0.06, '#d4d3c8')
    print('285 / 30', -Math.PI / 2, 19, 0.045, '#b3b2a9')
    g.fillStyle = '#ffb11b'
    for (const start of [0.35, -0.55, Math.PI + 0.55, Math.PI - 0.75]) {
      for (let i = 0; i < 3; i++) {
        g.save()
        g.rotate(start + 0.062 * i)
        g.translate(0, -339)
        g.transform(1, 0, -0.28, 1, 0, 0)
        g.fillRect(-6, -13, 12, 26)
        g.restore()
      }
    }
  })
  rubber.flipY = false
  return rubber
}

const weave = stamp(128, 128, (g) => {
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const along = (i - j + 8) % 4 < 2
      const x = i * 16,
        y = j * 16
      const grad = g.createLinearGradient(x, y, x + (along ? 16 : 0), y + (along ? 0 : 16))
      grad.addColorStop(0, '#53585c')
      grad.addColorStop(0.42, along ? '#d5d8dd' : '#989ea4')
      grad.addColorStop(1, '#717780')
      g.fillStyle = grad
      g.fillRect(x, y, 16, 16)
    }
  }
})
const honeycomb = stamp(222, 192, (g) => {
  g.fillStyle = '#090b0e'
  g.fillRect(0, 0, 222, 192)
  g.lineWidth = 3
  for (let y = 0; y <= 4; y++) {
    for (let x = -1; x <= 4; x++) {
      g.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        g.lineTo((x + (y % 2) / 2) * 55.5 + 32 * Math.sin(a), y * 48 + 32 * Math.cos(a))
      }
      g.closePath()
      g.strokeStyle = '#c2c7cf'
      g.stroke()
      g.translate(0, 2)
      g.strokeStyle = '#60646a'
      g.stroke()
      g.translate(0, -2)
    }
  }
})
weave.wrapS = weave.wrapT = honeycomb.wrapS = honeycomb.wrapT = T.RepeatWrapping

// Project by face, keeping a constant physical pitch on the splitter, wing and mirrors.
function wrap(mesh: T.Mesh, pitch: number) {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
  const { position: p, normal: n } = geo.attributes
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i += 3) {
    const x = Math.abs(n.getX(i)),
      y = Math.abs(n.getY(i)),
      z = Math.abs(n.getZ(i))
    for (let j = i; j < i + 3; j++) {
      uv[2 * j] = (x > y && x > z ? p.getZ(j) : p.getX(j)) / pitch
      uv[2 * j + 1] = (y > x && y > z ? p.getZ(j) : p.getY(j)) / pitch
    }
  }
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  mesh.geometry = geo
}

export function surface(mesh: T.Mesh, mat: T.MeshStandardMaterial) {
  switch (mat.name) {
    case 'Rubber':
      if (mat.map) mat.map = mat.bumpMap = sidewall(mat.map)
      mat.bumpScale = 0.0008
      mat.roughness = 0.75
      break
    case 'Rotor':
      mat.color.setHex(0xa09e97)
      mat.roughness = 0.36
      break
    case 'Rim':
      mat.color.setHex(0x5a5651)
      mat.roughness = 0.31
      break
    case 'Glass':
      mat.color.setHex(0x09151a)
      mat.metalness = 0.06
      mat.opacity = 0.65
      mat.roughness = 0.08
      break
    case 'Lens':
      mat.opacity = 0.31
      mat.color.setHex(0x233645)
      mat.roughness = 0.08
      break
    case 'Carbon':
      wrap(mesh, 0.031)
      mat.map = weave
      mat.color.setHex(0x42474e)
      mat.metalness = 0.21
      mat.roughness = 0.32
      break
    case 'Grille':
      wrap(mesh, 0.069)
      mat.map = honeycomb
      mat.color.setHex(0x707883)
      mat.roughness = 0.49
      mat.metalness = 0.24
      break
    case 'LED':
      mat.emissive.setRGB(0.07, 0.16, 0.29)
      mat.emissiveIntensity = 0.8
      mat.color.setHex(0x162637)
      mat.metalness = 0.56
      mat.roughness = 0.1
      break
    case 'Tail':
      mat.emissiveMap = mat.map
      break
    case 'Livery':
      mat.roughness = 0.22
      if (mat instanceof T.MeshPhysicalMaterial) mat.clearcoatRoughness = 0.105
      break
  }
}

type XYZ = [number, number, number]
const black = 0x111318,
  steel = 0xadb1b5,
  red = 0xd21a0a

// Batch the hardware in each moving frame. There are no per-frame rebuilds,
// no extra textures to fetch and no draw call per fastener.
function hardware() {
  const pieces: T.BufferGeometry[] = []
  function add(geo: T.BufferGeometry, color: number, center: XYZ) {
    geo.translate(...center)
    const rgb = new T.Color(color)
    const attr = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b)
    geo.setAttribute('color', attr)
    pieces.push(geo)
  }
  function rod(a: XYZ, b: XYZ, radius: number, color = black, sides = 7) {
    const delta = new T.Vector3(...b).sub(new T.Vector3(...a))
    const geo = new T.CylinderGeometry(radius, radius, delta.length(), sides)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()))
    add(geo, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  }
  function mesh(name: string, material: T.MeshStandardMaterialParameters) {
    const o = new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({ vertexColors: true, ...material }),
    )
    o.name = name
    o.receiveShadow = true
    return o
  }
  return { add, rod, mesh }
}

function wheelTrim() {
  const kit = hardware()
  kit.rod([-0.116, 0, 0], [-0.124, 0, 0], 0.022, black, 20)
  kit.rod([-0.124, 0, 0], [-0.132, 0, 0], 0.016, 0xb67232, 6)
  kit.rod([-0.132, 0, 0], [-0.133, 0, 0], 0.009, black, 12)
  kit.add(new T.TorusGeometry(0.25, 0.002, 5, 64).rotateY(Math.PI / 2), steel, [-0.141, 0, 0])
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5
    const y = 0.042 * Math.sin(a),
      z = 0.042 * Math.cos(a)
    kit.rod([-0.118, y, z], [-0.126, y, z], 0.007, steel, 6)
    kit.rod([-0.126, y, z], [-0.127, y, z], 0.004, black, 6)
  }
  return kit.mesh('Wheel hardware', { metalness: 0.83, roughness: 0.28 })
}

function chassisTrim() {
  const trim = hardware(),
    light = hardware()
  const { add, rod } = trim
  for (const side of [-1, 1]) {
    // Projector bezels and luminous light guides inside the two original lenses.
    for (const [x, y, z, r] of [
      [0.4882, 0.5532, -2.134, 0.035],
      [0.6136, 0.5596, -2.062, 0.04],
    ]) {
      add(new T.TorusGeometry(r, 0.006, 6, 28), black, [side * x, y, z])
      light.add(new T.TorusGeometry(r, 0.0038, 6, 32), 0xffffff, [side * x, y, z - 0.005])
      light.rod([side * x, y, z], [side * x, y, z - 0.003], 0.011, 0xffffff, 16)
    }
    for (let i = 0; i < 4; i++) {
      const x = side * (0.697 + i * 0.012)
      const z = -2.045 + i * 0.009
      rod([x, 0.538, z], [x, 0.564, z + 0.019], 0.004, 0xff8c0a)
    }
    // Aero latch on the hood. The pin, flange and recessed quarter turn are separate depths.
    const x = side * 0.462
    rod([x, 0.721, -1.97], [x, 0.734, -1.974], 0.031, black, 20)
    rod([x, 0.734, -1.974], [x, 0.736, -1.975], 0.021, steel, 20)
    rod([x - 0.013, 0.737, -1.976], [x + 0.013, 0.737, -1.976], 0.0035, black)
    // Splitter stays, carbon wing hardware and the cockpit safety cell.
    rod([side * 0.425, 0.096, -2.414], [side * 0.415, 0.191, -2.317], 0.004, steel)
    for (const z of [1.966, 2.136]) {
      rod([side * 0.894, 1.231, z], [side * 0.903, 1.231, z], 0.008, steel, 8)
    }
    rod([side * 0.495, 0.75, 0.42], [side * 0.495, 1.176, 0.42], 0.021, 0xabb3bc)
    rod([side * 0.495, 1.176, 0.42], [-side * 0.505, 0.77, 1.24], 0.022, 0xbfc2c7)
    rod([side * 0.495, 1.176, 0.42], [side * 0.495, 1.16, -0.312], 0.021, 0xc1c5c7)
    rod([side * 0.495, 1.16, -0.312], [side * 0.602, 0.812, -0.861], 0.021, 0xc1c5c7)
    // Dark rubber seal along the lower edge of the front screen.
    rod([0, 0.915, -1.016], [side * 0.392, 0.909, -0.982], 0.008)
    rod([side * 0.392, 0.909, -0.982], [side * 0.612, 0.91, -0.887], 0.008)
  }
  rod([-0.495, 1.176, 0.42], [0.495, 1.176, 0.42], 0.021, 0xbfc2c7)
  // Driver's window webbing sits just behind the glass.
  for (let i = 0; i <= 8; i++) {
    const z = 0.308 - 0.074 * i
    add(new T.BoxGeometry(0.007, 0.314, 0.018).rotateZ(-0.437), black, [-0.619, 1.016, z])
  }
  for (let i = 0; i < 5; i++) {
    add(new T.BoxGeometry(0.01, 0.016, 0.63), black, [-0.681 + 0.031 * i, 0.88 + i * 0.067, 0.01])
  }
  // Single race wiper and central pull strap.
  rod([0.31, 0.917, -0.981], [0.107, 0.967, -0.927], 0.009)
  rod([0.107, 0.967, -0.927], [-0.176, 0.965, -0.917], 0.009)
  rod([-0.515, 0.949, -0.837], [-0.348, 0.963, -0.897], 0.007)
  rod([-0.348, 0.963, -0.897], [-0.176, 0.966, -0.917], 0.007)
  rod([-0.176, 0.966, -0.917], [0.164, 0.974, -0.909], 0.007)
  rod([0.246, 0.39, -2.328], [0.246, 0.39, -2.39], 0.012, steel)
  add(new T.TorusGeometry(0.037, 0.008, 7, 24), red, [0.246, 0.357, -2.393])
  rod([0, 1.285, 0.68], [0, 1.31, 0.681], 0.021)
  rod([0, 1.31, 0.681], [0, 1.46, 0.711], 0.003)
  // Helmet, visor and shoulder harness visible through the windscreen.
  add(new T.SphereGeometry(1, 16, 10).scale(0.138, 0.144, 0.154), 0xeae9e1, [-0.394, 1.024, 0.1])
  add(new T.SphereGeometry(1, 18, 8).scale(0.143, 0.068, 0.134), 0x101c25, [-0.394, 1.039, 0.065])
  add(new T.SphereGeometry(1, 12, 8).scale(0.218, 0.23, 0.121), 0x202326, [-0.394, 0.768, 0.104])
  for (const x of [-0.51, -0.278]) {
    rod([x, 0.962, 0.126], [x, 0.77, -0.025], 0.026, red)
    rod([x, 0.887, 0.08], [x, 0.762, -0.217], 0.056, 0x212428)
    rod([x, 0.762, -0.217], [x, 0.817, -0.408], 0.043, 0x212428)
  }
  const group = new T.Group()
  group.add(trim.mesh('GT equipment', { roughness: 0.37, metalness: 0.35 }))
  group.add(light.mesh('Projector rings', { emissive: 0xd6ebff, emissiveIntensity: 5 }))
  const grille = new T.PlaneGeometry(0.798, 0.165)
  const uv = grille.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 11.6, uv.getY(i) * 2.4)
  const intake = new T.Mesh(
    grille,
    new T.MeshStandardMaterial({ map: honeycomb, color: 0x707883, roughness: 0.51 }),
  )
  intake.rotation.y = Math.PI
  intake.position.set(0, 0.225, -2.259)
  intake.receiveShadow = true
  group.add(intake)
  return group
}

const hub = wheelTrim()
const parts = chassisTrim()

export function fitDetails(chassis: T.Object3D, wheels: { wheel: T.Object3D }[]) {
  chassis.add(parts.clone())
  for (const { wheel } of wheels) wheel.add(hub.clone())
}
