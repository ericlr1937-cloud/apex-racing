// Original single-seater, built in metres. Forward is -Z and the wheel axles are parallel to X.
// The downloaded GLB and the game use the same mesh, materials and pivot hierarchy.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { formula } from './formula.mjs'
import panels from './field-panels.json' with { type: 'json' }

const [car] = formula
const field = process.argv.includes('--field')
const numbers = finish('Numbers', 0xffffff, .3)
const scene = new T.Scene()
scene.name = 'APEX F26'
const { PI, cos, sin, abs } = Math
const sides = [-1, 1]
const mix = T.MathUtils.lerp
const vec = (p) => new T.Vector3(...p)
function group(parent, name) {
  const g = new T.Group()
  g.name = name
  parent.add(g)
  return g
}
const chassis = group(scene, 'Chassis')
function finish(name, color, roughness, metalness = 0) {
  return new T.MeshStandardMaterial({ name, color, roughness, metalness, side: T.DoubleSide })
}
const paint = new T.MeshPhysicalMaterial({
  name: 'paint',
  color: car.colors[0],
  roughness: 0.23,
  metalness: 0.47,
  clearcoat: 0.93,
  clearcoatRoughness: 0.11,
  side: T.DoubleSide,
})
const carbon = finish('Carbon', 0x242631, 0.33, 0.58)
const black = finish('Intake', 0x090a10, 0.82)
const pearl = finish('Pearl', 0xf2f5ed, 0.32, 0.23)
const gold = finish('Gold', 0xffbe32, 0.29, 0.3)
const steel = finish('Titanium', 0xbbb8ad, 0.29, 0.89)
const mirror = finish('Visor', 0x256394, 0.085, 0.93)
const alloy = finish('Rim', 0x434654, 0.27, 0.79)
const lamp = finish('Tail', 0xd31a0c, 0.24)
lamp.emissive.setHex(0xfe1f0c)
const tyre = finish('Rubber', 0x191a1d, 0.89)
const yellow = finish('Compound', 0xffd137, 0.63)

// Collapse static details by finish within each rigid assembly, preserving steering & spin.
const batches = new Map()
const driverOnly = field && process.argv.includes('--driver')
let driverPart = false
function add(material, geo, parent = chassis) {
  if (driverOnly && !driverPart) return
  if (!batches.has(parent)) batches.set(parent, new Map())
  const batch = batches.get(parent)
  if (!batch.has(material)) batch.set(material, [])
  if (material !== numbers) geo.deleteAttribute('uv')
  if (!geo.index) geo = mergeVertices(geo, 1e-6)
  batch.get(material).push(geo)
}
function block(mat, pos, dims, bevel = 0, rotation = [0, 0, 0], parent) {
  const g = bevel ? new RoundedBoxGeometry(...dims, 1, bevel) : new T.BoxGeometry(...dims)
  add(
    mat,
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation))).translate(...pos),
    parent
  )
}
function strut(mat, start, end, radius, taper = radius, parent) {
  const axis = vec(end).sub(vec(start))
  const g = new T.CylinderGeometry(taper, radius, axis.length(), 10)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()))
  add(mat, g.translate(...vec(start).lerp(vec(end), 0.5).toArray()), parent)
}
function hose(mat, points, radius, steps = 32) {
  add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(vec)), steps, radius, 10))
}
// Indexed grid. Closed rows/columns share normals at the join.
function surface(mat, rows, columns, at, parent, closed = false) {
  const positions = [],
    indices = []
  const stride = closed ? columns : columns + 1
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < stride; j++) {
      positions.push(...at(i / rows, j / columns))
      if (i === rows || j === columns) continue
      const a = i * stride + j,
        b = i * stride + ((j + 1) % stride)
      indices.push(a, b, a + stride, b, b + stride, a + stride)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  add(mat, geo, parent)
}
// Smooth sections given as [longitudinal position, half width, bottom, top, offset].
// Return a sampler to project livery directly onto the same surface.
function skin(mat, stations, exponent = 0.72, side = 1) {
  const pow = (x) => Math.sign(x) * abs(x) ** exponent
  const curve = (key) =>
    new T.CatmullRomCurve3(
      stations.map(([z, w, lo, hi, x = 0]) => new T.Vector3(x, [w, lo, hi][key], z)),
      false,
      'catmullrom',
      0.4
    )
  const width = curve(0),
    floor = curve(1),
    roof = curve(2)
  const sample = (u, angle, rise = 0) => {
    const { x, y: w, z } = width.getPoint(u)
    const lo = floor.getPoint(u).y,
      hi = roof.getPoint(u).y
    return [
      side * (x + (w + rise) * pow(cos(angle))),
      (lo + hi) / 2 + ((hi - lo) / 2 + rise) * pow(sin(angle)),
      z,
    ]
  }
  surface(mat, (stations.length - 1) * 5, 48, (u, v) => sample(u, v * PI * 2), chassis, true)
  for (const u of [0, 1]) {
    const a = sample(u, 0),
      b = sample(u, PI)
    const center = a.map((x, i) => (x + b[i]) / 2)
    const positions = [...center],
      indices = []
    for (let j = 0; j < 48; j++) {
      positions.push(...sample(u, (j * PI) / 24))
      const face = [0, j + 1, ((j + 1) % 48) + 1]
      indices.push(...(u ? face : face.reverse()))
    }
    const cap = new T.BufferGeometry()
    cap.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    cap.setIndex(indices)
    cap.computeVertexNormals()
    add(mat, cap)
  }
  return sample
}
// Thin custom lettering, with no font or texture dependencies. Local Y runs down the glyph.
const glyphs = {
  A: [
    [
      [0, 1],
      [0.32, 0],
      [0.68, 0],
      [1, 1],
      [0.73, 1],
      [0.5, 0.23],
      [0.27, 1],
    ],
    [
      [0.23, 0.59],
      [0.77, 0.59],
      [0.83, 0.8],
      [0.17, 0.8],
    ],
  ],
  P: [
    [
      [0, 1],
      [0, 0],
      [0.86, 0],
      [1, 0.15],
      [1, 0.55],
      [0.86, 0.69],
      [0.27, 0.69],
      [0.27, 1],
    ],
    [
      [0.28, 0.22],
      [0.28, 0.46],
      [0.71, 0.46],
      [0.71, 0.22],
    ],
  ],
  E: [
    [
      [0, 0],
      [1, 0],
      [1, 0.23],
      [0.29, 0.23],
      [0.29, 0.39],
      [0.89, 0.39],
      [0.89, 0.61],
      [0.29, 0.61],
      [0.29, 0.77],
      [1, 0.77],
      [1, 1],
      [0, 1],
    ],
  ],
  X: [
    [
      [0, 0],
      [0.33, 0],
      [0.5, 0.28],
      [0.68, 0],
      [1, 0],
      [0.66, 0.5],
      [1, 1],
      [0.68, 1],
      [0.5, 0.71],
      [0.32, 1],
      [0, 1],
      [0.34, 0.5],
    ],
  ],
  2: [
    [
      [0, 0.32],
      [0, 0.16],
      [0.17, 0],
      [0.84, 0],
      [1, 0.16],
      [1, 0.47],
      [0.84, 0.61],
      [0.27, 0.68],
      [0.27, 0.77],
      [1, 0.77],
      [1, 1],
      [0, 1],
      [0, 0.58],
      [0.17, 0.46],
      [0.73, 0.39],
      [0.73, 0.23],
      [0.27, 0.23],
      [0.27, 0.32],
    ],
  ],
  7: [
    [
      [0, 0],
      [1, 0],
      [1, 0.22],
      [0.48, 1],
      [0.15, 1],
      [0.69, 0.23],
      [0, 0.23],
    ],
  ],
}
function label(mat, text, project, parent, region = text === '27' ? 'number' : undefined) {
  // The garage car keeps its raised lettering. All body decals on a grid
  // car share the number material and a single UV atlas, including both sides.
  if (field && region) {
    const [left, top, width, height] = panels[region]
    const panel = new T.PlaneGeometry(1, 1, 10, 8)
    const uv = panel.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = 1 - uv.getY(i)
      const [x, y, z] = project(u, v)
      panel.attributes.position.setXYZ(i, x, y, z)
      uv.setXY(i, (left + width * u) / panels.size[0], 1 - (top + height * v) / panels.size[1])
    }
    panel.computeVertexNormals()
    add(numbers,panel,parent)
    return
  }
  const positions = [],
    indices = []
  for (const [i, letter] of [...text].entries()) {
    const paths = glyphs[letter].map((path) => path.map((p) => new T.Vector2(...p)))
    for (const outline of letter === 'P' ? [paths] : paths.map((p) => [p])) {
      const tris = T.ShapeUtils.triangulateShape(outline[0], outline.slice(1))
      const points = outline.flat()
      // Subdivide glyphs so large lettering follows curved panels.
      function put(a, b, c, level) {
        if (level === 0) {
          const start = positions.length / 3
          for (const { x, y } of [a, b, c]) {
            positions.push(...project((i + (x + 0.14 * (1 - y)) * 0.85) / text.length, y))
          }
          indices.push(start, start + 1, start + 2)
          return
        }
        const ab = a.clone().lerp(b, 0.5),
          bc = b.clone().lerp(c, 0.5),
          ac = a.clone().lerp(c, 0.5)
        put(a, ab, ac, level - 1)
        put(b, bc, ab, level - 1)
        put(c, ac, bc, level - 1)
        put(ab, bc, ac, level - 1)
      }
      for (const [a, b, c] of tris) put(points[a], points[b], points[c], 2)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  const welded = mergeVertices(g, 1e-6)
  welded.computeVertexNormals()
  add(mat, welded, parent)
}

// Undertray, stepped diffuser and rear crash box.
skin(
  carbon,
  [
    [-1.25, 0.21, 0.044, 0.088],
    [-1.09, 0.42, 0.038, 0.1],
    [-0.78, 0.81, 0.038, 0.11],
    [-0.06, 0.82, 0.038, 0.089],
    [0.96, 0.82, 0.038, 0.09],
    [1.49, 0.79, 0.04, 0.097],
    [1.55, 0.58, 0.05, 0.11],
    [1.88, 0.56, 0.084, 0.16],
    [2.42, 0.56, 0.203, 0.233],
  ],
  0.28
)
for (const x of [-0.55, -0.43, -0.29, -0.12, 0.12, 0.29, 0.43, 0.55]) {
  surface(carbon, 8, 1, (u, v) => [x, mix(0.052 + 0.03 * u, 0.104 + u * u * 0.123, v), mix(1.76, 2.42, u)])
}
block(carbon, [0, 0.285, 2.21], [0.19, 0.18, 0.7], 0.024)
block(black, [0, 0.29, 2.565], [0.118, 0.158, 0.036], 0.009)
for (let i = -1; i <= 1; i++)
  for (let j = -2; j <= 2; j++) {
    block(lamp, [i * 0.03, 0.291 + j * 0.026, 2.585], [0.021, 0.018, 0.009])
  }

// A long swept nose leading to a recessed cockpit and tapered engine cover.
const nose = skin(
  paint,
  [
    [-2.7, 0.058, 0.148, 0.195],
    [-2.665, 0.086, 0.137, 0.239],
    [-2.49, 0.11, 0.142, 0.28],
    [-2.2, 0.12, 0.21, 0.35],
    [-1.84, 0.145, 0.243, 0.445],
    [-1.46, 0.175, 0.228, 0.528],
    [-1.05, 0.211, 0.126, 0.583],
    [-0.71, 0.269, 0.081, 0.615],
    [-0.51, 0.303, 0.079, 0.632],
    [-0.44, 0.302, 0.082, 0.588],
    [-0.395, 0.278, 0.08, 0.37],
  ],
  0.61
)
for (const side of sides) {
  surface(carbon, 52, 4, (u, v) =>
    nose(mix(0.15, 0.85, u), PI / 2 + side * mix(0.55, 0.68 + 0.3 * u, v), 0.003)
  )
  surface(pearl, 52, 2, (u, v) => nose(mix(0.15, 0.85, u), PI / 2 + side * mix(0.454, 0.51, v), 0.003))
  if (field)
    label(carbon, '', (x, y) =>
      nose(mix(0.528, 0.706, side < 0 ? x : 1 - x), PI / 2 - side * mix(1.06, 1.47, y), 0.005),
      chassis, 'cockpit')
}
label(pearl, '27', (x, y) => nose(mix(0.54, 0.39, y), PI / 2 + (x - 0.5) * 0.75, 0.006))
label(carbon, 'APEX', (x, y) => nose(mix(0.69, 0.625, y), PI / 2 + (x - 0.5) * 0.79, 0.006), chassis, 'cockpit')
if (field)
  label(carbon, '', (x, y) => nose(mix(0.382, 0.124, y), PI / 2 + (x - 0.5) * 0.86, 0.005), chassis, 'nose')
skin(
  carbon,
  [
    [-0.59, 0.276, 0.073, 0.375],
    [0.16, 0.307, 0.07, 0.37],
    [1.07, 0.193, 0.081, 0.31],
    [2.24, 0.097, 0.13, 0.32],
  ],
  0.55
)
skin(
  black,
  [
    [-0.453, 0.228, 0.251, 0.511],
    [-0.18, 0.24, 0.276, 0.438],
    [0.131, 0.234, 0.22, 0.53],
    [0.27, 0.231, 0.225, 0.69],
  ],
  0.65
)
const cover = skin(
  paint,
  [
    [0.205, 0.167, 0.26, 0.68],
    [0.303, 0.271, 0.14, 0.754],
    [0.413, 0.294, 0.096, 0.939],
    [0.58, 0.26, 0.095, 0.922],
    [0.91, 0.212, 0.087, 0.812],
    [1.28, 0.183, 0.088, 0.71],
    [1.66, 0.146, 0.106, 0.554],
    [2.025, 0.116, 0.136, 0.468],
    [2.192, 0.093, 0.191, 0.44],
  ],
  0.84
)
skin(
  black,
  [
    [0.271, 0.106, 0.784, 0.969],
    [0.316, 0.125, 0.754, 0.976],
    [0.51, 0.103, 0.75, 0.936],
  ],
  0.89
)
skin(
  paint,
  [
    [0.301, 0.122, 0.768, 0.98],
    [0.434, 0.14, 0.726, 0.976],
    [0.76, 0.093, 0.66, 0.87],
    [0.97, 0.065, 0.72, 0.78],
  ],
  0.86
)
strut(carbon, [0, 0.959, 0.446], [0, 1.006, 0.446], 0.02)
block(gold, [0, 1.011, 0.446], [0.158, 0.031, 0.054], 0.012)
strut(steel, [0, 0.411, 2.055], [0, 0.451, 2.365], 0.061, 0.05)
strut(black, [0, 0.45, 2.365], [0, 0.451, 2.368], 0.043)
for (const side of sides) {
  // Center fin, swan-neck rear mounts and the narrow waist behind the radiators.
  surface(carbon, 18, 3, (u, v) => [
    side * 0.009,
    mix(0.773 - 0.38 * u, 0.964 - 0.317 * u, v),
    0.5 + 1.431 * u,
  ])
  surface(pearl, 18, 1, (u, v) => [side * 0.01, 0.938 - 0.317 * u + 0.021 * v, 0.5 + 1.431 * u])
  hose(
    carbon,
    [
      [side * 0.071, 0.318, 2.29],
      [side * 0.071, 0.549, 2.43],
      [side * 0.071, 0.78, 2.35],
      [side * 0.071, 0.82, 2.47],
    ],
    0.018
  )
  skin(
    paint,
    [
      [-0.545, 0.068, 0.167, 0.614, 0.235],
      [-0.32, 0.059, 0.13, 0.579, 0.251],
      [0.054, 0.074, 0.135, 0.643, 0.232],
      [0.23, 0.069, 0.181, 0.694, 0.221],
      [0.397, 0.075, 0.204, 0.705, 0.19],
    ],
    0.77,
    side
  )
  const pod = skin(
    paint,
    [
      [-0.452, 0.205, 0.347, 0.535, 0.494],
      [-0.362, 0.245, 0.298, 0.556, 0.494],
      [-0.106, 0.275, 0.184, 0.579, 0.483],
      [0.22, 0.274, 0.137, 0.592, 0.47],
      [0.65, 0.27, 0.096, 0.546, 0.407],
      [0.998, 0.238, 0.08, 0.407, 0.332],
      [1.32, 0.18, 0.084, 0.291, 0.257],
      [1.69, 0.105, 0.095, 0.234, 0.186],
      [1.947, 0.072, 0.131, 0.209, 0.147],
    ],
    0.64,
    side
  )
  skin(
    black,
    [
      [-0.455, 0.181, 0.372, 0.51, 0.493],
      [-0.44, 0.205, 0.357, 0.531, 0.493],
    ],
    0.63,
    side
  )
  for (let i = 0; i < 3; i++)
    strut(carbon, [side * (0.393 + i * 0.1), 0.37, -0.458], [side * (0.409 + i * 0.1), 0.51, -0.458], 0.006)
  // Two-colour swept outer panels and a bank of inset cooling slits.
  const sweep = (u) => -0.51 + 1.16 * u ** 2
  surface(carbon, 42, 10, (u, v) => pod(mix(0.025, 0.873, u), sweep(u) - v * 1.25, 0.005))
  surface(pearl, 42, 5, (u, v) =>
    pod(mix(0.025, 0.873, u), sweep(u) + 0.035 + v * (0.078 + u * 0.107), 0.005)
  )
  label(pearl, 'APEX', (x, y) =>
    pod(mix(field ? 0.183 : 0.205, field ? 0.465 : 0.438, side < 0 ? x : 1 - x),
      mix(field ? 0.61 : 0.53, field ? -0.118 : 0.006, y), 0.009), chassis, 'side')
  for (let i = 0; i < 8; i++) {
    surface(carbon, 2, 8, (u, v) => pod(0.286 + i * 0.025 + 0.011 * u + 0.032 * v, mix(1.41, 0.88, v), 0.005))
  }
  if (field) {
    label(pearl, '', (x, y) =>
      cover(mix(0.341, 0.591, side < 0 ? x : 1 - x), PI / 2 - side * mix(0.45, 1.048, y), 0.007),
      chassis, 'engine')
    // Fasteners and the trailing edges of the cooling louvres catch the light
    // without another material or draw call.
    for (let i = 0; i < 8; i++) {
      surface(steel, 1, 4, (u, v) =>
        pod(0.297 + i * 0.025 + 0.002 * u + 0.032 * v, mix(1.41, 0.88, v), 0.005))
    }
    for (const u of [0.21, 0.32, 0.44]) {
      surface(steel, 3, 3, (x, y) => pod(u + x * 0.005, 0.68 + 0.048 * y, 0.004))
    }
  } else {
    surface(pearl, 26, 4, (u, v) =>
      cover(mix(0.22, 0.814, u), PI / 2 - side * (0.53 + u * 0.64 + v * 0.14), 0.007))
  }
  label(carbon, '27', (x, y) =>
    cover(mix(0.389, 0.502, side < 0 ? x : 1 - x), PI / 2 - side * mix(1.073, 1.534, y), 0.008)
  )
  for (let i = 0; i < 3; i++) {
    surface(carbon, 10, 2, (u, v) => [
      side * (0.495 + i * 0.122 + 0.126 * u),
      0.062 + v * (0.085 + 0.12 * sin(u * PI)),
      -0.988 + 0.342 * u + 0.082 * i,
    ])
  }
  hose(
    carbon,
    [
      [side * 0.656, 0.088, -0.836],
      [side * 0.814, 0.108, -0.428],
      [side * 0.819, 0.102, 0.76],
      [side * 0.801, 0.101, 1.456],
    ],
    0.015
  )
}

// Open cockpit, lowered steering wheel, driver, halo and wing mirrors.
driverPart = true
block(carbon, [0, 0.559, -0.324], [0.282, 0.128, 0.041], 0.014, [-0.32, 0, 0])
block(black, [0, 0.565, -0.301], [0.118, 0.082, 0.008], 0, [-0.32, 0, 0])
driverPart = false
// A single sweep keeps the halo smooth across the driver's sightline.
const hoop = (side) => [
  [side * 0.197, 0.684, 0.227],
  [side * 0.24, 0.826, 0.055],
  [side * 0.224, 0.856, -0.286],
  [side * 0.129, 0.858, -0.451],
]
hose(carbon, [...hoop(-1), [0, 0.849, -0.494], ...hoop(1).reverse()], 0.026, 80)
const wheelFace = (x, y, depth) => [
  x,
  0.559 + y * cos(0.32) + depth * sin(0.32),
  -0.324 - y * sin(0.32) + depth * cos(0.32),
]
for (const side of sides) {
  driverPart = true
  for (const [x, y, cap] of [
    [0.077, 0.038, side > 0 ? gold : lamp],
    [0.102, 0.036, side > 0 ? mirror : pearl],
    [0.078, 0.012, side > 0 ? pearl : yellow],
  ]) {
    strut(black, wheelFace(side * x, y, 0.02), wheelFace(side * x, y, 0.024), 0.0105)
    strut(steel, wheelFace(side * x, y, 0.024), wheelFace(side * x, y, 0.025), 0.0084)
    strut(cap, wheelFace(side * x, y, 0.025), wheelFace(side * x, y, 0.029), 0.0068, 0.0061)
  }
  for (let j = 0; j < 13; j++) {
    const angle = (j * PI) / 8 - PI / 4
    const x = side * 0.088 + 0.022 * cos(angle),
      y = -0.022 + 0.022 * sin(angle)
    strut(j === 8 ? yellow : pearl, wheelFace(x, y, 0.0206), wheelFace(x, y, 0.0215), 0.0013)
  }
  strut(black, wheelFace(side * 0.088, -0.022, 0.02), wheelFace(side * 0.088, -0.022, 0.03), 0.017, 0.014)
  block(side > 0 ? gold : mirror, wheelFace(side * 0.088, -0.022, 0.031), [0.008, 0.026, 0.007], 0.001, [
    -0.32,
    0,
    0.47 * side,
  ])
  block(pearl, [side * 0.14, 0.546, -0.292], [0.049, 0.084, 0.065], 0.018)
  for (let digit = 0; digit < 4; digit++) {
    block(pearl, [side * 0.135, 0.59 - digit * 0.016, -0.296], [0.046, 0.0156, 0.048], 0.007, [
      -0.32,
      0,
      side * 0.12,
    ])
  }
  strut(pearl, [side * 0.132, 0.57, -0.273], [side * 0.108, 0.558, -0.277], 0.014, 0.011)
  strut(carbon, [side * 0.145, 0.474, 0.076], [side * 0.134, 0.536, -0.3], 0.058, 0.04)
  driverPart = false
  hose(
    carbon,
    [
      [side * 0.235, 0.579, -0.42],
      [side * 0.481, 0.647, -0.501],
      [side * 0.567, 0.651, -0.471],
    ],
    0.009
  )
  strut(black, [side * 0.602, 0.56, -0.351], [side * 0.569, 0.642, -0.485], 0.007)
  block(paint, [side * 0.576, 0.681, -0.475], [0.173, 0.067, 0.085], 0.021, [0, -side * 0.17, 0])
  block(mirror, [side * 0.57, 0.68, -0.432], [0.138, 0.044, 0.004], 0, [0, -side * 0.17, 0])
}
strut(carbon, [0, 0.595, -0.548], [0, 0.852, -0.495], 0.022, 0.016)
strut(gold, [0, 0.814, -0.503], [0, 0.84, -0.496], 0.019)
if (field) {
  // Separate chin, crown and visor profiles. All the stripes follow the shell,
  driverPart = true
  // including the swept cheek panel that wraps behind the hinge.
  const ceramic = finish('Ceramic', 0xe8e9e2, 0.21, 0.28)
  const profile = new T.CatmullRomCurve3(
    [
      // height, half-width and forward radius in mm
      [577, 92, 119],
      [584, 108, 146],
      [601, 116, 156],
      [630, 122, 165],
      [664, 128, 158],
      [690, 132, 149],
      [724, 135, 149],
      [765, 134, 148],
      [789, 129, 142],
      [821, 115, 127],
      [845, 90, 103],
      [862, 55, 64],
      [869, 20, 24],
      [870, 0.1, 0.1],
    ].map(vec),
    false,
    'catmullrom',
    0.45,
  )
  function shell(a, h, lift = 0) {
    const { x: y, y: w, z: front } = profile.getPoint(h / 13)
    const rear = h < 5 ? 98 + h * 10 : front
    const reach = mix(front, rear, (1 - cos(a)) / 2)
    const rake = Math.max(0, 1 - h / 5) * (1 - cos(a)) * 19
    return [
      ((w + lift) * sin(a)) / 1000,
      (y + rake + lift * Math.max(0, (h - 8) / 5)) / 1000,
      0.037 - ((reach + lift) * cos(a)) / 1000,
    ]
  }
  surface(ceramic, 32, 56, (u, v) => shell(v * 2 * PI, u * 13), chassis, true)
  function band(mat, arc, lo, hi, offset) {
    surface(mat, 6, 52, (u, v) => {
      const a = (2 * v - 1) * arc
      return shell(a, mix(lo(a), hi(a), u), offset)
    })
  }
  band(
    carbon,
    PI,
    () => 0,
    () => 1.13,
    1.6,
  )
  band(
    pearl,
    PI,
    () => 1.22,
    (a) => 2.1 + 2.2 * Math.sin(a * 0.51) ** 2,
    1.9,
  )
  band(
    carbon,
    PI,
    (a) => 2.18 + 2.2 * Math.sin(a * 0.51) ** 2,
    (a) => 2.41 + 2.3 * Math.sin(a * 0.51) ** 2,
    2,
  )
  band(
    pearl,
    PI,
    (a) => 7.24 + 0.6 * cos(a),
    (a) => 9.4 - 0.6 * cos(a),
    2,
  )
  band(
    carbon,
    PI,
    (a) => 9.45 - 0.6 * cos(a),
    (a) => 9.78 - 0.6 * cos(a),
    2,
  )
  const bottom = (a) => 4.72 + 0.74 * (1 - cos(a))
  const top = (a) => 7.33 - 0.38 * (1 - cos(a))
  band(
    black,
    1.63,
    (a) => bottom(a) - 0.22,
    (a) => top(a) + 0.22,
    3.5,
  )
  band(mirror, 1.47, bottom, top, 5.4)
  band(carbon, 1.4, (a) => top(a) - 0.37, top, 6)
  for (const side of sides) {
    surface(pearl, 16, 3, (u, v) => shell(side * (0.21 + v * 0.24 + u * 0.21), 8.8 + u * 3.9, 2.4))
    const hinge = (x) => [side * x, 0.729, 0.032]
    strut(carbon, hinge(0.133), hinge(0.143), 0.021, 0.017)
    strut(steel, hinge(0.143), hinge(0.145), 0.0115)
    strut(black, hinge(0.145), hinge(0.146), 0.005)
    for (const n of [0, 1, 2]) {
      surface(black, 4, 5, (u, v) =>
        shell(side * (0.44 + n * 0.112 + v * 0.065 + 0.098 * u), 2.92 + u * 0.96, 2.3),
      )
    }
    surface(black, 4, 6, (u, v) => shell(side * (0.025 + v * 0.21), 3.45 + u * 0.71, 2))
    block(carbon, [side * 0.118, 0.524, 0.018], [0.143, 0.148, 0.21], 0.056, [0.38, 0, -side * 0.2])
    block(pearl, [side * 0.11, 0.549, -0.053], [0.061, 0.111, 0.114], 0.019, [0.74, 0, -side * 0.3])
    block(black, [side * 0.11, 0.533, -0.116], [0.064, 0.033, 0.009], 0.003, [0.74, 0, -side * 0.3])
    strut(carbon, [side * 0.153, 0.499, 0.038], [side * 0.141, 0.528, -0.214], 0.07, 0.049)
    strut(pearl, [side * 0.141, 0.525, -0.197], [side * 0.137, 0.53, -0.223], 0.051, 0.049)
  }
  block(black, [0, 0.509, 0.045], [0.323, 0.174, 0.27], 0.065, [0.42, 0, 0])
  strut(black, [0, 0.536, 0.055], [0, 0.611, 0.041], 0.094, 0.114)
  driverPart = false
} else {
  add(pearl, new T.SphereGeometry(1, 36, 24).scale(0.13, 0.15, 0.145).translate(0, 0.737, 0.046))
  for (const [mat, y0, y1, arc] of [
    [mirror, -0.16, 0.335, 1.49],
    [gold, 0.35, 0.46, 3.142],
    [carbon, 0.48, 0.61, 3.142],
    [carbon, -0.75, -0.647, 3.142],
  ]) {
    surface(mat, 5, 30, (u, v) => {
      const a = mix(-arc, arc, v),
        b = mix(y0, y1, u)
      return [0.133 * sin(a) * cos(b), 0.737 + 0.153 * sin(b), 0.046 - 0.149 * cos(a) * cos(b)]
    })
  }
}

// Cambered foils, swept in plan view and raised into the rear endplates.
function foil(mat, width, z, chord, y, lift, sweep, tip, thickness) {
  const point = (x, t, rise = 0) => {
    const f = abs(x / width)
    return [x, y + tip * f ** 6 + lift * (0.28 * t + 0.72 * t * t) + rise, z + sweep * f ** 1.65 + t * chord]
  }
  surface(
    mat,
    46,
    20,
    (u, v) => {
      const angle = v * 2 * PI
      return point(
        mix(-width, width, u),
        (1 - cos(angle)) / 2,
        thickness * sin(angle) * (1 + 0.48 * cos(angle))
      )
    },
    chassis,
    true
  )
  return point
}
foil(carbon, 0.985, -2.76, 0.251, 0.09, 0.043, 0.19, 0.04, 0.019)
const mainPlane = foil(paint, 0.985, -2.54, 0.115, 0.158, 0.039, 0.151, 0.036, 0.011)
if (field) for (const side of sides)
  label(carbon, '', (x, y) =>
    mainPlane(0.55 * side + (0.5 - x) * 0.637, mix(0.93, 0.05, y), 0.014), chassis, 'front')
foil(carbon, 0.985, -2.432, 0.104, 0.221, 0.043, 0.118, 0.038, 0.01)
foil(paint, 0.985, -2.331, 0.078, 0.28, 0.039, 0.079, 0.031, 0.009)
foil(carbon, 0.495, 2.152, 0.269, 0.431, 0.135, 0.035, 0.048, 0.015)
foil(carbon, 0.524, 2.222, 0.317, 0.692, 0.134, 0.022, 0.085, 0.025)
const flap = foil(paint, 0.524, 2.487, 0.25, 0.836, 0.115, 0.023, 0.049, 0.015)
label(pearl, 'APEX', (x, y) => flap(mix(-0.35, 0.35, x), mix(0.87, 0.174, y), -0.023), chassis, 'wing')
label(carbon, 'APEX', (x, y) => flap(mix(0.35, -0.35, x), mix(0.86, 0.24, y), 0.024), chassis, 'wing')
block(carbon, [0, 0.93, 2.521], [0.049, 0.046, 0.201], 0.009, [-0.174, 0, 0])
strut(steel, [0, 0.804, 2.392], [0, 0.917, 2.458], 0.011)
for (const side of sides) {
  const plate = (mat, x, pts, depth) => {
    const shape = new T.Shape(pts.map(([z, y]) => new T.Vector2(-z, y)))
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    })
    add(mat, geo.rotateY(PI / 2).translate(side * x - depth / 2, 0, 0))
  }
  plate(
    paint,
    0.984,
    [
      [-2.59, 0.074],
      [-2.57, 0.149],
      [-2.354, 0.34],
      [-2.19, 0.37],
      [-2.132, 0.327],
      [-2.154, 0.068],
    ],
    0.016
  )
  block(carbon, [side * 0.98, 0.071, -2.364], [0.04, 0.017, 0.488], 0.005)
  plate(
    carbon,
    0.523,
    [
      [2.249, 0.25],
      [2.265, 0.793],
      [2.483, 0.943],
      [2.73, 1.011],
      [2.747, 0.909],
      [2.594, 0.675],
      [2.462, 0.582],
      [2.42, 0.244],
    ],
    0.012
  )
  plate(
    paint,
    0.533,
    [
      [2.27, 0.718],
      [2.278, 0.798],
      [2.49, 0.946],
      [2.727, 1.013],
      [2.748, 0.913],
      [2.582, 0.684],
      [2.415, 0.651],
    ],
    0.009
  )
  label(pearl, '27', (x, y) => [side * 0.542, mix(0.845, 0.707, y), mix(2.371, 2.584, side < 0 ? x : 1 - x)])
  label(pearl, '27', (x, y) => [
    side * 0.996,
    mix(0.281, 0.142, y),
    mix(-2.365, -2.192, side < 0 ? x : 1 - x),
  ])
  block(lamp, [side * 0.524, 0.432, 2.451], [0.014, 0.122, 0.018])
  for (const x of [0.25, 0.55, 0.83]) {
    strut(
      carbon,
      [side * x, 0.106, -2.576 + 0.13 * x],
      [side * x, 0.3 + 0.032 * x, -2.311 + 0.091 * x],
      0.008
    )
  }
}

// Slicks use a continuous radius profile, including the shoulder, bead, rim lip and recessed cover.
for (const front of [true, false])
  for (const side of sides) {
    const id = (front ? 'F' : 'R') + (side < 0 ? 'L' : 'R')
    const w = front ? 0.154 : 0.198
    const axle = front ? -car.frontAxle : car.rearAxle
    const center = 0.999 - w
    const pivot = group(scene, 'Steer_' + id)
    pivot.position.set(side * center, car.radius, axle)
    const wheel = group(pivot, 'Wheel_' + id)
    function ring(mat, profile, steps = 72) {
      surface(
        mat,
        profile.length - 1,
        steps,
        (u, v) => {
          const [x, r] = profile[Math.round(u * (profile.length - 1))]
          return [side * x, r * cos(v * 2 * PI), r * sin(v * 2 * PI)]
        },
        wheel,
        true
      )
    }
    const shoulder = [
      [w - 0.038, car.radius],
      [w - 0.022, 0.357],
      [w - 0.011, 0.35],
      [w - 0.005, 0.341],
      [w - 0.002, 0.322],
      [w, 0.298],
      [w - 0.001, 0.27],
      [w - 0.006, 0.248],
      [w - 0.014, 0.228],
    ]
    ring(tyre, [...shoulder.map(([x, r]) => [-x, r]).reverse(), [0, car.radius], ...shoulder])
    ring(alloy, [
      [-w + 0.01, 0.232],
      [w - 0.012, 0.235],
      [w - 0.002, 0.24],
      [w, 0.236],
      [w - 0.005, 0.229],
      [w - 0.016, 0.221],
      [w - 0.024, 0.146],
      [w - 0.02, 0.083],
      [w - 0.032, 0.06],
      [w - 0.05, 0.046],
    ])
    ring(
      black,
      [
        [-w + 0.012, 0.231],
        [-w + 0.014, 0.004],
      ],
      48
    )
    ring(
      steel,
      [
        [w - 0.009, 0.244],
        [w - 0.003, 0.242],
        [w - 0.002, 0.238],
      ],
      64
    )
    ring(
      black,
      [
        [w - 0.028, 0.062],
        [w - 0.018, 0.061],
        [w - 0.017, 0.028],
      ],
      48
    )
    ring(
      gold,
      [
        [w - 0.019, 0.037],
        [w - 0.001, 0.034],
        [w - 0.001, 0.023],
      ],
      6
    )
    ring(
      black,
      [
        [w - 0.003, 0.026],
        [w - 0.003, 0.001],
      ],
      24
    )
    for (let i = 0; i < 20; i++) {
      surface(
        black,
        2,
        3,
        (u, v) => {
          const a = ((i + 0.34 * v + 0.11 * u) * PI) / 10
          const r = 0.145 + 0.066 * u
          return [side * (w - 0.022 + 0.008 * u), r * cos(a), r * sin(a)]
        },
        wheel
      )
    }
    // The race tyre carries the coloured marks in its sidewall shader so
    // there is no decal shell or extra draw for each rotating wheel.
    if (!field) for (const limit of [0, PI]) {
      label(
        yellow,
        'APEX',
        (x, y) => {
          const a = (0.5 - x) * 1.22 * side + limit
          const r = 0.311 - 0.04 * y
          return [side * (w + 0.001), r * cos(a), r * sin(a)]
        },
        wheel
      )
      for (const [offset, radius, width, arc] of [
        [0, 0.324, 0.004, 1.5],
        [PI / 2, 0.288, 0.008, 1.6],
        [PI / 2, 0.268, 0.003, 1.6],
      ]) {
        surface(
          yellow,
          20,
          1,
          (u, v) => {
            const a = limit + offset + (u - 0.5) * arc
            const r = radius + v * width
            return [side * (w + (radius > 0.31 ? -0.001 : 0.001)), r * cos(a), r * sin(a)]
          },
          wheel
        )
      }
    }
    // Suspension stays on the chassis while the hub steers and the rim rotates.
    const hub = side * (center - w + 0.03)
    for (const dz of [-1, 1]) {
      for (const level of [0.204, 0.431]) {
        // The nose rises over the front axle and the rear box narrows below the exhaust.
        const pickup = front ? (level < 0.3 ? 0.294 : 0.386) : level < 0.3 ? 0.24 : 0.341
        strut(
          carbon,
          [side * 0.061, pickup, axle + dz * (front ? 0.357 : 0.334)],
          [hub, level + 0.035, axle + dz * 0.029],
          0.023,
          0.015
        )
      }
    }
    strut(
      carbon,
      [side * (front ? 0.117 : 0.073), front ? 0.479 : 0.373, axle + 0.113],
      [hub, 0.215, axle],
      0.017,
      0.013
    )
    strut(steel, [side * 0.101, 0.362, axle - 0.178], [hub, 0.36, axle - 0.113], 0.009)
    block(carbon, [-side * (w + 0.026), 0, -0.006], [0.078, 0.296, 0.229], 0.026, [0, 0, 0], pivot)
  }

for (const [parent, parts] of batches) {
  for (const [mat, geos] of parts) {
    const mesh = new T.Mesh(mergeGeometries(geos), mat)
    mesh.name = mat.name + '_' + parent.name
    parent.add(mesh)
  }
}

// Three's binary GLTFExporter uses FileReader even for a texture-free scene.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const binary = await new GLTFExporter().parseAsync(driverOnly ? chassis : scene, { binary: true })
if (driverOnly) {
  await new Promise(resolve => process.stdout.write(Buffer.from(binary), resolve))
  process.exit(0)
}
const { scene: loaded } = await new GLTFLoader().parseAsync(binary, '')
const bounds = new T.Box3().setFromObject(loaded, true)
const near = (a, b) => assert(Math.abs(a - b) < 0.0002, a + ' != ' + b)
near(bounds.min.y, 0)
near(bounds.min.z, -car.halfLength)
near(bounds.max.z, car.halfLength)
near(bounds.min.x, -car.halfWidth)
near(bounds.max.x, car.halfWidth)
let triangles = 0,
  meshes = 0
const finishes = new Set()
loaded.traverse((o) => {
  if (!o.isMesh) return
  triangles += o.geometry.index.count / 3
  meshes++
  finishes.add(o.material.name)
  for (const attr of ['position', 'normal']) assert(o.geometry.attributes[attr].array.every(Number.isFinite))
  if (o.material.name === 'Numbers') {
    assert(field && o.geometry.attributes.uv.array.every(v => v >= 0 && v <= 1))
  }
  if (o.material.name === 'paint') {
    assert(o.material.isMeshPhysicalMaterial)
    assert.equal(o.parent.name, 'Chassis')
  }
})
for (const name of ['paint', 'Rubber', 'Tail']) assert(finishes.has(name))
assert.equal(finishes.has('Numbers'), field)
for (const id of ['FL', 'FR', 'RL', 'RR']) {
  const wheel = loaded.getObjectByName('Wheel_' + id)
  const pivot = loaded.getObjectByName('Steer_' + id)
  assert.equal(wheel.parent, pivot)
  const expectedX = (id.endsWith('L') ? -1 : 1) * (id.startsWith('F') ? 0.845 : 0.801)
  near(pivot.position.x, expectedX)
  near(pivot.position.y, car.radius)
  near(pivot.position.z, id.startsWith('F') ? -car.frontAxle : car.rearAxle)
  // The outside lettering stands 1 mm proud of the sidewall.
  const box = new T.Box3().setFromObject(wheel.getObjectByName('Rubber_Wheel_' + id), true)
  near(box.getCenter(new T.Vector3()).distanceTo(pivot.position), 0)
  near(box.min.y, 0)
  near(box.max.y, car.radius * 2)
  wheel.rotation.x = PI / 3
  if (id.startsWith('F')) pivot.rotation.y = 0.42
  loaded.updateMatrixWorld(true)
  near(wheel.getWorldPosition(new T.Vector3()).distanceTo(pivot.position), 0)
  near(new T.Box3().setFromObject(wheel, true).min.y, 0)
  console.log(id, pivot.position.toArray())
}
const out = new URL('../../output/stock-car/' + (field ? 'assets/formula/F26-field.glb' : car.file), import.meta.url)
await mkdir(new URL('.', out), { recursive: true })
await writeFile(out, new Uint8Array(binary))
console.log(out.pathname, { meshes, triangles, bytes: binary.byteLength, bounds })
