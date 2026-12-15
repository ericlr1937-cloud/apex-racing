import * as T from 'three'

// The 458 export shares flat FBX materials across unrelated parts, including
// the rear lights and steering wheel. Keep the concept's authored PBR maps.
function finish(part: T.Mesh) {
  const m = (part.material as T.MeshStandardMaterial).clone()
  const name = m.name
  if (name === 'Body_Color' || name === 'Paint 1 Carmine') {
    const paint = m instanceof T.MeshPhysicalMaterial ? m : new T.MeshPhysicalMaterial({ color: m.color })
    paint.name = 'paint'
    return paint
  }
  if (name === 'Glass_Gray' || name === 'Glass') {
    // classicSurface supplies the courtyard reflection and matching window tint.
    return new T.MeshStandardMaterial({ name: 'glass', transparent: true, depthWrite: false })
  }
  if (name === 'Tires' && part.name.startsWith('tire')) {
    // Only the 458 sidewalls need muted highlights. The grille and wipers
    // share the source material, and the concept already has tyre maps.
    return new T.MeshPhysicalMaterial({
      name: 'Rubber',
      color: 0x111215,
      roughness: 0.91,
      specularColor: 0x343538,
    })
  }
  if (part.name === 'brakes' || part.name === 'lights_red' || name === 'Brakelight') {
    m.name = 'Tail'
    m.color.setHex(0x92090a)
    m.emissive.setHex(0xff1606)
    m.emissiveIntensity = 0.38
    m.roughness = 0.16
  } else if (name === 'Projector_Glass' || name === 'Turn_Signal_LED' || name === 'Headlight') {
    m.name = 'LED'
    m.color.setHex(0xb6c5cc)
    m.emissive.setHex(0xe4f4ff)
    m.emissiveIntensity = name === 'Headlight' ? 2.2 : 1.3
    m.roughness = 0.14
  } else if (name === 'Tires' || name === 'Tireside' || name === 'Tiretread') {
    m.name = 'Rubber'
    if (name === 'Tires') m.color.setHex(0x222327)
    m.metalness = 0
  } else if (name === 'metal_gray' || name === 'metal_chrome') {
    m.metalness = 0.94
    m.roughness = name === 'metal_chrome' ? 0.14 : 0.28
    if (part.name.startsWith('brake')) m.color.setHex(0x65666a)
  } else if (name === 'Carbon_Fiber') {
    m.color.setHex(0x212225)
    m.roughness = 0.31
  } else if (name === 'Interior_light' || name === 'Carpet' || name === 'plastic_gray') {
    m.color.setHex(0x333439)
    m.metalness = 0
  }
  return m
}

// Both GLBs have unique, static mesh primitives. Bake the nested transforms
// once so damage, wheel spin and chassis roll all work in vehicle coordinates.
function bake(source: T.Object3D, transform: T.Matrix4, parent: T.Group, pivot?: T.Group) {
  source.traverse((part) => {
    if (!(part instanceof T.Mesh)) return
    const material = finish(part)
    const geometry: T.BufferGeometry = part.geometry
    if (material.name === 'paint') {
      for (const key of ['position', 'normal']) {
        const attribute = geometry.getAttribute(key)
        if (attribute instanceof T.InterleavedBufferAttribute) geometry.setAttribute(key, attribute.clone())
      }
    }
    geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(transform, part.matrixWorld))
    const mesh = new T.Mesh(geometry, material)
    mesh.name = part.name
    if (pivot && (part.name.startsWith('tire') || part.material.name === 'Tiretread'))
      mesh.name = parent.name.replace('Wheel_', 'Tyre_')
    // Brake pads steer with the hub but stay still as the disc spins.
    if (pivot && part.name.endsWith('BrakePad')) pivot.add(mesh)
    else parent.add(mesh)
  })
}

export function rigImport(root: T.Group, id: string): void {
  if (id !== '458' && id !== 'concept') return
  const concept = id === 'concept'
  const chassis = new T.Group()
  chassis.name = 'Chassis'
  const frame = new T.Matrix4()
  // The concept faces +Z, with bumper tips at -1.94023 and +2.41715 m.
  if (concept) frame.makeRotationY(Math.PI).setPosition(0, 0, 0.23846)
  root.updateMatrixWorld(true)
  const pivots: T.Group[] = []
  for (const axle of ['Front', 'Rear']) {
    const pair = ['L', 'R'].map((side) => {
      const corner = axle[0] + side
      const name = concept ? 'Wheel' + axle + side : 'wheel_' + corner.toLowerCase()
      const source = root.getObjectByName(name)
      if (!source) throw new Error('Missing ' + name + ' on ' + id)
      const center = new T.Vector3().setFromMatrixPosition(source.matrixWorld).applyMatrix4(frame)
      return { source, center, corner }
    })
    // Average out the sub-millimetre left/right differences in the exports.
    const z = (pair[0].center.z + pair[1].center.z) / 2
    for (const { source, center, corner } of pair) {
      const pivot = new T.Group()
      pivot.name = 'Steer_' + corner
      pivot.position.set(center.x, concept ? 0.384 : 0.358, z)
      pivots.push(pivot)
      const wheel = new T.Group()
      wheel.name = 'Wheel_' + corner
      pivot.add(wheel)
      const local = new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z).multiply(frame)
      // Remove the concept's baked 30° show pose before animating either front wheel.
      if (concept && axle === 'Front') local.premultiply(new T.Matrix4().makeRotationY(Math.PI / 6))
      bake(source, local, wheel, pivot)
      source.removeFromParent()
    }
  }
  bake(root, frame, chassis)
  root.clear().add(chassis, ...pivots)
  root.updateMatrixWorld(true)
}
