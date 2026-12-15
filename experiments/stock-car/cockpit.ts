import { t } from './language'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { batchTrim } from './cabin-batch'
import { clamp, hasGarage, isClassic, type Race } from './race'
import { stamp } from './track'
import { makeWheel } from './wheel'
import { instruments } from './instruments'
import { turboInterior } from './turbo-interior'
import { quality, profiles } from './quality'
import { daylight, rainGlass, wet } from './weather'

type V = [number, number, number]
const up = new T.Vector3(0, 1, 0)
const standard = (color: number, roughness = 0.76, metalness = 0.05) =>
  new T.MeshStandardMaterial({ color, roughness, metalness })

function cloth(carbon: boolean) {
  const tex = stamp(512, 512, (g) => {
    const pixels = g.createImageData(512, 512)
    let seed = 42
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647
      const x = (i / 4) % 512,
        y = Math.floor(i / 2048)
      const u = x + y,
        v = x - y + 512
      const along = ((u >> 3) + (v >> 3)) % 4 < 2
      const value = carbon ? 28 + (along ? 15 : 0) + 8 * Math.sin(((along ? u : v) * Math.PI) / 4) : 42
      const l = value + (seed / 2147483647 - 0.5) * (carbon ? 12 : 43)
      pixels.data.set([l, l + 1, l + 3, 255], i)
    }
    g.putImageData(pixels, 0, 0)
  })
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(carbon ? 3 : 4, 1)
  return new T.MeshStandardMaterial({
    map: tex,
    roughness: carbon ? 0.42 : 0.96,
    metalness: carbon ? 0.33 : 0,
    bumpMap: tex,
    bumpScale: carbon ? 0.002 : 0.001,
  })
}

export function cockpit(sky: T.Texture, pigment: T.Color, chassis: T.Object3D, grain?: T.Texture) {
  const classic = isClassic
  const interior = new T.Scene()
  interior.environment = sky
  Object.assign(interior, { environmentIntensity: 0.42 })
  const key = new T.DirectionalLight(0xffddba, 1.85)
  key.position.set(0.58, 1, -0.46)
  interior.add(key, new T.HemisphereLight(0xd5e3ff, 0x544843, 1.05))
  const sun = new T.DirectionalLight(0xffb874, 0)
  const local = new T.Quaternion()
  interior.add(sun)
  const eye = new T.PerspectiveCamera(65, 1, 0.014, 4)
  const rear = new T.PerspectiveCamera(22, 4, 0.18, 470)
  const mirrorHeight = profiles[quality.level].mirror
  const target = new T.WebGLRenderTarget(mirrorHeight * 4, mirrorHeight, { depthBuffer: true })
  target.texture.colorSpace = T.SRGBColorSpace
  const glass = new T.MeshBasicMaterial({ map: target.texture })
  const seat = classic ? new T.Vector3(-0.305, 1.075, 0.16) : new T.Vector3(-0.363, 1.075, 0.08)
  const rig = classic ? turboInterior(interior, glass, seat, grain) : gtInterior(interior, glass, pigment)
  const hidden = classic
    ? ['glass', 'black', '930_chromes', '930_wunderbaum']
        .map((n) => chassis.getObjectByName(n))
        .filter((part): part is T.Object3D => part !== undefined)
    : []
  const suspension = new T.Quaternion()
  const film = windscreen(interior)
  batchTrim(interior)
  const rain = rainGlass(interior)
  let height = 0,
    fov = 65,
    lastMirror = -1
  const rearRotation = new T.Quaternion().setFromEuler(new T.Euler(-0.055, Math.PI, 0, 'YXZ'))
  function adjust(dh: number, df: number) {
    height = clamp(height + dh, -0.035, 0.055)
    fov = clamp(fov + df, 54, 78)
    return (
      t('座高 ', 'Seat ') + Math.round((seat.y + height) * 100) + t(' cm · 视野 ', ' cm · FOV ') + fov + '°'
    )
  }
  return { draw, adjust, restore, classic, interior, target }
  function restore(environment: T.Texture) {
    interior.environment = environment
    lastMirror = -1
  }
  function draw(
    renderer: T.WebGLRenderer,
    world: T.Scene,
    camera: T.PerspectiveCamera,
    root: T.Object3D,
    race: Race,
    updateRoad: (camera: T.PerspectiveCamera) => void,
    lens?: { fov: number; pitch: number }
  ) {
    const a = camera.aspect
    const viewAngle = lens?.fov ?? fov
    const angle =
      a < 1 ? Math.min(97, T.MathUtils.radToDeg(2 * Math.atan(Math.tan((viewAngle * Math.PI) / 360) / a))) : viewAngle
    eye.aspect = a
    eye.fov = angle
    eye.position.y = height
    eye.rotation.x = lens?.pitch ?? (classic ? -0.198 : -0.127)
    eye.updateProjectionMatrix()
    camera.fov = angle
    camera.position
      .set(seat.x, seat.y + height, seat.z)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    camera.quaternion.copy(root.quaternion).multiply(eye.quaternion)
    camera.updateProjectionMatrix()
    local.copy(root.quaternion).invert()
    rain.visible = !!wet.value
    Object.assign(interior, { environmentIntensity: daylight.ambient })
    sun.position.copy(daylight.direction).applyQuaternion(local)
    sun.intensity = 1.79 * daylight.direct * daylight.shade * clamp(0.36 - sun.position.z, 0, 1)
    key.intensity = 1.85 * daylight.fill * (0.67 + 0.33 * daylight.shade)
    key.color.setHex(daylight.direct < 0.1 ? 0xdae7ff : 0xffddba)
    key.position.x = 0.58 + 0.44 * sun.position.x
    film.opacity = (0.11 + 0.22 * clamp(-sun.position.z, 0, 1) ** 6) * daylight.haze
    const rotation = (interior as T.Scene & { environmentRotation: T.Euler }).environmentRotation
    rotation.y = daylight.yaw - root.rotation.y
    rig(race)
    updateRoad(camera)
    if (classic) {
      // The 930 GLB has the actual hood, pillars, window seals, wipers and
      // door mirror. Omit its blackout shell and opaque stand-in glazing.
      root.visible = true
      // Keep the fixed driver's view, window frame and dash locked together.
      suspension.copy(chassis.quaternion)
      chassis.quaternion.identity()
      for (const part of hidden) part.visible = false
      try {
        renderer.render(world, camera)
      } finally {
        chassis.quaternion.copy(suspension)
        for (const part of hidden) part.visible = true
        root.visible = false
      }
    } else renderer.render(world, camera)
    const { mirror, hz } = profiles[quality.level]
    if (target.height !== mirror) {
      target.setSize(mirror * 4, mirror)
      lastMirror = -1
    }
    if (race.time < lastMirror || race.time - lastMirror >= 1 / hz - 1e-6) {
      rear.position.set(0, 1.19, 2.34).applyQuaternion(root.quaternion).add(root.position)
      rear.quaternion.copy(root.quaternion).multiply(rearRotation)
      const previousTarget = renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      renderer.shadowMap.autoUpdate = false
      updateRoad(rear)
      renderer.render(world, rear)
      renderer.shadowMap.autoUpdate = true
      renderer.setRenderTarget(previousTarget)
      // Advance by complete periods without rendering backlogged frames.
      lastMirror =
        lastMirror < 0 || race.time < lastMirror
          ? race.time
          : lastMirror + Math.floor((race.time - lastMirror + 1e-6) * hz) / hz
    }
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(interior, eye)
    renderer.autoClear = true
  }
}

function gtInterior(interior: T.Scene, glass: T.Material, pigment: T.Color) {
  const wheel = makeWheel()
  wheel.root.position.set(0, -0.262, -0.434)
  wheel.root.rotation.x = -0.21
  interior.add(wheel.root)
  const screen = instruments()
  const suede = cloth(false),
    carbon = cloth(true)
  const black = standard(0x090b0e),
    rubber = standard(0x15161a, 0.87)
  const steel = standard(0x777c81, 0.38, 0.8),
    cage = standard(0x32383e, 0.32, 0.65)
  const orange = standard(0xf33c0a, 0.34, 0.41)
  const red = standard(0xc72a0c, 0.39, 0.2)
  const paint = standard(0xffffff, 0.21, 0.48)
  const dark = new T.MeshBasicMaterial({ color: 0x06080a })
  function put(geo: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) {
    const obj = new T.Mesh(geo, m)
    obj.position.set(x, y, z)
    interior.add(obj)
    return obj
  }
  function box(m: T.Material, at: V, w: number, h: number, d: number, r = 0.004) {
    return put(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), m, ...at)
  }
  function beam(m: T.Material, a: V, b: V, r: number, r2 = r, segments = 16) {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b),
      mid = p.clone().lerp(q, 0.5)
    const rod = put(new T.CylinderGeometry(r2, r, p.distanceTo(q), segments), m, mid.x, mid.y, mid.z)
    rod.quaternion.setFromUnitVectors(up, q.sub(p).normalize())
    return rod
  }
  function plane(m: T.Material, at: V, w: number, h: number, pitch = 0) {
    const obj = put(new T.PlaneGeometry(w, h), m, ...at)
    obj.rotation.x = pitch
    return obj
  }
  function tube(m: T.Material, points: V[], radius: number) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    put(new T.TubeGeometry(curve, 36, radius, 8, false), m, 0, 0, 0)
  }

  // Windshield surround, welded cage, door bar and webbing.
  box(black, [0.29, 0.248, -0.18], 1.62, 0.15, 0.48, 0.042)
  beam(cage, [-0.38, 0.175, -0.36], [1.02, 0.175, -0.36], 0.032)
  beam(black, [-0.39, 0.152, -0.393], [1.08, 0.152, -0.393], 0.016)
  for (const [near, far] of [
    [-0.314, -0.496],
    [0.93, 1.105],
  ]) {
    const d = Math.sign(near)
    beam(rubber, [near, 0.213, -0.301], [far, -0.242, -0.91], 0.054, 0.075)
    beam(black, [near - d * 0.034, 0.206, -0.366], [far - d * 0.049, -0.19, -0.93], 0.026, 0.039)
    beam(paint, [near + d * 0.036, 0.196, -0.331], [far + d * 0.046, -0.196, -0.868], 0.046, 0.06)
    beam(cage, [near - d * 0.021, 0.194, -0.277], [far - d * 0.029, -0.314, -0.786], 0.03)
    beam(black, [near - d * 0.021, 0.194, -0.277], [far - d * 0.029, -0.314, -0.786], 0.027, 0.027)
    beam(steel, [far, -0.214, -0.882], [near, 0.18, -0.366], 0.003)
  }
  box(suede, [-0.436, -0.36, -0.26], 0.105, 0.36, 1, 0.028)
  box(black, [-0.48, -0.218, -0.774], 0.165, 0.135, 0.28, 0.05)
  beam(cage, [-0.376, -0.28, 0.14], [-0.482, -0.176, -0.82], 0.031)
  for (let j = 0; j < 7; j++) {
    const z = -0.069 - 0.055 * j
    box(black, [-0.401, -0.017, z], 0.006, 0.4, 0.017, 0.002).rotation.x = -0.19
  }
  for (let j = 0; j < 6; j++) box(rubber, [-0.403, 0.126 - j * 0.055, -0.175], 0.005, 0.017, 0.44, 0.001)
  // Hood bulges, central wiper and washer hose, beyond the glass.
  box(paint, [0.34, -0.291, -1.57], 1.67, 0.115, 1.44, 0.056).rotation.x = -0.055
  for (const x of [-0.402, 1.08]) {
    const fender = put(new T.SphereGeometry(1, 36, 24), paint, x, -0.28, -1.65)
    fender.scale.set(0.19, 0.114, 0.72)
    for (let i = 0; i < 5; i++) box(black, [x, -0.171, -1.58 - 0.042 * i], 0.145, 0.008, 0.022)
  }
  beam(black, [-0.38, -0.156, -0.976], [0.36, -0.135, -1.04], 0.008, 0.005)
  beam(cage, [-0.382, -0.151, -0.984], [0.02, -0.134, -1.035], 0.004)
  beam(black, [-0.02, -0.136, -1.039], [0.736, -0.122, -1.037], 0.006)
  beam(steel, [-0.38, -0.172, -0.968], [-0.38, -0.144, -0.968], 0.012)

  // Curved dashboard loft. Its top rolls into a stitched brow over the LCD.
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const profile = [
    [-0.99, -0.17],
    [-0.91, -0.168],
    [-0.77, -0.176],
    [-0.692, -0.181],
    [-0.652, -0.19],
    [-0.629, -0.216],
    [-0.627, -0.238],
    [-0.65, -0.255],
    [-0.69, -0.265],
    [-0.72, -0.58],
  ]
  const span = (x: number, i: number): V => {
    const [z, y] = profile[i]
    const bulge = Math.exp(-Math.pow(Math.abs(x) / 0.153, 4))
    const w = Math.min(1, i / 3)
    return [
      x,
      y + 0.091 * bulge * w - 0.024 * Math.abs(x),
      z + w * (0.048 * bulge + 0.06 * Math.cos(3.9 * (x - 0.09))),
    ]
  }
  const rows = profile.length
  for (let k = 0; k <= 96; k++)
    for (let i = 0; i < rows; i++) {
      const n = k * rows + i
      positions.push(...span(-0.56 + k * 0.0185, i))
      uv.push(k / 96, i / rows)
      if (i > 0 && k > 0) indices.push(n - rows - 1, n - rows, n, n - rows - 1, n, n - 1)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  put(geo, suede, 0, 0, 0)
  for (const i of [4, 6, 7]) {
    const path = Array.from({ length: 60 }, (_, j) => span(-0.522 + j * 0.028, i))
    tube(i === 4 ? rubber : i === 6 ? orange : black, path, i === 7 ? 0.007 : 0.0016)
  }
  box(carbon, [0.273, -0.37, -0.59], 1.48, 0.26, 0.088, 0.022)
  // Carbon instrument pod, anodised shoulder, recessed gasket and four
  // hex-socket fasteners. Mount the LCD in the clear span above the column.
  const dashPitch = -0.27
  box(black, [0, -0.215, -0.606], 0.26, 0.141, 0.085, 0.018).rotation.x = dashPitch
  box(carbon, [0, -0.21, -0.563], 0.242, 0.12, 0.017, 0.01).rotation.x = dashPitch
  box(cage, [0, -0.21, -0.553], 0.207, 0.095, 0.011, 0.005).rotation.x = dashPitch
  box(black, [0, -0.209, -0.547], 0.203, 0.092, 0.005, 0.002).rotation.x = dashPitch
  plane(screen.material, [0, -0.21, -0.543], 0.194, 0.082, dashPitch)
  for (const side of [-1, 1])
    for (const edge of [-1, 1]) {
      const x = side * 0.11,
        y = -0.21 + edge * 0.04,
        z = -0.552 - edge * 0.011
      beam(steel, [x, y, z - 0.004], [x, y, z + 0.001], 0.004, 0.004, 12)
      beam(dark, [x, y, z], [x, y, z + 0.0015], 0.002, 0.002, 6)
    }
  beam(black, [0, -0.333, -0.63], [0, -0.277, -0.447], 0.062, 0.042)
  // Ducts and race electrics, finished with a printed carbon switch panel.
  for (const x of [-0.288, 0.248, 0.36]) {
    const y = -0.304
    beam(cage, [x, y, -0.584], [x, y, -0.532], 0.056, 0.051, 36)
    beam(steel, [x, y, -0.535], [x, y, -0.528], 0.049, 0.049, 36)
    beam(black, [x, y, -0.534], [x, y, -0.526], 0.046, 0.046, 36)
    for (let i = -3; i <= 3; i++) {
      const r = Math.sqrt(0.044 ** 2 - (i * 0.011) ** 2)
      box(cage, [x, y + i * 0.011, -0.524], 2 * r, 0.003, 0.012, 0.001).rotation.x = -0.3
    }
  }
  const label = stamp(1024, 184, (g) => {
    g.fillStyle = '#e7e7df'
    g.font = 'italic 900 110px Arial'
    if (hasGarage) {
      g.fillText('APEX', 4, 135)
    } else if (isClassic) {
      g.fillStyle = '#f3c380'
      g.fillText('Turbo', 4, 135)
    } else {
      g.fillText('XZ', 4, 135)
      g.fillStyle = '#fa5626'
      g.fillText('GT', 169, 135)
    }
    g.font = 'bold 38px Arial'
    g.fillStyle = '#ddd'
    g.fillText('CHASSIS     /     027', 405, 110)
  })
  plane(new T.MeshBasicMaterial({ map: label, transparent: true }), [0.587, -0.297, -0.537], 0.269, 0.049)
  box(carbon, [0.317, -0.449, -0.497], 0.262, 0.183, 0.062, 0.015).rotation.x = -0.25
  const panel = stamp(768, 432, (g) => {
    g.fillStyle = '#171a1d'
    g.fillRect(0, 0, 768, 432)
    g.fillStyle = '#ff5e2a'
    g.fillRect(0, 0, 768, 8)
    g.font = 'bold 30px Arial'
    g.textAlign = 'center'
    ;['IGN', 'START', 'WIPER', 'FAN', 'PIT', 'MAIN', 'PUMP', 'RADIO'].forEach((l, i) => {
      g.fillStyle = i === 1 ? '#ffbc6e' : '#eeeeea'
      g.fillText(l, 96 + (i % 4) * 192, 52 + Math.floor(i / 4) * 215)
    })
  })
  plane(new T.MeshStandardMaterial({ map: panel }), [0.317, -0.444, -0.461], 0.24, 0.135, -0.25)
  for (let i = 0; i < 8; i++) {
    const x = 0.227 + (i % 4) * 0.06,
      y = -0.416 - Math.floor(i / 4) * 0.063,
      z = -0.465 + Math.floor(i / 4) * 0.017
    beam(steel, [x, y, z - 0.007], [x, y, z + 0.006], 0.019, 0.017, 24)
    beam(i === 1 ? red : i === 0 ? orange : black, [x, y, z + 0.006], [x, y + 0.002, z + 0.012], 0.015, 0.014)
    if (i !== 1) beam(steel, [x, y, z + 0.012], [x, y + 0.011, z + 0.027], 0.002, 0.004)
  }

  // One live rear camera. Mirrored UVs on the glass put traffic on the same
  // side as the driver's real view. The smaller door mirror samples its left edge.
  function mirror(at: V, w: number, h: number, u: number, span: number, yaw: number) {
    const [x, y, z] = at
    const frame = box(black, at, w + 0.024, h + 0.023, 0.031, 0.014)
    frame.rotation.y = yaw
    const surface = plane(glass, [x + 0.016 * Math.sin(yaw), y, z + 0.016 * Math.cos(yaw)], w, h)
    surface.rotation.y = yaw
    const uv = surface.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, u + span * (1 - uv.getX(i)))
  }
  beam(black, [0.29, 0.21, -0.385], [0.29, 0.209, -0.616], 0.012)
  beam(black, [0.29, 0.21, -0.616], [0.29, 0.155, -0.59], 0.012)
  mirror([0.304, 0.152, -0.577], 0.26, 0.065, 0, 1, -0.105)
  beam(black, [-0.467, -0.194, -0.76], [-0.632, -0.13, -0.736], 0.018)
  box(paint, [-0.623, -0.094, -0.746], 0.208, 0.121, 0.083, 0.038).rotation.y = 0.55
  mirror([-0.604, -0.094, -0.714], 0.159, 0.082, 0.49, 0.51, 0.55)
  return (race: Race) => {
    paint.color.copy(pigment)
    wheel.setTurn(clamp(-race.player.steer * 11, -1.25, 1.25))
    screen.update(race)
  }
}

function windscreen(interior: T.Scene) {
  // The glass is transparent. Fine dust lights up only when looking into
  // the sun, leaving a clear swept area in the middle of the windshield.
  const sheen = stamp(768, 384, (g) => {
    g.scale(0.5, 0.5)
    const tint = g.createLinearGradient(0, 0, 0, 768)
    tint.addColorStop(0, '#345273ee')
    tint.addColorStop(0.17, '#27557c65')
    tint.addColorStop(0.54, '#9ec6e505')
    tint.addColorStop(1, '#e7b17856')
    g.fillStyle = tint
    g.fillRect(0, 0, 1536, 768)
    let seed = 31
    for (let i = 0; i < 6600; i++) {
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      const x = random() * 1536,
        y = random() * 768
      if (Math.hypot(x - 541, y - 804) < 617 && random() < 0.94) continue
      g.fillStyle = random() < 0.27 ? '#5a483da1' : '#ffebbddd'
      g.fillRect(x, y, random() * 2 + 0.4, 0.4 + random() * 1.7)
    }
  })
  const film = new T.MeshBasicMaterial({
    map: sheen,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const screen = new T.Mesh(new T.PlaneGeometry(2.41, 1.18), film)
  screen.position.set(0.15, 0.12, -0.89)
  interior.add(screen)
  return film
}
