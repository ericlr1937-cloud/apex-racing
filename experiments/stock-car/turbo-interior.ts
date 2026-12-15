import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { stamp } from './track'
import { clamp, type Race } from './race'
import { makeHands } from './wheel'
import { turboGauges } from './turbo-gauges'
import { batchTrim } from './cabin-batch'

const tau = Math.PI * 2
type Point = [number, number, number]
const trim = (color: number, roughness = 0.65, metalness = 0.02) =>
  new T.MeshStandardMaterial({ color, roughness, metalness })
function put(parent: T.Object3D, g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) {
  const mesh = new T.Mesh(g, m)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
function pad(
  parent: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0
) {
  const g = r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d)
  if (m instanceof T.MeshStandardMaterial && m.normalMap) {
    const { uv, position, normal } = g.attributes
    for (let i = 0; i < uv.count; i++) {
      const u = Math.abs(normal.getX(i)) > 0.72 ? position.getZ(i) : position.getX(i)
      const v = Math.abs(normal.getY(i)) > 0.72 ? position.getZ(i) : position.getY(i)
      uv.setXY(i, u / 260, v / 260)
    }
  }
  return put(parent, g, m, x, y, z)
}
function barrel(
  parent: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  depth: number,
  r2 = r
) {
  return put(parent, new T.CylinderGeometry(r, r2, depth, 40).rotateX(Math.PI / 2), m, x, y, z)
}
function sweep(parent: T.Object3D, m: T.Material, p: Point[], r: number, steps = 32) {
  const curve = new T.CatmullRomCurve3(p.map((x) => new T.Vector3(...x)))
  return put(parent, new T.TubeGeometry(curve, steps, r, 8, false), m, 0, 0, 0)
}
function badge(leather: T.MeshStandardMaterial) {
  // Debossed, monochrome pad, like the unpainted horn button of the
  // three-spoke wheel. This is an original stylised relief.
  const map = stamp(512, 512, (g) => {
    g.fillStyle = '#19191b'
    g.fillRect(0, 0, 512, 512)
    g.translate(256, 251)
    for (const [dy, colour] of [
      [3, '#5b5854'],
      [-1, '#0b0a09'],
    ] as const) {
      g.save()
      g.translate(0, dy)
      g.strokeStyle = g.fillStyle = colour
      g.lineWidth = 4
      g.stroke(
        new Path2D(
          'M-68 -69Q0 -90 68 -69L65 7Q62 66 0 90Q-62 66 -65 7ZM-66 -42H66M0 -42V-13M0 36V87M-64 6H-22M22 6H64M-21 -13H21V12Q22 28 0 37Q-22 28 -21 12Z'
        )
      )
      g.font = 'bold 20px Arial'
      g.textAlign = 'center'
      g.fillText('PORSCHE', 0, -51)
      for (const sign of [-1, 1]) {
        for (const y of [15, 31]) g.fillRect(sign * 25, -sign * y - 3, sign * (y === 15 ? 35 : 31), 7)
        for (const y of [0, 13, 26]) {
          g.save()
          g.translate(-sign * 43, sign * (y - 31) + (sign < 0 ? 9 : 0))
          g.scale(sign === 1 ? 1 : -0.8, 1)
          g.stroke(new Path2D('M-14 5L12 -4M-6 1L-10 -4M4 -1L0 -7'))
          g.restore()
        }
      }
      g.stroke(new Path2D('M-10 19L-5 11L-14 3M-6 10Q10 18 6 5L-7 -3L-13 1M4 12L13 18L5 27M9 10Q18 9 14 -2'))
      g.restore()
    }
  })
  return new T.MeshStandardMaterial({
    map,
    normalMap: leather.normalMap,
    normalScale: new T.Vector2(0.38, 0.38),
    roughness: 0.58,
  })
}
function makeSteering(
  parent: T.Group,
  black: T.Material,
  ebony: T.Material,
  leather: T.MeshStandardMaterial
) {
  const column = new T.Group()
  column.position.set(-305, 796, -201)
  column.rotation.x = -0.305
  parent.add(column)
  const wheel = new T.Group()
  column.add(wheel)
  barrel(column, black, 0, 0, -123, 39, 176, 43)
  barrel(column, ebony, 0, 0, -58, 43, 41)
  for (const side of [-1, 1]) {
    sweep(
      column,
      ebony,
      [
        [side * 43, 0, -75],
        [side * 102, -6, -73],
        [side * 190, 12, -56],
        [side * 214, 13, -47],
      ],
      5
    )
    pad(column, black, side * 203, 14, -48, 51, 18, 20, 7).rotation.z = side * 0.12
    for (let k = 0; k < 4; k++) pad(column, ebony, side * (215 + 3 * k), 15, -47, 1.5, 18, 20, 1)
  }
  const rim = new T.TorusGeometry(177, 15, 32, 192)
  const { uv, position } = rim.attributes
  for (let i = 0; i < uv.count; i++) {
    const a = uv.getX(i) * tau
    const bulge = 1.7 * Math.pow(Math.abs(Math.cos(a)), 24)
    position.setZ(i, position.getZ(i) * (1.04 + bulge * 0.04))
    uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 0.36)
  }
  rim.computeVertexNormals()
  put(wheel, rim, leather, 0, 0, 0)
  put(wheel, new T.TorusGeometry(164.6, 0.9, 6, 176), ebony, 0, 0, 8.8)
  const stitch = trim(0x685044, 0.88)
  for (let i = 0; i < 184; i++) {
    const a = (tau * i) / 184
    const thread = put(
      wheel,
      new T.BoxGeometry(3.8, 0.69, 0.65),
      stitch,
      165.5 * Math.cos(a),
      165.5 * Math.sin(a),
      10
    )
    thread.rotation.z = a + 1.12
  }
  // Three pressed spokes behind the padded T-shaped crash pad.
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const spoke = new T.Group()
    spoke.rotation.z = a
    wheel.add(spoke)
    pad(spoke, black, 122, 0, -12, 101, 37, 17, 7).rotation.y = -0.2
    pad(spoke, ebony, 77, 0, -8, 90, 63, 40, 10)
    pad(spoke, leather, 77, 0, 4, 81, 60, 25, 9)
    batchTrim(spoke)
  }
  barrel(wheel, ebony, 0, 0, 5, 68, 33, 73)
  put(wheel, new T.TorusGeometry(65, 3.6, 14, 100), black, 0, 0, 22)
  barrel(wheel, leather, 0, 0, 23, 63.8, 5, 65)
  put(wheel, new T.CircleGeometry(62.7, 96), badge(leather), 0, 0, 26)
  batchTrim(wheel)
  batchTrim(column)
  const arms = makeHands(column, wheel, true)
  return (steer: number) => {
    const angle = clamp(-steer * 11, -1.25, 1.25)
    wheel.rotation.z = angle
    for (const pose of arms) pose(angle)
  }
}

function switchgear(parent: T.Group, black: T.Material, ebony: T.Material, metal: T.Material) {
  const panel = new T.Group()
  parent.add(panel)
  panel.position.set(0, 652, -424)
  panel.rotation.x = -0.082
  pad(panel, ebony, 0, 0, -31, 1300, 118, 54, 13)
  const legend = stamp(1536, 128, (g) => {
    g.fillStyle = '#121112'
    g.fillRect(0, 0, 1536, 128)
    g.fillStyle = '#c6c4b6'
    g.textAlign = 'center'
    g.font = 'bold 17px Arial'
    for (const [i, tx] of ['DEF', 'FAN', 'LIGHTS', 'TEMP'].entries()) {
      g.fillText(tx, 77 + i * 68, 30)
      g.fillRect(58 + i * 68, 42, 41, 3)
    }
    for (const y of [29, 66, 102]) {
      g.fillStyle = '#d2cabc'
      g.fillRect(335, y - 8, 358, 4)
      g.fillStyle = '#020203'
      g.fillRect(337, y, 353, 10)
      for (let j = 0; j < 11; j++) {
        g.fillStyle = j > 6 && y > 75 ? '#ef422b' : '#e3d8c8'
        g.fillRect(363 + j * 29, y - 15, 2, 6)
      }
    }
    g.fillStyle = '#b8d3db'
    g.fillText('FRESH AIR', 414, 55)
    g.fillStyle = '#d7543b'
    g.fillText('HEAT', 648, 95)
    g.fillStyle = '#272423'
    g.fillRect(751, 1, 391, 124)
    g.fillStyle = '#020305'
    g.fillRect(759, 9, 375, 110)
    g.fillStyle = '#293233'
    g.fillRect(812, 20, 264, 61)
    g.fillStyle = '#f5eed2'
    g.font = 'bold 14px Arial'
    g.fillText('88    90    92    94    96    98    100    104    108', 944, 39)
    for (let j = 0; j < 55; j++) g.fillRect(828 + j * 4.3, 50, 1, j % 5 === 0 ? 14 : 7)
    g.fillStyle = '#ed8628'
    g.fillRect(898, 20, 4, 60)
    g.fillStyle = '#f7ebcf'
    g.fillText('BLAUPUNKT', 940, 100)
    g.fillStyle = '#1e58a8'
    g.beginPath()
    g.arc(882, 94, 6, 0, tau)
    g.fill()
    g.font = 'italic 700 60px Georgia'
    g.fillStyle = '#b6b1a3'
    g.fillText('turbo', 1377, 77)
  })
  put(
    panel,
    new T.PlaneGeometry(801, 67),
    new T.MeshStandardMaterial({ map: legend, roughness: 0.56 }),
    119,
    6,
    -3
  )
  for (let i = 0; i < 3; i++) pad(panel, black, [-37, 43, -62][i], 23 - i * 19, 4, 21, 10, 15, 3)
  for (const x of [-594, -545, -491, -241, -183, -147, -111, 128, 303, 451]) {
    const r = x < -450 ? 18 : 13
    barrel(panel, black, x, 4, -1, r + 4, 13)
    barrel(panel, metal, x, 4, 6, r, 7)
    barrel(panel, ebony, x, 4, 14, r, 17, r - 2)
    barrel(panel, x === -545 ? trim(0xa51b09, 0.26) : black, x, 4, 23, r - 2, 3)
    if (x === -545) {
      const icon = stamp(96, 96, (g) => {
        g.fillStyle = '#9a2215'
        g.fillRect(0, 0, 96, 96)
        g.strokeStyle = 'white'
        g.lineWidth = 6
        g.stroke(new Path2D('M48 14L83 70H13Z'))
      })
      put(panel, new T.CircleGeometry(14, 32), new T.MeshBasicMaterial({ map: icon }), x, 4, 25)
    }
  }
  for (let i = 0; i < 5; i++) pad(panel, metal, 160 + i * 27, -21, 3, 23, 8, 19, 2)
  batchTrim(panel)
}

// H-series 911. Units are millimetres in the Lionsharp body frame,
// +Z rearwards. The two cameras share the exact same eye point.
export function turboInterior(scene: T.Scene, glass: T.Material, seat: T.Vector3, grain?: T.Texture) {
  const body = new T.Group()
  body.scale.setScalar(0.001)
  body.position.copy(seat).negate()
  scene.add(body)
  const black = trim(0x100f10, 0.72),
    ebony = trim(0x282528, 0.56),
    metal = trim(0x908e87, 0.34, 0.85)
  const hide = trim(0x985831, 0.58)
  // Fixed cabin-space occlusion under the brow, at the A pillars and below
  // the knee bar. Avoid spending a second shadow map on the cabin.
  hide.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vCabin;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvCabin = position * .001;'
      )
    shader.fragmentShader =
      'varying vec3 vCabin;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float side = smoothstep(.49,.70,abs(vCabin.x));
      float skylight = smoothstep(.65,.87,vCabin.y);
      float footwell = smoothstep(.52,.79,vCabin.y);
      float wrapped = smoothstep(-.55,-.39,vCabin.z);
      outgoingLight *= (.18+.31*footwell+.61*skylight)*(1.-.67*side)*(.58+.42*max(wrapped,skylight));
      #include <opaque_fragment>`
      )
  }
  const leather = trim(0x262326, 0.46)
  if (grain) {
    grain.wrapS = grain.wrapT = T.RepeatWrapping
    grain.anisotropy = 4
    hide.normalMap = leather.normalMap = grain
    hide.normalScale.set(0.62, 0.62)
    leather.normalScale.set(0.55, 0.55)
  }
  const ox = -305
  const panel = new T.Group()
  body.add(panel)
  panel.position.set(ox, 806, -464)
  panel.rotation.x = -0.25
  const felt = trim(0x070709, 0.96)
  felt.envMapIntensity = 0.15
  pad(panel, felt, 0, -18, -23, 544, 171, 44, 21)
  const update = turboGauges(panel)
  batchTrim(panel)
  // Wrapped brow curls over the instruments and runs unbroken to the door.
  const profile = [
    [-772, 849, 0],
    [-692, 849, 0.16],
    [-566, 844, 0.86],
    [-494, 842, 1],
    [-453, 839, 1],
    [-433, 835, 1],
    [-424, 828, 1],
    [-420, 818, 1],
    [-422, 806, 1],
    [-430, 796, 1],
    [-450, 792, 1],
    [-496, 789, 1],
    [-542, 744, 0],
  ]
  const section = (x: number, k: number): Point => {
    const [z, y, s] = profile[k]
    const d = Math.abs(x - ox)
    const arch = Math.sqrt(Math.max(0, 1 - (d / 292) ** 2))
    const weight = 1 / (1 + Math.exp((d - 268) / 9))
    const rise = weight * (63 + 32 * arch)
    const under = clamp((k - 5) / 5, 0, 1)
    const lift = s * rise * (0.73 + under * 0.27)
    const drop = under * (1 - weight) * 86
    return [
      x,
      y + lift - drop,
      z + s * (weight * 22 - 24 * Math.cos((x - 60) * 0.005)) + 0.00032 * x * x * Math.max(0, 1 - k * 0.4),
    ]
  }
  const pos: number[] = [],
    tex: number[] = [],
    indices: number[] = []
  const rows = profile.length
  for (let j = 0; j <= 220; j++) {
    const x = -692 + j * 6.3
    let v = 0
    for (let k = 0; k < rows; k++) {
      const id = j * rows + k
      const p = section(x, k)
      if (k) {
        const prev = section(x, k - 1)
        v += Math.hypot(p[1] - prev[1], p[2] - prev[2])
      }
      pos.push(...p)
      tex.push(x / 296, v / 296)
      if (k && j) indices.push(id - rows - 1, id - rows, id, id - rows - 1, id, id - 1)
    }
  }
  const shell = new T.BufferGeometry()
  shell.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  shell.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  shell.setIndex(indices)
  shell.computeVertexNormals()
  put(body, shell, hide, 0, 0, 0)
  const welt = trim(0x794024, 0.78)
  sweep(
    body,
    welt,
    Array.from({ length: 145 }, (_, j) => section(-670 + j * 9.3, 7)),
    1.4,
    236
  )
  // Windscreen base, demister slots and the recessed fascia.
  pad(body, black, 0, 540, -578, 1370, 479, 145, 24)
  pad(body, black, 0, 810, -685, 1150, 62, 158, 21)
  for (const x of [-310, 310]) {
    pad(body, black, x, 851, -652, 249, 3, 27, 1)
    for (let i = 0; i < 14; i++) pad(body, ebony, x + 16 * i - 104, 853, -652, 2, 3, 25)
  }
  pad(body, hide, 0, 593, -466, 1309, 50, 117, 19)
  pad(body, ebony, 0, 503, -513, 1360, 146, 129, 14)
  const weave = stamp(384, 384, (g) => {
    g.fillStyle = '#603826'
    g.fillRect(0, 0, 384, 384)
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 384; i += 96) {
        g.fillStyle = '#0a0a0bd6'
        g.fillRect(i + 18, 0, 44, 384)
        g.fillStyle = '#423325'
        g.fillRect(i + 25, 0, 4, 384)
        g.fillStyle = '#c9af8380'
        g.fillRect(i, 0, 3, 384)
        g.fillRect(i + 8, 0, 2, 384)
        g.fillStyle = '#882816'
        g.fillRect(i + 54, 0, 4, 384)
      }
      g.translate(384, 0)
      g.rotate(Math.PI / 2)
    }
  })
  const tartan = new T.MeshStandardMaterial({ map: weave })
  for (const side of [-1, 1]) {
    pad(body, black, side * 687, 597, 10, 82, 459, 960, 29)
    pad(body, hide, side * 665, 788, 55, 80, 86, 810, 22)
    pad(body, ebony, side * 665, 835, 55, 76, 15, 813, 7)
    pad(body, tartan, side * 642, 613, 0, 6, 262, 954)
    pad(body, hide, side * 606, 578, -21, 78, 48, 506, 20)
    sweep(
      body,
      ebony,
      [
        [side * 651, 609, -198],
        [side * 596, 631, -196],
        [side * 601, 699, -158],
        [side * 641, 716, -148],
      ],
      11
    )
    pad(body, ebony, side * 632, 781, -220, 16, 50, 99, 6)
    for (const k of [-1, 1])
      pad(body, black, side * 620, 781, -219 + k * 21, 16, 27, 28, 4).rotation.z = -0.13
  }
  batchTrim(body)
  switchgear(body, black, ebony, metal)
  const turn = makeSteering(body, black, ebony, leather)
  const rear = new T.Group()
  rear.position.set(-6, 1175, -312)
  rear.rotation.y = -0.143
  body.add(rear)
  pad(rear, black, 0, 0, 0, 233, 68, 23, 11)
  pad(rear, ebony, 0, -35, -1, 36, 8, 13, 3)
  sweep(
    rear,
    black,
    [
      [0, 0, -7],
      [0, 23, -33],
      [0, 53, -13],
      [0, 78, 60],
    ],
    7
  )
  batchTrim(rear)
  function mirror(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    r: number,
    yaw: number,
    u: number,
    span: number
  ) {
    const shape = new T.Shape()
    shape.moveTo(-w / 2 + r, -h / 2)
    shape.lineTo(w / 2 - r, -h / 2)
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
    shape.lineTo(w / 2, h / 2 - r)
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
    shape.lineTo(-w / 2 + r, h / 2)
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
    shape.lineTo(-w / 2, -h / 2 + r)
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
    const geo = new T.ShapeGeometry(shape)
    const { position, uv } = geo.attributes
    for (let j = 0; j < position.count; j++)
      uv.setXY(j, u + span * (0.5 - position.getX(j) / w), 0.5 + position.getY(j) / h)
    put(parent, geo, glass, x, y, z).rotation.y = yaw
  }
  mirror(rear, 0, 0, 12, 220, 55, 7, 0, 0, 1)
  mirror(body, -875, 873, -450, 148, 96, 10, 0.22, 0.56, 0.44)
  return (race: Race) => {
    turn(race.player.steer)
    update(race)
  }
}
