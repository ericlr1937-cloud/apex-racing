import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stamp } from './track'

// Model in millimetres. +Z points towards the driver. A single scale on the
// carrier keeps the grip, switch and fastener dimensions in the same units.
const tau = Math.PI * 2
type Ink = CanvasRenderingContext2D
type Point = [number, number]
type Section = [x: number, y: number, z: number, width: number, height: number]

function fleck(g: Ink, contrast: number) {
  const image = g.getImageData(0, 0, g.canvas.width, g.canvas.height)
  let seed = 27
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 48271) % 2147483647
    const value = contrast * (seed / 2147483647 - 0.5)
    for (let j = 0; j < 3; j++) image.data[i + j] += value
  }
  g.putImageData(image, 0, 0)
}

function line(g: Ink, path: Point[], color: string, width: number, dash: number[] = []) {
  g.strokeStyle = color
  g.lineWidth = width
  g.setLineDash(dash)
  g.beginPath()
  for (const [x, y] of path) g.lineTo(x, y)
  g.stroke()
  g.setLineDash([])
}

function suede(g: Ink) {
  g.fillStyle = '#222329'
  g.fillRect(0, 0, 2048, 256)
  const nap = g.createLinearGradient(0, 0, 0, 256)
  nap.addColorStop(0, '#ffffff00')
  nap.addColorStop(0.18, '#92888815')
  nap.addColorStop(0.39, '#00000065')
  nap.addColorStop(0.45, '#0000007b')
  nap.addColorStop(0.63, '#ffffff00')
  g.fillStyle = nap
  g.fillRect(0, 0, 2048, 256)
  // Pile rubbed smooth at the two grips, with a dark contact area beneath each palm.
  for (const x of [512, 1536]) {
    const shade = g.createLinearGradient(x - 210, 0, x + 210, 0)
    for (const [p, c] of [
      [0, '#3c373400'],
      [0.18, '#6057555a'],
      [0.5, '#040408ff'],
      [0.82, '#6057555a'],
      [1, '#3c373400'],
    ] as const)
      shade.addColorStop(p, c)
    g.fillStyle = shade
    g.fillRect(x - 210, 0, 420, 256)
  }
  for (const x of [310, 727, 998, 1050, 1321, 1738]) {
    g.fillStyle = '#0c0c0e'
    g.fillRect(x - 2, 0, 4, 256)
    g.fillStyle = '#524f4d'
    g.fillRect(x - 3, 0, 1, 256)
  }
  g.fillStyle = '#111014'
  g.fillRect(0, 102, 2048, 12)
  for (let x = 0; x < 2048; x += 10) {
    line(
      g,
      [
        [x, 101],
        [x + 6, 114],
      ],
      '#ab5f39',
      2,
    )
    line(
      g,
      [
        [x + 6, 101],
        [x, 114],
      ],
      '#d29d6b',
      1.25,
    )
  }
  g.fillStyle = '#efece1'
  g.fillRect(1003, 0, 42, 256)
  g.fillStyle = '#de281a'
  g.fillRect(1008, 0, 32, 256)
  for (const x of [1008, 1040])
    line(
      g,
      [
        [x, 0],
        [x, 256],
      ],
      '#90201a',
      1.2,
      [5, 3],
    )
  fleck(g, 31)
}

// A common UV pattern for both hands. Each row wraps around a shaped part
// of the glove, so the seams and the prints stay registered when steering.
function gloveAtlas(g: Ink) {
  for (let i = 0; i < 4; i++) {
    g.save()
    g.translate(0, i * 256)
    g.fillStyle = i === 3 ? '#24252a' : '#181a20'
    g.fillRect(0, 0, 512, 256)
    for (let y = 4; y < 256; y += 5) {
      line(
        g,
        [
          [0, y],
          [512, y],
        ],
        '#fff2',
        0.8,
      )
    }
    const palm = i === 0,
      thumb = i === 1,
      suit = i === 3
    const panel: Point[] = palm
      ? [
          [-5, 73],
          [103, 69],
          [201, 95],
          [339, 106],
          [379, 119],
          [522, 124],
        ]
      : [
          [-5, 66],
          [155, 68],
          [276, 79],
          [390, 77],
          [530, 61],
        ]
    g.fillStyle = '#2e3137'
    g.beginPath()
    for (const [x, y] of panel) g.lineTo(x, y)
    g.lineTo(530, 177)
    g.lineTo(-5, 177)
    g.fill()
    for (let y = 122; y < 175; y += 6) {
      for (let x = y % 4; x < 512; x += 9) {
        g.fillStyle = '#16171c'
        g.fillRect(x, y, 3, 2.5)
      }
    }
    line(g, panel, '#00000030', 18)
    line(g, panel, '#0c0e13', 8)
    line(g, panel, '#eeeae3', 2.6, [8, 2])
    line(
      g,
      [
        [0, 177],
        [512, 177],
      ],
      '#acaeb2',
      1.6,
      [6, 2],
    )
    if (palm || suit) {
      const flash: Point[] = [
        [-4, 29],
        [110, 28],
        [227, 59],
        [320, 66],
        [520, 67],
      ]
      line(g, flash, '#d83513', 18)
      line(
        g,
        flash.map(([x, y]) => [x, y + 15]),
        '#e3ded5',
        4,
      )
      // Split chevron screen print on the back of the hand and sleeve.
      g.save()
      g.translate(palm ? 90 : 12, palm ? 73 : 4)
      g.scale(palm ? 0.9 : 0.51, palm ? 0.62 : 1)
      for (const dx of [0, 60]) {
        g.translate(dx, 0)
        line(
          g,
          [
            [159, 9],
            [98, 38],
            [159, 73],
          ],
          dx ? '#e33910' : '#e7e4df',
          20,
        )
      }
      g.restore()
      for (let x = suit ? 24 : 378; x < (suit ? 103 : 495); x += suit ? 35 : 34) {
        line(
          g,
          [
            [x, 0],
            [x - 8, 93],
            [x + 6, 144],
            [x - 3, 256],
          ],
          '#0c0d12',
          19,
        )
        line(
          g,
          [
            [x, 0],
            [x - 8, 93],
            [x + 6, 144],
            [x - 3, 256],
          ],
          '#3f424a',
          8,
        )
      }
      if (suit) {
        g.fillStyle = '#cb3513'
        g.fillRect(105, 0, 17, 256)
        g.fillStyle = '#e2ded5'
        g.fillRect(125, 0, 4, 256)
      }
    } else {
      line(
        g,
        [
          [0, 92],
          [156, 92],
          [281, 100],
          [353, 96],
        ],
        '#dd3f12',
        11,
      )
      if (thumb) {
        for (let x = 170; x <= 215; x += 21) {
          line(
            g,
            [
              [x, 100],
              [x - 13, 166],
            ],
            '#14161b',
            12,
          )
          line(
            g,
            [
              [x - 7, 107],
              [x - 20, 166],
            ],
            '#494c54',
            3,
          )
        }
        line(
          g,
          [
            [341, 79],
            [359, 112],
            [376, 179],
          ],
          '#f1eee3',
          4,
          [7, 2],
        )
      }
    }
    // Soft occlusion under each fold and inside the cuff. The material can
    // stay matte without a shadow pass on the moving arms.
    const shade = g.createLinearGradient(0, 0, 0, 256)
    shade.addColorStop(0, '#06060a21')
    shade.addColorStop(0.36, '#06060a00')
    shade.addColorStop(0.49, '#06060a13')
    shade.addColorStop(0.68, '#06060aa9')
    shade.addColorStop(1, '#06060a21')
    g.fillStyle = shade
    g.fillRect(0, 0, 512, 256)
    const folds = suit ? [70, 122, 186, 246, 377, 430] : palm ? [92, 134, 341, 443] : [221, 277, 328]
    for (const x of folds) {
      g.save()
      g.translate(x, 99)
      g.rotate(0.22 * Math.sin(x))
      g.scale(suit ? 0.32 : 0.2, 0.7)
      const fold = g.createRadialGradient(0, 0, 1, 0, 0, 52)
      fold.addColorStop(0, '#04050968')
      fold.addColorStop(0.4, '#04050944')
      fold.addColorStop(0.56, '#70788a20')
      fold.addColorStop(1, '#00000000')
      g.fillStyle = fold
      g.fillRect(-52, -52, 104, 104)
      g.restore()
    }
    g.restore()
  }
  fleck(g, 22)
}

// A grid shared by the continuous rim and the varying elliptical sections of
// the fingers and sleeves. Weld the normals across the texture seam.
function surface(rows: number, sides: number, point: (u: number, v: number) => T.Vector3, atlasRow?: number) {
  const xyz = [],
    uv = [],
    index = []
  const stride = sides + 1
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= sides; j++) {
      const u = i / rows,
        v = j / sides
      const p = point(u, v)
      xyz.push(p.x, p.y, p.z)
      uv.push(u, atlasRow === undefined ? v : (atlasRow + 0.005 + v * 0.99) / 4)
      if (i < rows && j < sides) {
        const k = i * stride + j
        if (atlasRow === undefined) index.push(k, k + stride, k + 1, k + 1, k + stride, k + stride + 1)
        else index.push(k, k + 1, k + stride, k + 1, k + stride + 1, k + stride)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const n = geo.getAttribute('normal')
  for (let a = 0; a < n.count; a += stride) {
    const b = a + sides
    const avg = new T.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, avg.x, avg.y, avg.z)
    n.setXYZ(b, avg.x, avg.y, avg.z)
  }
  return geo
}

function rimPoint(u: number, v: number) {
  const a = tau * (u - 0.25),
    b = tau * v
  const x = Math.cos(a),
    y = Math.sin(a)
  const grip = Math.exp(-((y / 0.44) ** 2))
  const thumb = Math.exp(-(((y - 0.31) / 0.14) ** 2))
  const ridge = Math.exp(-(((v - 0.42) / 0.023) ** 2))
  const radius = 147 - grip * 2.5 - thumb * 4 + Math.cos(b) * (15.5 + 2 * grip + 5 * thumb + 0.6 * ridge)
  return new T.Vector3(
    radius * x,
    radius * y + 19 * Math.max(0, -y) ** 10,
    Math.sin(b) * (15.7 + grip * 3 + thumb * 2) + thumb * 3,
  )
}

function cloth(sections: Section[], row: number, seam: number) {
  const spine = new T.CatmullRomCurve3(sections.map(([x, y, z]) => new T.Vector3(x, y, z)))
  const radii = new T.SplineCurve(sections.map((s) => new T.Vector2(s[3], s[4])))
  const rows = sections.length * 3
  const centers = spine.getPoints(rows)
  const widths = radii.getPoints(rows)
  const orientation = new T.Vector3(0, 1, 0)
  const frames = centers.map((_, i) => {
    const tangent = spine.getTangent(i / rows)
    const right = orientation.clone().cross(tangent).normalize()
    const up = tangent.cross(right)
    // Transport the seam around the thumb as it curls over the suede.
    if (row === 1) orientation.copy(up)
    return { right: right.multiplyScalar(widths[i].x), up: up.multiplyScalar(widths[i].y) }
  })
  return surface(
    rows,
    row === 2 ? 12 : 24,
    (u, v) => {
      const i = Math.round(u * rows)
      const { right, up } = frames[i]
      const a = tau * (v - seam)
      const wrinkle = 1 + (row === 3 ? 0.046 : 0.02) * Math.sin(42 * u + 2 * Math.sin(3 * a + u * 8))
      return centers[i]
        .clone()
        .addScaledVector(right, Math.cos(a) * wrinkle)
        .addScaledVector(up, Math.sin(a) * wrinkle)
    },
    row,
  )
}

export function makeHands(carrier: T.Group, wheel: T.Group, classic = false) {
  const map = stamp(512, 1024, (g) => {
    gloveAtlas(g)
    if (classic) {
      // Offset the existing finger and wrist rig onto the larger leather rim.
      g.globalCompositeOperation = 'saturation'
      g.fillStyle = '#111'
      g.fillRect(0, 0, 512, 1024)
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = '#977661'
      g.fillRect(0, 0, 512, 1024)
    }
  })
  map.flipY = false
  const fabric = new T.MeshStandardMaterial({ map, roughness: 0.87, envMapIntensity: 0.26 })
  const palm = cloth(
    [
      [171, 3, -14, 1, 28],
      [171, 3, -7, 9, 39],
      [171, 2, 5, 12.5, 42],
      [170, 1, 16, 16, 42],
      [166, -2, 27, 24, 43],
      [169, -7, 42, 29, 42],
      [179, -14, 56, 28, 37],
      [186, -22, 68, 28, 35],
      [191, -28, 79, 28, 34],
      [195, -32, 87, 20, 29],
      [197, -34, 91, 0, 0],
    ],
    0,
    0.08,
  )
  const thumb = cloth(
    [
      [180, -12, 51, 1, 1],
      [163, 0, 44, 17, 21],
      [148, 13, 36, 16, 18],
      [139, 24, 31, 14, 15],
      [131, 33, 26, 12.5, 13.5],
      [123, 39, 19, 11.5, 11.5],
      [118, 42, 12, 11.5, 12],
      [116, 43, 6, 11, 11],
      [116, 43, 1, 8, 8],
      [117, 43, -3, 0, 0],
    ],
    1,
    0.36,
  )
  const fingers = [34, 13, -7, -26].map((y, i) => {
    const x = 142 - (y * y) / 280
    const w = [10.6, 10.5, 10, 8.8][i]
    return cloth(
      [
        [172, y, 13, 4, 6],
        [x + 32, y, 2, w, w],
        [x + 30, y, -10, w, w],
        [x + 21, y, -23, w, w],
        [x + 8, y, -28, w, w],
        [x - 6, y, -27, 0.95 * w, 0.95 * w],
        [x - 16, y, -21, 0.84 * w, 0.9 * w],
        [x - 18, y, -13, 0, 0],
      ],
      2,
      0.18,
    )
  })
  const hand = mergeGeometries([palm, thumb, ...fingers])
  const sleeve = cloth(
    [
      [0, 0, -29, 0, 0],
      [0, 0, -19, 24, 30],
      [0, 0, -6, 32, 36],
      [0, 0, 3, 32, 36],
      [0, 0, 9, 33, 37],
      [0, 0, 37, 38, 40],
      [0, 0, 54, 41, 43],
      [0, 0, 57, 41, 43],
      [0, 0, 59, 35, 37],
      [0, 0, 65, 41, 45],
      [0, 0, 98, 47, 50],
      [0, 0, 137, 49, 53],
      [0, 0, 179, 55, 57],
      [0, 0, 210, 52, 54],
      [0, 0, 225, 59, 61],
      [0, 0, 283, 62, 61],
      [0, 0, 360, 63, 61],
    ],
    3,
    0.08,
  )
  const zAxis = new T.Vector3(0, 0, 1)
  const direction = new T.Vector3()
  return [-1, 1].map((side) => {
    const glove = new T.Mesh(hand, fabric)
    const offset = classic ? 32 : 0
    glove.position.x = side * offset
    glove.scale.x = side
    wheel.add(glove)
    const arm = new T.Mesh(sleeve, fabric)
    arm.scale.x = side
    carrier.add(arm)
    return (angle: number) => {
      // Lock the wrist to the grip. Elbows move slightly with it but remain
      // on the driver's side of the wheel, including at full lock.
      arm.position.set((190 + offset) * side, -27, 76).applyAxisAngle(zAxis, angle)
      direction.set(side * 265, -238 + 0.35 * arm.position.y, 365).sub(arm.position)
      arm.scale.z = direction.length() / 360
      arm.quaternion.setFromUnitVectors(zAxis, direction.normalize())
      arm.rotateZ(angle * 0.53)
    }
  })
}

const switches: [number, number, string, string][] = [
  [-99, 13, 'PIT', '#ffe236'],
  [-75, 19, 'RAD', '#2a9bfc'],
  [75, 19, 'WIP', '#6cdb41'],
  [99, 13, 'FLA', '#ff2419'],
]
const dials: [number, string, string, number][] = [
  [-77, 'TC', '#12bcff', 0.52],
  [77, 'ABS', '#ff5b11', -0.9],
]

function faceplate(g: Ink) {
  g.scale(5, 5)
  g.translate(155, 85)
  // Twill, legends, shadows under the hardware and centre cap share one atlas.
  g.fillStyle = '#30333a'
  g.fillRect(-155, -85, 310, 232)
  g.save()
  g.rotate(-0.6)
  for (let i = -130; i < 130; i++) {
    for (let j = -130; j < 130; j++) {
      const warp = (i - j + 400) % 4 < 2
      g.fillStyle = warp ? '#191b21' : '#30343b'
      g.fillRect(i * 1.65, j * 1.65, warp ? 1.4 : 1.65, warp ? 1.65 : 1.45)
    }
  }
  g.restore()
  fleck(g, 11)
  for (const [x, y, radius] of [
    [0, 0, 33],
    ...switches.map(([x, y]) => [x, -y, 9]),
    ...dials.map(([x]) => [x, 12, 14]),
    [-138, 0, 32],
    [138, 0, 32],
  ]) {
    const spread = radius * 1.65
    const shadow = g.createRadialGradient(x, y, radius * 0.7, x, y, spread)
    shadow.addColorStop(0, '#000000ee')
    shadow.addColorStop(0.42, '#0000007c')
    shadow.addColorStop(1, '#00000000')
    g.fillStyle = shadow
    g.fillRect(x - spread, y - spread, spread * 2, spread * 2)
  }
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.fillStyle = '#11141a'
  g.beginPath()
  g.arc(0, 0, 35, 0, tau)
  g.fill()
  g.font = '900 5.6px Arial, sans-serif'
  for (const [x, y, code, tint] of switches) {
    g.fillStyle = '#0b0c0f'
    g.beginPath()
    g.arc(x, -y, 10.5, 0, tau)
    g.fill()
    g.strokeStyle = tint
    g.lineWidth = 0.85
    g.stroke()
    g.fillStyle = '#f6f7fb'
    g.fillText(code, x, -y - 15)
  }
  for (const [x, name, tint] of dials) {
    g.save()
    g.translate(x, 12)
    g.fillStyle = '#101114'
    g.beginPath()
    g.arc(0, 0, 19.8, 0, tau)
    g.fill()
    g.fillStyle = '#eef2f5'
    g.font = '900 6px Arial, sans-serif'
    g.fillText(name, 0, 19.2)
    for (let i = -5; i <= 5; i++) {
      g.save()
      g.rotate(i * 0.462)
      line(
        g,
        [
          [0, -13],
          [0, i % 2 ? -18 : -16],
        ],
        i < 3 ? '#f3f3ef' : tint,
        i === 0 ? 1.8 : 1.05,
      )
      g.restore()
    }
    g.restore()
  }
  for (const side of [-1, 1]) {
    line(
      g,
      [
        [side * 33, -18],
        [side * 49, -21],
        [side * 59, -26],
      ],
      '#a4a8ae',
      0.8,
    )
    line(
      g,
      [
        [side * 32, 16],
        [side * 55, 23],
      ],
      '#a4a8ae',
      0.8,
    )
    line(
      g,
      [
        [side * 100, 23],
        [side * 108, 15],
        [side * 129, 9],
      ],
      '#f44d18',
      1.6,
    )
  }
  g.fillStyle = '#16181c'
  g.beginPath()
  g.arc(0, -60, 19, 0, tau)
  g.fill()
  g.fillStyle = '#fff6ea'
  g.font = 'italic 1000 18px Arial, sans-serif'
  g.fillText('27', -1, -61)
  line(
    g,
    [
      [-9, -52],
      [7, -52],
    ],
    '#ff5410',
    2.5,
  )
  g.font = 'italic 1000 9px Arial, sans-serif'
  g.fillText('APEX', 0, 43)
}

function makeHub(wheel: T.Group, column: T.Group) {
  const metals: T.BufferGeometry[] = []
  const plastics: T.BufferGeometry[] = []
  const carbon: T.BufferGeometry[] = []
  const paddles: T.BufferGeometry[] = []
  const white = '#e1e2e2',
    steel = '#a5aab3',
    gunmetal = '#575961',
    black = '#101116'
  const add = (parts: T.BufferGeometry[], geo: T.BufferGeometry, paint: string) => {
    const color = new T.Color(paint)
    const verts = geo.getAttribute('position').count
    const colors = new Float32Array(verts * 3)
    for (let i = 0; i < verts; i++) color.toArray(colors, i * 3)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(geo.index ? geo.toNonIndexed() : geo)
  }
  const disk = (
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    paint: string,
    metal = false,
    segments = 24,
    bevel = 0.5,
  ) => {
    const geo = new T.CylinderGeometry(r - bevel, r, h, segments).rotateX(Math.PI / 2)
    add(metal ? metals : plastics, geo.translate(x, y, z), paint)
  }
  const ring = (x: number, y: number, z: number, r: number, wire: number, paint: string, metal = false) => {
    add(metal ? metals : plastics, new T.TorusGeometry(r, wire, 6, 32).translate(x, y, z), paint)
  }
  const bolt = (x: number, y: number, z: number, size: number) => {
    disk(x, y, z, size + 0.75, 0.7, black)
    disk(x, y, z + 1.1, size, 1.7, steel, true, 12)
    disk(x, y, z + 2, size * 0.5, 0.15, black, false, 6, 0)
  }
  const print = (geo: T.BufferGeometry, offset = 0) => {
    const pos = geo.getAttribute('position'),
      uv = geo.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + 155) / 310, (pos.getY(i) + offset + 147) / 232)
    }
    carbon.push(geo.index ? geo.toNonIndexed() : geo)
  }
  const plate = (outline: Point[], holes: [number, number, number][], z: number, depth: number) => {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
    for (const [x, y, r] of holes) {
      const bore = new T.Path()
      bore.absarc(x, y, r, 0, tau, false)
      shape.holes.push(bore)
    }
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelSize: 0.85,
      bevelThickness: 0.85,
      bevelSegments: 2,
      curveSegments: 10,
    })
    return geo.translate(0, 0, z)
  }
  const half: Point[] = [
    [23, 24],
    [50, 29],
    [65, 38],
    [84, 39],
    [107, 33],
    [121, 21],
    [146, 16],
    [146, -18],
    [113, -23],
    [92, -34],
    [76, -37],
    [48, -34],
    [32, -44],
    [24, -63],
    [18, -100],
    [22, -110],
    [32, -125],
    [32, -133],
  ]
  const outline: Point[] = [
    ...half,
    ...half
      .slice()
      .reverse()
      .map(([x, y]): Point => [-x, y]),
  ]
  print(
    plate(
      outline,
      [
        [-46, -1, 9],
        [46, -1, 9],
        [0, -67, 12],
        [0, -94, 8],
      ],
      -5,
      7,
    ),
  )
  for (const s of [-1, 1]) {
    // Column-mounted paddles stay fixed and leave the gauge visible in bends.
    const metalStart = metals.length,
      plasticStart = plastics.length
    const paddle: Point[] = [
      [26, 8],
      [68, 21],
      [89, 64],
      [101, 68],
      [114, 63],
      [123, 31],
      [119, -33],
      [106, -56],
      [88, -51],
      [73, -21],
      [26, -10],
    ]
    const blade = plate(
      paddle.map(([x, y]) => [s * x, y]),
      [
        [104 * s, -38, 6],
        [60 * s, 0, 8],
      ],
      -49,
      4,
    )
    add(metals, blade, '#363943')
    add(plastics, new T.BoxGeometry(10, 2, 1).translate(101 * s, 54, -43.9), white)
    if (s > 0) add(plastics, new T.BoxGeometry(2, 10, 1).translate(101, 54, -43.9), white)
    bolt(94 * s, 36, -44, 2.5)
    bolt(110 * s, 34, -44, 2.5)
    paddles.push(...metals.splice(metalStart), ...plastics.splice(plasticStart))
    bolt(55 * s, -22, 3, 2.4)
    bolt(57 * s, 17, 3, 2.4)
    bolt(112 * s, -6, 3, 2.4)
  }
  column.add(
    new T.Mesh(
      mergeGeometries(paddles),
      new T.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.59,
        roughness: 0.48,
      }),
    ),
  )
  // Quick release collar, stepped boss and six recessed hex screws.
  disk(0, 0, -57, 19, 74, '#27282b', true)
  disk(0, 0, -24, 31, 25, black)
  disk(0, 0, -11, 32, 13, '#cf731c', true)
  disk(0, 0, 5, 33, 7, gunmetal, true, 48, 2.5)
  disk(0, 0, 9, 30.5, 1.8, '#26272c', true, 48)
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * tau) / 6
    bolt(Math.cos(a) * 24.5, Math.sin(a) * 24.5, 10, 3.6)
  }
  disk(0, 0, 11, 19, 4, black)
  ring(0, 0, 13, 18.3, 0.7, steel, true)
  print(new T.CircleGeometry(17.8, 48).translate(0, 0, 13.1), 60)
  for (const [x, y, , tint] of switches) {
    disk(x, y, 4.5, 9.1, 4, gunmetal, true)
    ring(x, y, 7, 7.5, 1.1, black)
    disk(x, y, 8.4, 6.4, 4.2, tint)
    const cap = new T.SphereGeometry(5.95, 18, 8).scale(1, 1, 0.36).translate(x, y, 10.2)
    add(plastics, cap, tint)
  }
  for (const [x, , tint, a] of dials) {
    disk(x, -12, 5, 12, 4.3, black)
    disk(x, -12, 9, 10.5, 6, tint)
    for (let i = 0; i < 22; i++) {
      const angle = (i * tau) / 22
      disk(x + Math.cos(angle) * 10.1, -12 + Math.sin(angle) * 10.1, 9, 0.85, 5.5, black, false, 5, 0.2)
    }
    disk(x, -12, 12.5, 8.4, 2, black)
    add(plastics, new T.BoxGeometry(7, 15, 5).rotateZ(a).translate(x, -12, 15.4), '#2f3034')
    add(plastics, new T.BoxGeometry(2.2, 8, 1).translate(0, 4, 0).rotateZ(a).translate(x, -12, 17.7), white)
  }
  wheel.add(
    new T.Mesh(
      mergeGeometries(metals),
      new T.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.68,
        roughness: 0.36,
      }),
    ),
    new T.Mesh(
      mergeGeometries(plastics),
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.41,
        envMapIntensity: 0.47,
      }),
    ),
    new T.Mesh(
      mergeGeometries(carbon),
      new T.MeshStandardMaterial({
        map: stamp(1550, 1160, faceplate),
        roughness: 0.61,
        metalness: 0.38,
        envMapIntensity: 0.35,
      }),
    ),
  )
}

export function makeWheel(): { root: T.Group; setTurn: (angle: number) => void } {
  const root = new T.Group()
  const carrier = new T.Group()
  const wheel = new T.Group()
  carrier.scale.setScalar(0.001)
  root.add(carrier)
  carrier.add(wheel)
  const map = stamp(2048, 256, suede)
  map.flipY = false
  wheel.add(
    new T.Mesh(
      surface(160, 28, rimPoint),
      new T.MeshStandardMaterial({ map, roughness: 0.92, envMapIntensity: 0.19 }),
    ),
  )
  makeHub(wheel, carrier)
  const arms = makeHands(carrier, wheel)
  const setTurn = (angle: number) => {
    wheel.rotation.z = angle
    for (const pose of arms) pose(angle)
  }
  setTurn(0)
  return { root, setTurn }
}
