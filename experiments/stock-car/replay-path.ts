import { clamp, course, finish, lap, wrap } from './race'
import { shanghaiLength } from './shanghai-profile'

// Metres after the line, metres to the right, smoothing distance in metres.
// These are art-directed Shanghai turn-ins and exits, not GPS observations.
// Smoothing in world space rounds the centreline's short, abrupt kinks.
const marks = [
  [0, 0, 19], [416, -4.1, 22], [582, 1.25, 19], [690, -3.95, 14],
  [748, 0.9, 11], [784, -1.8, 11], [824, 1.3, 10], [868, -0.3, 10],
  [908, 1.7, 11], [944, -0.8, 13], [995, 0.5, 17], [1049, -0.45, 21],
  [1150, 4, 26], [1260, -3.5, 29], [1353, 0.2, 32], [1470, -4.2, 24],
  [1545, -4.1, 12], [1590, 0.2, 8], [1675, -4, 15], [1850, 4.1, 24],
  [2000, -1.6, 22], [2110, 1.7, 21], [2225, -4.1, 22], [2370, 1.3, 18],
  [2485, 4.2, 14], [2555, -1.4, 10], [2623, 2.75, 13], [2666, -0.6, 18],
  [2810, 3.9, 24], [3080, 4, 16], [3145, 1.1, 9], [3224, 1.5, 11],
  [3305, -3.8, 16], [3420, 1.05, 19], [3575, -4.2, 24], [4220, -2.9, 25],
  [4740, -4.25, 10], [4780, -4.2, 10], [4801, -4.2, 10], [4840, -4, 10],
  [4900, 1.5, 16], [5060, 4, 19.3], [5130, 4.1, 19.3], [5175, 4.1, 19.3],
  [5220, 4, 19.3], [5275, 4.1, 21], [5442, 0, 19],
].map(([s, d, w]) => [s * shanghaiLength / 5442, d, w])

function bake() {
  const count = Math.round(lap)
  const step = lap / count
  const rows = Array.from({ length: count }, (_, i) => {
    const road = course(finish + i * step)
    const rightX = Math.cos(road.heading), rightZ = -Math.sin(road.heading)
    const next = marks.findIndex(([at]) => at > i * step)
    const [start, lane, width] = marks[next - 1]
    const [end, exit, span] = marks[next]
    const t = (i * step - start) / (end - start)
    const u = t * t * (3 - 2 * t)
    const offset = lane + (exit - lane) * u
    return { road, rightX, rightZ, sigma: width + u * (span - width),
      x: road.x + rightX * offset, z: road.z + rightZ * offset }
  })
  const guide = rows.map(({ sigma }, i) => {
    let x = 0, z = 0, total = 0
    const n = Math.ceil(sigma * 3)
    for (let j = -n; j <= n; j++) {
      const p = rows[(i + j + count) % count]
      const weight = Math.exp(-0.5 * (j / sigma) ** 2)
      x += p.x * weight
      z += p.z * weight
      total += weight
    }
    return { x: x / total, z: z / total }
  })

  // Intersect the filtered curve with each road normal. This keeps the
  // limits, side-by-side passes, pit entry and tyre contact in road space.
  const line = rows.map(({ road, rightX, rightZ }, i) => {
    let k = i
    const at = (k: number) => guide[(k + count) % count]
    const along = (k: number) => (at(k).x - road.x) * rightZ - (at(k).z - road.z) * rightX
    while (k > i - 24 && along(k) > 0) k--
    while (k < i + 24 && along(k + 1) < 0) k++
    const u = clamp(-along(k) / Math.max(0.001, along(k + 1) - along(k)), 0, 1)
    const x = at(k).x + u * (at(k + 1).x - at(k).x) - road.x
    const z = at(k).z + u * (at(k + 1).z - at(k).z) - road.z
    return clamp(x * rightX + z * rightZ, 1.52 - road.left, road.right - 1.52)
  })
  // A metre down the centre of a hairpin can be much shorter on the
  // inside. Parameterise by arc length locally. Distribute the difference
  // over the approaches instead of braking and accelerating at the apex.
  const arc = [0]
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count
    const a = rows[i], b = rows[j]
    arc.push(arc[i] + Math.hypot(
      b.road.x + line[j] * b.rightX - a.road.x - line[i] * a.rightX,
      b.road.z + line[j] * b.rightZ - a.road.z - line[i] * a.rightZ,
    ))
  }
  const phase = arc.map((length, i) => {
    const n = Math.min(66, i, count - i)
    let mean = 0
    for (let j = -n; j <= n; j++) mean += arc[i + j]
    return i * step + length - mean / (2 * n + 1)
  })
  let j = 0
  const correction = rows.map((_, i) => {
    while (j + 1 < count && phase[j + 1] < i * step) j++
    return (j + (i * step - phase[j]) / (phase[j + 1] - phase[j]) - i) * step
  })
  return { line, correction, step }
}

let baked: ReturnType<typeof bake> | undefined
function lookup(metres: number, table: 'line' | 'correction') {
  baked ??= bake()
  const a = baked[table], t = wrap(metres) / baked.step
  const i = Math.min(a.length - 1, Math.floor(t))
  return a[i] + (t - i) * (a[(i + 1) % a.length] - a[i])
}
export const roadDistance = (metres: number) => metres + lookup(metres, 'correction')
export const apex = (roadMetres: number) => lookup(roadMetres, 'line')
