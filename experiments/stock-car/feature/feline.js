import * as T from 'three'

// Measurements in mm in head space. The ocular surface, nose leather and
// whisker follicles all sit on this same section through the skull.
const { sin, cos, abs, exp, PI, sqrt } = Math
const { smoothstep, lerp, clamp } = T.MathUtils
const sections = [ // height, front, back, half breadth
  [-50, 33, 32, .1], [-48, 47, 15, 15], [-45, 56, -7, 23],
  [-40, 62, -23, 32], [-34, 63, -39, 41], [-28, 65, -49, 49],
  [-21, 64, -57, 56], [-13, 60, -62, 59], [-4, 54, -64, 58],
  [3, 51, -65, 56], [11, 51, -65, 54], [20, 50, -63, 52],
  [29, 45, -60, 49], [37, 36, -54, 43], [44, 20, -45, 33],
  [48, 6, -33, 22], [50, -11, -12, .1]
]
const last = sections.length - 1
function profile(y, k) {
  let i = 0
  while (i < last - 1 && sections[i + 1][0] < y) i++
  const a = sections[Math.max(i - 1, 0)], b = sections[i]
  const c = sections[i + 1], d = sections[Math.min(last, i + 2)]
  const span = c[0] - b[0], u = clamp((y - b[0]) / span, 0, 1)
  const left = (c[k] - a[k]) / (c[0] - a[0])
  const right = (d[k] - b[k]) / (d[0] - b[0])
  return lerp(b[k], c[k], u * u * (3 - 2 * u)) +
    span * u * (1 - u) * ((1 - u) * left - u * right)
}
const bell = a => exp(-a * a)
const spot = (a, b) => exp(-a * a - b * b)

function noseAndCheek(y, z, x) {
  const w = abs(z)
  const pads = 9.8 * spot((y + 22) / 10.2, (w - 10) / 11.8)
    + 4.3 * spot((y + 22) / 10, (w - 19) / 8.5)
  const bridge = 13 * spot((y + 12) / 13, w / 7.9)
  const lip = -2.7 * spot((y + 26) / 8, w / 1.5)
    - 2.9 * spot((y + 33 - 3 * (w / 16) ** 2) / 1.5, w / 20)
  const cheek = 4.8 * spot((y + 13) / 12, (w - 30) / 15)
  const socket = 3.5 * spot((y - 13) / 6, (w - 21) / 14)
    - 2.9 * spot((y - 2) / 6, (w - 21) / 10)
  const relief = pads + bridge + lip + cheek + socket
  // The globe is set at an angle to the bridge. Ease the eyelid surface
  // into the cheek beyond the outer canthus, keeping the same curvature
  // beneath the moving lid even when the cat shuts its eyes.
  const dz = w - 22, dy = y - 2.7, r = Math.hypot(dz / 11.5, dy / 8.5)
  const eye = 53.35 - .47 * dz - .032 * dz * dz - .039 * dy * dy
  return lerp(eye - x, relief, smoothstep(r, .88, 1.69))
}

export function cheekX(y, z) {
  const front = profile(y, 1), back = profile(y, 2)
  const f = sqrt(Math.max(0, 1 - (z / profile(y, 3)) ** 2))
  const x = .5 * (front + back + f * (front - back))
  return x + smoothstep(f, 0, .55) * noseAndCheek(y, z, x)
}

// Fine pale fur lining the lids, an M on the forehead, broken bars trailing
// from the eye and the cheek. The colour follows the skin, including blinks.
function markings(coat, x, y, z, f) {
  const w = abs(z), side = z > 0 ? 1 : -1
  const front = smoothstep(f, .22, .74)
  const noise = .35 * sin(z * .81 + cos(.74 * y)) + .38 * cos(y * .89 - .56 * x)
  const brow = w - .13 * (y - 8) + 1.5 * cos(y * .165 + .8 * side) + noise
  const forehead = .8 * bell((brow - 6 - .12 * y) / 2.1) +
    .9 * bell((brow - 18 - 2 * sin(.142 * y)) / 3.4) + .54 * bell((brow - 32) / 3.2)
    + .63 * bell((y - 27 + 1.05 * w + noise) / 2.5) * (1 - smoothstep(w, 6, 13))
  const flow = y + .25 * x + 1.3 * cos(.11 * z) + 1.4 * noise
  const bars = 1.04 * bell((flow - 12.8) / 2.7) + .88 * bell((flow - 1) / 3.8)
    + .53 * bell((flow + 10) / 2.6)
  const u = (w - 22) / 11.55, v = (y - 2.8 - 1.85 * u) / 8.2
  const rim = sqrt(u * u + v * v)
  const socket = front * (1 - smoothstep(rim, 1.12, 1.9))
  const white = smoothstep(-y + 8.5 * f - .25 * w + 1.15 * noise, 11, 25)
  const streak = lerp(bars * smoothstep(w, 21, 34), forehead, smoothstep(y, 5, 18))
  const stripe = streak * (1 - socket) + .15 * noise +
    .67 * spot((w - 12 + .47 * y) / 2.4, (y + 4) / 5.5) * front
  const c = coat(stripe, Math.max(white, socket * (.36 + .24 * v)))
  const corner = spot((w - 12) / 3, (y + 1) / 3) + spot((w - 34) / 4, (y - 6) / 2)
  const shadow = front * (.22 * bell((rim - .96) / .27) + .54 * corner)
  const freckle = spot((w - 16) / 7, (y + 21) / 6) * front
  return c.multiplyScalar((1 + .085 * noise) * (1 - .2 * freckle - shadow))
}

export function tabbyHead(coat) {
  const m = 130, n = 228
  const p = [], rgb = [], tris = []
  for (let j = 0; j <= m; j++) {
    const y = -50 * cos(PI * j / m)
    const front = profile(y, 1), back = profile(y, 2), breadth = profile(y, 3)
    for (let i = 0; i < n; i++) {
      const a = 2 * PI * i / n, f = cos(a), z = breadth * sin(a)
      const base = .5 * (front + back + f * (front - back))
      const x = base + smoothstep(f, 0, .55) * noseAndCheek(y, z, base)
      p.push(.001 * x, .001 * y, .001 * z)
      rgb.push(...markings(coat, x, y, z, f))
      if (j === m) continue
      const a0 = j * n + i, a1 = j * n + (i + 1) % n
      tris.push(a0, a0 + n, a1, a1, a0 + n, a1 + n)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(tris)
  g.computeVertexNormals()
  return g
}

// The aperture slides over a corneal dome. Iris coordinates stay in the
// original optical plane as the lids meet so the pupil never flattens.
export function tabbyEye(head, side) {
  const nx = 78, ny = 46, count = (nx + 1) * (ny + 1)
  const pos = new T.BufferAttribute(new Float32Array(3 * count), 3)
  const rgb = new T.BufferAttribute(new Float32Array(3 * count), 3)
  const g = new T.BufferGeometry(), tris = []
  g.setAttribute('position', pos)
  g.setAttribute('color', rgb)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + nx + 1
    if (side > 0) tris.push(a, b, b + 1, a, b + 1, a + 1)
    else tris.push(a, b + 1, b, a, a + 1, b + 1)
  }
  g.setIndex(tris)
  const eye = new T.Mesh(g, new T.MeshPhysicalMaterial({
    vertexColors: true, roughness: .24, specularIntensity: .14
  }))
  eye.frustumCulled = false
  head.add(eye)
  const iris = new T.Color(0x849679), core = new T.Color(0x3b4636)
  const pupil = new T.Color(0x080c0b), edge = new T.Color(0x251810), c = new T.Color()
  let open = 1, gaze = 0
  function update(amount, look) {
    if (amount === open && look === gaze && g.attributes.normal) return
    open = amount
    gaze = look
    for (let i = 0; i <= nx; i++) {
      const q = i * 2 / nx - 1, z = 22 + 11.45 * q
      const curve = Math.pow(1 - q * q, .67), centre = 2.75 + 1.85 * q
      const y0 = centre - curve * (1.3 + open * (6.3 - 1.36 * q))
      const y1 = centre + curve * (.08 + open * (8.05 + .44 * q))
      for (let j = 0; j <= ny; j++) {
        const y = lerp(y0, y1, j / ny)
        const h = i + (nx + 1) * j, offset = (y - 2.5) / 8.1
        const dome = Math.max(0, 1 - .91 * q * q - .65 * offset * offset)
        const x = cheekX(y, z) + .22 + 1.45 * dome * dome
        pos.setXYZ(h, .001 * x, .001 * y, side * .001 * z)
        const u = (z - 21.8 - side * gaze) / 9.6, v = (y - 3) / 9.7
        const r = sqrt(u * u + v * v), a = Math.atan2(v, u)
        const radial = .16 * cos(57 * a + 4 * r) + .09 * cos(100 * a - r * 7) + .064 * sin(91 * r - 17 * a)
        const dark = sqrt((u * 2.07) ** 2 + (v * 1.18) ** 2)
        c.copy(core).lerp(iris, smoothstep(dark, 1, 1.48) * (1 - smoothstep(r, .87, 1.09)))
        c.multiplyScalar((1 + radial) * (.58 + .47 * smoothstep(-v, -.4, .39)))
        c.lerp(pupil, 1 - smoothstep(dark, .95, 1.035))
        const rim = Math.min(y1 - y, y - y0, (1 - abs(q)) * 11.7)
        c.multiplyScalar(.29 + .71 * smoothstep(y1 - y, .9, 5))
        c.lerp(edge, 1 - smoothstep(rim, .54, 1.45))
        rgb.setXYZ(h, c.r, c.g, c.b)
      }
    }
    pos.needsUpdate = rgb.needsUpdate = true
    g.computeVertexNormals()
  }
  update(1, 0)
  return { look: update, narrow: scale => update(open * scale, gaze) }
}
