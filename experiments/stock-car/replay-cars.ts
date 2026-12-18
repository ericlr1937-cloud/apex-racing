import * as T from 'three'
import { stamp } from './track'
import { car, clamp, course, finish, wrap } from './race'
import { setRoadPose } from './pose'
import { field } from './replay-timing'
import { distanceCars, patternFor } from './grid-distance'
import { gridDecals } from './grid-decals'
import { preparePortrait } from './mclaren'
import { fitFormulaHelmet, removeBakedHelmet } from './racing-helmet'
import { bodyPaint, racingSurfaces, pitReflections } from './grid-materials'

// Each team has its own body, flank, pinstripe and trim. Teammates share
// body materials and meshes. The lettering atlas also carries each number.
const teams = [
  {
    cars: [81, 4],
    name: 'McLaren',
    cn: '迈凯伦',
    colors: [0xff7b0a, 0x101216, 0x292d32, 0x16181c],
    sweep: 0.53,
  },
  {
    cars: [63, 12],
    name: 'Mercedes',
    cn: '梅赛德斯',
    colors: [0x171a1c, 0xc3cbd0, 0x00e2be, 0x00d0aa],
    sweep: 0.37,
  },
  {
    cars: [1, 30],
    name: 'Red Bull',
    cn: '红牛',
    colors: [0x152349, 0xe7183d, 0xffc300, 0xffce26],
    sweep: 0.72,
  },
  {
    cars: [44, 16],
    name: 'Ferrari',
    cn: '法拉利',
    colors: [0xc5091d, 0xfffdf8, 0x16161a, 0x211c20],
    sweep: 0.65,
  },
  {
    cars: [6, 22],
    name: 'Racing Bulls',
    cn: '红牛二队',
    colors: [0xfaf9f0, 0x153ed8, 0xef1944, 0x062070],
    sweep: 0.4,
  },
  {
    cars: [23, 55],
    name: 'Williams',
    cn: '威廉姆斯',
    colors: [0x0855eb, 0x0b173a, 0xe0edff, 0xfefeff],
    sweep: 0.47,
  },
  { cars: [31, 87], name: 'Haas', cn: '哈斯', colors: [0xe5eaec, 0x202022, 0xf61818, 0xd81422], sweep: 0.28 },
  {
    cars: [27, 5],
    name: 'Sauber',
    cn: '索伯',
    colors: [0x62ff01, 0x111415, 0xeffdd6, 0x151717],
    sweep: 0.32,
  },
  {
    cars: [14, 18],
    name: 'Aston Martin',
    cn: '阿斯顿·马丁',
    colors: [0x007060, 0x042a26, 0xcdff30, 0xf4fff0],
    sweep: 0.5,
  },
  {
    cars: [10, 7],
    name: 'Alpine',
    cn: '阿尔派',
    colors: [0x1261cc, 0xff88bd, 0xffedf9, 0xffffff],
    sweep: 0.39,
  },
]
export const teamOf = (n: number) => teams.find((team) => team.cars.includes(n))!
export const stripeOf = (n: number) => {
  const colors = teamOf(n).colors
  return '#' + colors[n === 63 || n === 12 ? 2 : 0].toString(16).padStart(6, '0')
}
const detailedRange = (compact: boolean, fov: number) =>
  compact ? 12 : clamp(6.5 / Math.tan((fov * Math.PI) / 360), 15, 29)

export function buildGrid(
  scene: T.Group,
  template: T.Group,
  packed: Uint8Array,
  compact: boolean,
  probe: ReturnType<typeof pitReflections>,
  portrait?: T.Group,
  filmHelmets = false,
) {
  const { tyres, triColour } = racingSurfaces(template, probe)
  // The film uses a separate copy, leaving the interactive replay's meshes intact.
  const fieldCar = filmHelmets ? template.clone(true) : template
  if (filmHelmets) removeBakedHelmet(fieldCar.getObjectByName('Chassis')!)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.4, 7),
    new T.MeshBasicMaterial({
      map: stamp(128, 256, (g) => {
        const fade = g.createRadialGradient(0, 0, 27, 0, 0, 64)
        fade.addColorStop(0, '#000e')
        fade.addColorStop(0.5, '#0008')
        fade.addColorStop(1, '#0000')
        g.translate(64, 128)
        g.scale(1, 2)
        g.fillStyle = fade
        g.fillRect(-64, -64, 128, 128)
      }),
      depthWrite: false,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.014
  const paints = new Map<string, T.MeshStandardMaterial>()
  const [mid, far] = distanceCars(scene, packed, field.length)
  const grid = field.map((c) => {
    const team = teamOf(c.number)
    const root = new T.Group()
    const closeUp = c.number === 81 && portrait ? preparePortrait(portrait, [...c.stops.keys()]) : undefined
    const model = fieldCar.clone(true)
    const chassis = model.getObjectByName('Chassis')
    const wheels = ['FL', 'FR', 'RL', 'RR'].map((id) => model.getObjectByName('Wheel_' + id)!)
    const pivots = ['FL', 'FR'].map((id) => model.getObjectByName('Steer_' + id)!)
    const numbers = gridDecals(c.number, team.name)
    const pattern = patternFor(team.name)
    const rubber = new T.MeshStandardMaterial()
    const sidewalls: T.Mesh[] = []
    const colors = team.colors.map((color) => new T.Color(color))
    model.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return
      const material = obj.material as T.MeshStandardMaterial
      obj.castShadow = true
      obj.receiveShadow = true
      if (material.name === 'Rubber') sidewalls.push(obj)
      else if (material.name === 'Rim' && team.name === 'McLaren' && triColour) obj.material = triColour
      else if (material.name === 'paint') {
        if (!paints.has(team.name)) paints.set(team.name, bodyPaint(material, team, probe))
        obj.material = paints.get(team.name)!
      } else if (material.name === 'Numbers') obj.material = numbers
      else if (material.name === 'Pearl' || material.name === 'Gold') {
        obj.material = material.clone()
        obj.material.color.setHex(
          material.name === 'Pearl' ? team.colors[3] : c.number === team.cars[0] ? 0x161a1b : 0xdcff00,
        )
      } else if (material.name === 'Compound') obj.material = rubber
    })
    if (filmHelmets) {
      fitFormulaHelmet(chassis!, c.number, team.colors, c.number === team.cars[1])
      if (closeUp && portrait) {
        const pilot = portrait.getObjectByName('Driver')!
        removeBakedHelmet(pilot)
        fitFormulaHelmet(pilot, c.number, team.colors, false)
      }
    }
    root.add(shadow.clone())
    scene.add(root)
    const state = car(finish, 0, 0)
    function move(travel: number, lateral: number, tyre: number, before: T.Vector3, after: T.Vector3) {
      state.s = finish + travel
      const bend = course(state.s)
      state.d = clamp(lateral, -bend.leftWall + 1.3, bend.rightWall - 1.3)
      setRoadPose(root, state)
      // Aim the chassis along the driven path, even on a cut across the
      // centreline. The three points also define the steering circle.
      const dx = after.x - before.x, dz = after.z - before.z
      const span = Math.hypot(dx, dz)
      const sin = Math.sin(bend.heading), cos = Math.cos(bend.heading)
      state.yaw = span > 0.3 ? Math.atan2(dz * sin - dx * cos, -dx * sin - dz * cos) : 0
      root.rotateY(state.yaw)
      const a = root.position
      const cross = (a.z - before.z) * dx - (a.x - before.x) * dz
      const rear = Math.hypot(a.x - before.x, a.z - before.z)
      const front = Math.hypot(after.x - a.x, after.z - a.z)
      const curvature = clamp(2 * cross / Math.max(1, span * rear * front), -.155, .155)
      angle = Math.atan(3.56 * curvature)
      // Small sprung body motion, independent of wheel contact, camera and
      // shadow. The symmetric time window remains deterministic after a seek.
      if (chassis) {
        const acceleration = (front - rear) / (.155 ** 2)
        chassis.rotation.x = clamp(acceleration * .00027, -.008, .006)
        chassis.rotation.z = clamp(-curvature * (span / .31) ** 2 * .00023, -.012, .012)
      }
      compound = tyre
      return span / .31
    }
    let angle = 0,
      compound = 0
    function lod(distance: number, detailed: boolean, featured: boolean) {
      if (closeUp && portrait) {
        if (featured) {
          if (model.parent) root.remove(model)
          if (!portrait.parent) root.add(portrait)
          closeUp(angle, state.s - finish, compound)
          return
        }
        if (portrait.parent) root.remove(portrait)
      }
      if (detailed) {
        if (!model.parent) root.add(model)
        for (const wheel of wheels) wheel.rotation.x = -(state.s - finish) / 0.36
        for (const pivot of pivots) pivot.rotation.y = angle
        rubber.color.setHex(compound ? 0xf8f7ec : 0xffcd20)
        for (const wall of sidewalls) wall.material = tyres[compound ? 1 : 0]
      } else {
        if (model.parent) root.remove(model)
        root.updateMatrix()
        const batch = distance < (compact ? 43 : 76) ? mid : far
        batch.submit(root.matrix, colors, team.sweep, pattern)
      }
    }
    return { c, root, state, move, lod }
  })
  const frustum = new T.Frustum()
  const clip = new T.Matrix4()
  const sphere = new T.Sphere(new T.Vector3(), 3.2)
  function submit(camera: T.PerspectiveCamera, focus: (typeof grid)[number], scale: number, portraitShot = false, portraitRange = 10) {
    const range = detailedRange(compact, camera.fov) * scale
    if (probe)
      probe.amount.value =
        1 - T.MathUtils.smoothstep(Math.abs(wrap(focus.state.s - finish + 510) - 510), 165, 385)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    mid.reset()
    far.reset()
    for (const rig of grid) {
      if (!rig.root.visible) continue
      sphere.center.copy(rig.root.position)
      const distance = sphere.center.distanceTo(camera.position)
      if (rig !== focus && (distance > (compact ? 185 : 370) || !frustum.intersectsSphere(sphere))) {
        rig.root.visible = false
        continue
      }
      rig.lod(distance, rig === focus || distance < range, portraitShot && rig === focus && distance < portraitRange)
    }
    mid.flush()
    far.flush()
  }
  return { grid, submit }
}
