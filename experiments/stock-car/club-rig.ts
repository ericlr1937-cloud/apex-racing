import * as T from 'three'
import { bmwRubber, unwrapTyre } from './bmw-tyre'

// The M4 has separate tyre, disc, caliper and rim meshes. Bake the nested
// transforms into chassis metres so deformation and steering agree.
export function rigBMW(root: T.Group) {
  const frame = new T.Matrix4().makeRotationY(Math.PI)
  frame.setPosition(0, -0.013, -0.1605)
  const chassis = new T.Group()
  chassis.name = 'Chassis'
  const rubber = bmwRubber()
  const wheels: T.Group[] = []
  for (const suffix of ['FL', 'FR', 'RL', 'RR']) {
    const front = suffix[0] === 'F',
      sign = suffix[1] === 'L' ? -1 : 1
    const pivot = new T.Group(),
      wheel = new T.Group()
    pivot.name = 'Steer_' + suffix
    wheel.name = 'Wheel_' + suffix
    pivot.position.set(sign * 0.736, 0.3485, front ? -1.445 : 1.253)
    pivot.add(wheel)
    wheels.push(wheel)
  }
  root.updateMatrixWorld(true)
  const parts: T.Mesh[] = []
  root.traverse((o) => {
    if (o instanceof T.Mesh) parts.push(o)
  })
  root.clear()
  root.add(chassis, ...wheels.map((w) => w.parent!))
  for (const mesh of parts) {
    const name = mesh.name
    const geo = mesh.geometry as T.BufferGeometry
    const g = new T.BufferGeometry()
    const transform = new T.Matrix4().multiplyMatrices(frame, mesh.matrixWorld)
    // Three normally switches the front face for mirrored nodes. Baking the
    // M4's right-hand wheels loses that switch. Restore winding locally,
    // leaving any index buffer shared with the left wheels untouched.
    if (transform.determinant() < 0) {
      const count = geo.index?.count ?? geo.attributes.position.count
      const ix = Array.from({ length: count }, (_, i) => geo.index?.getX(i) ?? i)
      for (let i = 0; i < count; i += 3) {
        const first = ix[i]
        ix[i] = ix[i + 2]
        ix[i + 2] = first
      }
      g.setIndex(ix)
    } else g.setIndex(geo.index)
    for (const [key, attr] of Object.entries(geo.attributes)) {
      // Quantized positions & normals must expand before the world transform.
      if (key === 'position' || key === 'normal') {
        const a = new T.BufferAttribute(new Float32Array(attr.count * 3), 3)
        for (let i = 0; i < attr.count; i++) a.setXYZ(i, attr.getX(i), attr.getY(i), attr.getZ(i))
        g.setAttribute(key, a)
      } else if (key !== 'tangent') g.setAttribute(key, attr)
    }
    g.applyMatrix4(transform)
    if (!g.attributes.normal) g.computeVertexNormals()
    let mat = (mesh.material as T.MeshStandardMaterial).clone()
    const m = mat.name
    if (m === 'M4xNME_Paint') {
      mat = new T.MeshPhysicalMaterial({ name: 'paint', side: mat.side })
    } else if (name.startsWith('Object_4') && name.includes('Scene')) {
      mat = rubber
    } else if (/(windshield|window|backlight|sideglass|doorglass).*GlassClear/i.test(name)) {
      mat = new T.MeshPhysicalMaterial({ name: 'glass', transparent: true, side: T.FrontSide })
    } else if (m.startsWith('M4xNME_GlassClear')) {
      mat = new T.MeshStandardMaterial({
        name: 'Lens',
        color: 0xddeeff,
        transparent: true,
        opacity: 0.22,
        roughness: 0.08,
      })
    } else if (m.startsWith('M4xNME_brake')) {
      mat.name = 'Tail'
      mat.emissive.setHex(0xff290a)
    } else if (name.includes('_wheels_') && m.endsWith('_Black')) {
      mat.color.setHex(0x333332)
      mat.metalness = 0.83
      mat.roughness = 0.27
    }
    if (name.includes('grille_F') || name.includes('radiator_') || name.includes('intercooler_')) {
      mat.color.setHex(0x17191b)
      mat.metalness = 0.36
      mat.roughness = 0.51
      mat.side = T.DoubleSide
    }
    const out = new T.Mesh(g, mat)
    out.name = name
    if (/(^Object_4.*Scene|_wheels_enkeif|^amdb11_brakedisc)/.test(name)) {
      g.computeBoundingBox()
      const p = g.boundingBox!.getCenter(new T.Vector3())
      const w = wheels[(p.x > 0 ? 1 : 0) + (p.z > 0 ? 2 : 0)]
      const axle = w.parent!.position
      // Align the two circular shells to the spin axis. The source rim,
      // tread and rotor have slightly different vertical offsets.
      const centre = mat === rubber || m === 'M4xNME_Black' || m.startsWith('amdb11_brake') ? p : axle
      g.translate(-axle.x, -centre.y, -centre.z)
      if (mat === rubber) unwrapTyre(g, Math.sign(axle.x))
      ;(/caliper/i.test(name) ? w.parent! : w).add(out)
    } else chassis.add(out)
  }
}
