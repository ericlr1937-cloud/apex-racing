// Surveys and hand-placed control points both give a closed centreline in metres.
// Fit a periodic cubic spline and resample by arc length, so the speedometer,
// buildings, camera and wheel motion all use the same metre along the road.
import { imsProfile } from './ims-profile'
import { extraVerge, shanghaiHeight, shanghaiLength } from './shanghai-profile'
type Row = { x: number; z: number; left: number; right: number; bank: number; height: number }
const mix = (a: number, b: number, t: number) => a + t * (b - a)
function spline(a: number, b: number, c: number, d: number, t: number) {
  const u = 1 - t
  return (u ** 3 * a + (4 - 6 * t ** 2 + 3 * t ** 3) * b + (4 - 6 * u ** 2 + 3 * u ** 3) * c + t ** 3 * d) / 6
}

export function circuit(csv: string, line: number, trackId = 'shanghai') {
  const rows = csv
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((row, i) => {
      const [x, y, right, left] = row.split(',').map(Number)
      if (![x, y, right, left].every(Number.isFinite) || Math.min(left, right) < 2)
        throw Error('Invalid track row')
      const scan = trackId === 'ims'
      return {
        x,
        z: -y,
        right,
        left,
        height: scan ? imsProfile[2 * i] / 1000 : 0,
        bank: scan ? imsProfile[2 * i + 1] / 10000 : 0,
      }
    })
  const n = rows.length
  if (trackId === 'ims' && n * 2 !== imsProfile.length) throw Error('IMS survey/route mismatch')
  if (n < 4) throw Error('Incomplete track data')
  const nodes: Row[] = []
  const dist = [0]
  function addNode(k: number, t: number) {
    const i = nodes.length
    const smooth = (axis: keyof Row) =>
      spline(
        rows[(k + n - 1) % n][axis],
        rows[k][axis],
        rows[(k + 1) % n][axis],
        rows[(k + 2) % n][axis],
        t
      )
    const x = smooth('x'),
      z = smooth('z')
    nodes.push({
      x,
      z,
      left: smooth('left'),
      right: smooth('right'),
      height: smooth('height'),
      bank: smooth('bank'),
    })
    if (i) dist.push(dist[i - 1] + Math.hypot(x - nodes[i - 1].x, z - nodes[i - 1].z))
  }
  // A cubic B-spline's derivative blends three consecutive control edges.
  // Bound the integration step by the longest of them. Eight subdivisions
  // suffice for ~5 m survey spacing, but left 20 m chords on Harbour Drive.
  const edges = rows.map(({ x, z }, k) => {
    const next = rows[(k + 1) % n]
    return Math.hypot(next.x - x, next.z - z)
  })
  for (let k = 0; k < n; k++) {
    const span = Math.max(edges[(k + n - 1) % n], edges[k], edges[(k + 1) % n])
    const divisions = Math.max(8, Math.ceil(span / 0.7))
    if (nodes.length + divisions > 1_000_000) throw Error('Invalid lap distance')
    for (let i = 0; i < divisions; i++) addNode(k, i / divisions)
  }
  addNode(0, 0)
  const plan = dist[dist.length - 1]
  if (!Number.isFinite(plan) || plan <= line || plan > 100000) throw Error('Invalid lap distance')
  const shanghai = trackId === 'shanghai'
  const length = shanghai ? shanghaiLength : plan
  if (shanghai) {
    // Fit one uniform horizontal scale after adding elevation. Keep the
    // surveyed road widths in metres and resample by 3D arc length.
    const rise = nodes.map((node, i) => {
      node.height = shanghaiHeight(dist[i] * length / plan)
      return i ? node.height - nodes[i - 1].height : 0
    })
    const run = dist.map((s, i) => i ? s - dist[i - 1] : 0)
    let scale = length / plan
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < nodes.length; i++)
        dist[i] = dist[i - 1] + Math.hypot(scale * run[i], rise[i])
      if (pass < 2) scale *= length / dist[dist.length - 1]
    }
    for (const node of nodes) {
      node.x *= scale
      node.z *= scale
    }
  }
  const count = Math.round(length)
  const step = length / count
  const index = (s: number) => ((((s - line) % length) + length) % length) / step
  let j = 0
  const samples = Array.from({ length: count }, (_, i) => {
    const s = i * step
    while (dist[j + 1] < s) j++
    const a = nodes[j],
      b = nodes[j + 1],
      t = (s - dist[j]) / (dist[j + 1] - dist[j])
    return {
      x: mix(a.x, b.x, t),
      z: mix(a.z, b.z, t),
      left: mix(a.left, b.left, t),
      right: mix(a.right, b.right, t),
      height: mix(a.height, b.height, t),
      bank: mix(a.bank, b.bank, t),
    }
  })
  const axes = samples.map((_, i) => {
    const a = samples[(i + count - 3) % count],
      b = samples[(i + 3) % count]
    return Math.atan2(a.x - b.x, a.z - b.z)
  })
  const delta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
  const curves = axes.map(
    (_, i) => delta(axes[(i + 6) % count] - axes[(i + count - 6) % count]) / (12 * step)
  )
  // Only the inside verge has to taper in a tight corner. Use the local change
  // in heading, not the longer wheel-speed filter. Reserve room for the rail
  // cap (1.0875 × the verge width) and ease the taper over the approach/exit.
  function verges(side: number) {
    const widths = new Float32Array(count).fill(4)
    if (shanghai) for (let i = 0; i < count; i++) widths[i] += extraVerge(i * step, side)
    for (let i = 0; i < count; i++) {
      const turn = -side * delta(axes[(i + 1) % count] - axes[i])
      if (turn <= 0) continue
      const edge = side < 0 ? samples[i].left : samples[i].right
      const room = Math.max(0.5, ((0.86 * step) / turn - edge) / 1.0875)
      if (room >= widths[i] && room >= 4) continue
      for (let d = -26; d <= 26; d++) {
        const j = (i + d + count) % count
        const t = Math.min(1, Math.max(0, (Math.abs(d) - 3) / 23))
        widths[j] = Math.min(widths[j], mix(room, 4, t * t * (3 - 2 * t)))
      }
    }
    return widths
  }
  const margins = { left: verges(-1), right: verges(1) }
  const limits = curves.map((k) => Math.min(75, Math.sqrt(12 / Math.abs(k))))
  // Work backwards through the next braking zone including the lap boundary.
  for (let i = 2 * count - 1; i >= 0; i--) {
    limits[i % count] = Math.min(limits[i % count], Math.sqrt(limits[(i + 1) % count] ** 2 + 19 * step))
  }
  const start = index(100),
    k = Math.floor(start),
    u = start - k
  const a = samples[k],
    b = samples[(k + 1) % count]
  const ox = mix(a.x, b.x, u),
    oz = mix(a.z, b.z, u)
  const angle = axes[k] + u * delta(axes[(k + 1) % count] - axes[k])
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  function sample(s: number) {
    const f = index(s),
      i = Math.floor(f) % count,
      j = (i + 1) % count,
      t = f - Math.floor(f)
    const a = samples[i],
      b = samples[j]
    const x = mix(a.x, b.x, t) - ox,
      z = mix(a.z, b.z, t) - oz
    const heading = axes[i] + t * delta(axes[j] - axes[i]) - angle
    const curvature = mix(curves[i], curves[j], t)
    const left = mix(a.left, b.left, t)
    let right = mix(a.right, b.right, t)
    let leftMargin = mix(margins.left[i], margins.left[j], t)
    let rightMargin = mix(margins.right[i], margins.right[j], t)
    if (trackId === 'shanghai') {
      // Keep the original Shanghai T11/T14 calibration local to Shanghai.
      const metres = f * step * plan / length + line
      const smooth = (t: number) => {
        t = Math.max(0, Math.min(t, 1))
        return t * t * (3 - 2 * t)
      }
      const t11 = smooth(Math.abs(metres - 3280) / 15)
      const t14 = smooth((Math.abs(metres - 4936) - 8) / 17)
      right = mix(5.4, right, t14)
      if (t11 < 1) leftMargin = Math.min(leftMargin, mix(2.5, 4, t11))
      if (t14 < 1) rightMargin = Math.min(rightMargin, mix(0.45, 4, t14))
    }
    return {
      x: x * cos - z * sin,
      z: x * sin + z * cos,
      heading,
      bank: mix(a.bank, b.bank, t),
      height: mix(a.height, b.height, t),
      curved: Math.abs(curvature) > 1e-6,
      bendRadius: 1 / curvature,
      left,
      right,
      leftWall: left + leftMargin,
      rightWall: right + rightMargin,
      limit: mix(limits[i], limits[j], t),
    }
  }
  return { length, sample }
}
