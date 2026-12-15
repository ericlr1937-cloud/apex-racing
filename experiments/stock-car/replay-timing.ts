import { shanghai25 } from './shanghai25-data'
import { clamp, lap } from './race'
import { apex, roadDistance } from './replay-path'
import { timingLines } from './shanghai-profile'
import { reaction } from './launch'

// Times stay in integer milliseconds through every timing line and after a seek.
export const field = shanghai25.entries.map((entry, grid) => {
  const starts = [0]
  for (const [a, b, c] of entry.sectors) starts.push(starts[starts.length - 1] + a + b + c)
  const stops = new Map(entry.stops.map(([n, lane, service]) => [n, { lane, service: service || 2400 }]))
  const tyres = entry.sectors.map((_, i) => entry.tyres.filter(([n]) => n <= i + 1).pop()![1])
  return { ...entry, grid, starts, stops, tyres, end: starts[starts.length - 1] }
})
export type Entry = (typeof field)[number]
export const endTime = Math.max(...field.map((c) => c.end))
export const leaderStarts = field[0].sectors.map((_, i) =>
  Math.min(...field.map((c) => c.starts[i] ?? Infinity)),
)
export const results = [...field].sort(
  (a, b) => (a.position > 0 ? a.position : 20 - a.position) - (b.position > 0 ? b.position : 20 - b.position),
)

function smooth(x: number) {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
function upper(times: number[], time: number) {
  let lo = 0,
    hi = times.length
  while (lo < hi) {
    const i = (lo + hi) >> 1
    if (times[i] <= time) lo = i + 1
    else hi = i
  }
  return Math.max(0, lo - 1)
}
export const leaderLap = (time: number) => upper(leaderStarts, time) + 1
const { distance, scale, interval } = shanghai25
const [s1, s2, s3] = field[0].sectors[27]
const split = s1 + s2,
  duration = split + s3
// The source is sampled every 200 ms except for a final 1 ms segment.
// Use derivatives in distance/ms, not distance/sample. A periodic endpoint
// keeps the two sides of the line at the same speed on a flying lap.
const rate = distance.slice(1).map((v, i) => (v - distance[i]) / Math.min(interval, duration - i * interval))
function tangent(a: number, b: number) {
  return a * b > 0 ? (2 * a * b) / (a + b) : 0
}
const slope = distance.map((_, i) => tangent(rate[i - 1] ?? rate[rate.length - 1], rate[i] ?? rate[0]))
function cubic(a: number, b: number, v: number, w: number, u: number) {
  const delta = b - a
  return a + u * (v + u * (3 * delta - 2 * v - w + u * (v + w - 2 * delta)))
}
function phase(t: number) {
  t = clamp(t, 0, duration)
  const i = Math.min(distance.length - 2, Math.floor(t / interval))
  const span = Math.min(interval, duration - i * interval)
  const f = (t - i * interval) / span
  return cubic(distance[i], distance[i + 1], slope[i] * span, slope[i + 1] * span, f) / scale
}
const atS1 = phase(s1), atS2 = phase(split)
// The integrated reference speed is a little short at both sector lines.
// Ease the residual over distance, leaving the boundary speeds unchanged.
function reference(t: number) {
  const x = phase(t)
  const a = timingLines[0] - lap * atS1, b = timingLines[1] - lap * atS2
  const correction = x < atS1 ? a * smooth(x / atS1)
    : x < atS2 ? a + (b - a) * smooth((x - atS1) / (atS2 - atS1))
      : b * (1 - smooth((x - atS2) / (1 - atS2)))
  return lap * x + correction
}
// Match the two warp rates at a measured sector boundary without moving
// that boundary. The correction and its derivative vanish outside 950 ms.
function easeSplit(delta: number, local: number, neighbour: number) {
  return delta * (neighbour - local) * 0.5 * (1 - smooth(Math.abs(delta) / 950))
}
const exitMarker = 3800
const laneRate = (stop: { lane: number; service: number }) =>
  reference(exitMarker) / (stop.lane - 1600 - stop.service)
const normalRate = (at: number) => at === exitMarker
  ? (reference(at + 0.5) - reference(at - 0.5)) : (lap * slope[at / interval]) / scale
// Warp a flying lap to every measured sector. The launch, pit channel and run-off
// after the flag have their own motion curves; their exact paths aren't telemetry.
export function sample(c: Entry, time: number) {
  const n = upper(c.starts, time)
  const t = Math.max(0, time - c.starts[n])
  const done = n === c.sectors.length
  let d = 0,
    pit = 0,
    stopped = false
  if (done) {
    const crossSpeed = (1000 * normalRate(0) * s3) / c.sectors[n - 1][2]
    d = c.position === 0 ? 0 : (56 * t) / 1000 + (crossSpeed - 56) * 2.4 * (1 - Math.exp(-t / 2400))
  } else {
    const [a, b, cc] = c.sectors[n]
    const exit = c.stops.get(n),
      enter = c.stops.get(n + 1)
    // Integrate a progressive release from the pit limiter. Solve for the
    // flying rate using the time left to S1, preserving both measured times.
    const rollingRate = exit ? laneRate(exit) / normalRate(exitMarker) : 0
    const rollout = exit ? Math.min(4200, (a - exit.lane + 1600) * 0.37) : 0
    const firstRate =
      n === 0
        ? c.number === 30
          ? (s1 - 2800) / (a - 12350)
          : s1 / (a - 4300 - reaction(c.grid) * 1000)
        : exit
          ? (s1 - exitMarker - rollingRate * rollout * 0.5) / (a - exit.lane + 1600 - rollout * 0.5)
          : s1 / a
    const middleRate = s2 / b,
      lastRate = s3 / cc
    if (t < a) {
      if (n === 0) {
        if (c.number === 30) {
          const u = Math.max(0, t - 11000)
          const release = (z: number) => z - 1350 * (1 - Math.exp(-z / 1350))
          d = reference(
            2800 + ((s1 - 2800) * release(u)) / release(a - 11000) + easeSplit(t - a, firstRate, middleRate),
          )
          pit = 1 - smooth(u / 4000)
        } else {
          const start = -7.75 - c.grid * 8
          const wait = 1000 * reaction(c.grid)
          const elapsed = Math.max(0, t - wait)
          const launch = (z: number) => z - 4300 * (1 - Math.exp(-z / 4300))
          // Ease in traction at clutch bite. Pay the distance back on the
          // straight, with zero derivative before the first braking zone.
          const u = elapsed / 1150
          const traction = 9 * (1 - (1 + u) * Math.exp(-u)) * (1 - smooth((elapsed - 2400) / 5800))
          d =
            reference((s1 * launch(elapsed)) / launch(a - wait) + easeSplit(t - a, firstRate, middleRate)) +
            start * (1 - smooth(elapsed / (a - wait))) - traction
        }
      } else if (exit) {
        const span = exit.lane - 1600,
          hold = exit.service
        const serviceAt = 2400 + (c.grid % 10) * 1000
        const rolling = t - clamp(t - serviceAt, 0, hold)
        const gap = rolling - serviceAt
        const ramp = Math.min(920, serviceAt, span - hold - serviceAt)
        const progress = (rolling - (ramp > 0 ? gap * (1 - smooth(Math.abs(gap) / ramp)) : 0)) / (span - hold)
        stopped = t >= serviceAt && t < serviceAt + hold
        pit = 1 - smooth((t - span) / 3100)
        const after = t - span
        const rampTime = Math.min(after, rollout)
        const released =
          firstRate * after + (rollingRate - firstRate) * rampTime * (1 - (0.5 * rampTime) / rollout)
        d =
          after < 0
            ? reference(exitMarker) * progress
            : reference(exitMarker + released + easeSplit(t - a, firstRate, middleRate))
      } else
        d = reference(
          firstRate * t +
            easeSplit(t - a, firstRate, middleRate) +
            easeSplit(t, firstRate, s3 / c.sectors[n - 1][2]),
        )
    } else if (t < a + b)
      d = reference(
        s1 +
          middleRate * (t - a) +
          easeSplit(t - a, middleRate, firstRate) +
          easeSplit(t - a - b, middleRate, lastRate),
      )
    else {
      const left = c.starts[n + 1] - time
      const clock = duration + easeSplit(t - a - b, lastRate, middleRate)
      if (enter) {
        pit = smooth((6100 - left) / 4500)
        // Slow to the pit limiter as the nose reaches the timing plane.
        const limit = laneRate(enter) / (normalRate(0) * lastRate)
        const remaining = left < 6000 ? left * (1 - (1 - limit) * (1 - left / 6000) ** 2) : left
        d = reference(clock - lastRate * remaining)
      } else
        d = reference(
          clock -
            lastRate * left +
            (n + 1 < c.sectors.length ? easeSplit(-left, lastRate, s1 / c.sectors[n + 1][0]) : 0),
        )
    }
  }
  const retired = done && !c.position
  const travel = n * lap + d
  const rankDistance = retired
    ? -1e6
    : done
      ? n * lap + (endTime - c.end) / 100000
      : c.number === 30 && time < 11000
        ? -500
        : travel
  return {
    c,
    n,
    travel,
    rankDistance,
    tyre: c.tyres[Math.min(n, c.tyres.length - 1)],
    pit,
    stopped,
    done,
    retired,
  }
}

// Generate passes relative to the ideal line. Smooth only the deviation:
// smoothing the racing line in time would straighten fast corners.
const step = 250
export function passingLines() {
  const count = Math.ceil(endTime / step) + 1
  const offset = field.map(() => new Float32Array(count))
  const referenceLine = field.map(() => new Float32Array(count))
  const weight = field.map(() => new Float32Array(count))
  const travel = new Float64Array(field.length)
  const last = new Int8Array(field.length)
  const choices = [0, 1, -1, 2, -2]
  const encounters: { left: number; right: number; start: number; end: number }[] = []
  const ongoing = new Map<number, (typeof encounters)[number]>()
  for (let i = 0; i < count; i++) {
    const time = i * step
    for (const c of field) {
      const k = c.grid,
        f = sample(c, time)
      travel[k] = f.retired || (f.done && time - c.end > 8000) ? -100000 : f.travel % lap
      const ideal = apex(roadDistance(f.travel))
      referenceLine[k][i] = ideal
      weight[k][i] = smooth((time - 5100) / 4900) * (1 - f.pit)
      // Reserve lanes in a common coordinate system. Assigning a side
      // against each car's own apex can create a cycle three abreast.
      const grid = (k % 2 ? 3.25 : -3.25) * (1 - smooth((time - 6000) / 7200))
      let best = 0,
        min = Infinity
      for (const lane of choices) {
        const y = grid + lane * 2.6
        let cost = Math.abs(lane) * 0.8 + Math.abs(lane - last[k]) * 0.54 + (Math.abs(y) > 5.35 ? 200 : 0)
        if (cost >= min) continue
        for (let j = 0; j < k; j++) {
          const diff = Math.abs(travel[j] - travel[k])
          if ((diff < 10 || Math.abs(lap - diff) < 10) && Math.abs(offset[j][i] - y) < 2.32) cost += 100
        }
        if (cost < min) {
          min = cost
          best = lane
        }
      }
      last[k] = best
      offset[k][i] = (grid + best * 2.6) * (1 - f.pit) + f.pit * 8.1
      if (travel[k] === -100000) continue
      for (let j = 0; j < k; j++) {
        if (travel[j] === -100000) continue
        const delta = Math.abs(travel[j] - travel[k])
        if (Math.min(delta, Math.abs(lap - delta)) > 7.4) continue
        const key = k * field.length + j
        const current = ongoing.get(key)
        if (current && i - current.end <= 4) current.end = i
        else {
          const left = offset[k][i] < offset[j][i] ? k : j
          const pair = { left, right: j + k - left, start: i, end: i }
          ongoing.set(key, pair)
          encounters.push(pair)
        }
      }
    }
  }
  // Leave room to race side by side. Fade the ideal line in and out over
  // 1.75 s, so a car doesn't swerve when the gap opens by a few metres.
  const traffic = field.map(() => new Uint8Array(count))
  for (const { start, end, left, right } of encounters) {
    for (let i = Math.max(0, start - 8); i <= Math.min(count - 1, end + 8); i++) {
      const level = Math.min(7, i - start + 8, end + 8 - i)
      traffic[left][i] = Math.max(traffic[left][i], level)
      traffic[right][i] = Math.max(traffic[right][i], level)
    }
  }
  for (const c of field) {
    const k = c.grid
    for (let i = 0; i < count; i++) {
      const a = offset[k], ideal = referenceLine[k][i]
      // Keeping the cars on the filtered arc in the opening spiral avoids
      // pulling side-by-side pairs back onto kinks in the raw centreline.
      const entry = smooth((i * step - 7100) / 2700) * (1 - smooth((i * step - 24100) / 3000))
      const freedom = 1 - (0.8 - 0.73 * entry) * smooth(traffic[k][i] / 7)
      weight[k][i] *= freedom
      referenceLine[k][i] = ideal * weight[k][i]
      // Share a corner symmetrically around its arc. The separation
      // constraint below still retains which driver took the inside.
      a[i] *= 1 - .94 * entry * smooth(traffic[k][i] / 7)
      const limit = Math.max(4.6, Math.abs(a[i]))
      a[i] = clamp(a[i] + referenceLine[k][i], -limit, limit)
    }
  }
  // Sorting cars independently at each tick can swap two lanes mid-pass.
  // Preserve the side chosen on entry until both wings clear, then smooth
  // the approach. Repeat for three-wide groups with shared neighbours.
  const temp = new Float32Array(count)
  for (let pass = 0; pass < 18; pass++) {
    for (let k = 0; k < field.length; k++) {
      const a = offset[k], ref = referenceLine[k]
      for (let i = 1; i < count - 1; i++)
        temp[i] = ref[i] + 0.25 * (a[i - 1] - ref[i - 1]) + 0.5 * (a[i] - ref[i]) + 0.25 * (a[i + 1] - ref[i + 1])
      a.set(temp.subarray(1, count - 1), 1)
    }
    for (const { start, end, left, right } of encounters) {
      for (let i = Math.max(0, start - 2); i <= Math.min(count - 1, end + 2); i++) {
        const a = offset[left],
          b = offset[right]
        const gap = 2.62 - (b[i] - a[i])
        if (gap <= 0) continue
        const shift = clamp(gap * 0.5, gap - Math.max(0, 5.15 - b[i]), Math.max(0, a[i] + 5.15))
        a[i] -= shift
        b[i] += gap - shift
      }
    }
  }
  for (const c of field) {
    const a = offset[c.grid], ref = referenceLine[c.grid]
    for (let i = 0; i < count; i++) a[i] -= ref[i]
  }
  return (c: Entry, time: number, metres = roadDistance(sample(c, time).travel)) => {
    const at = clamp(time / step, 0, count - 1),
      i = Math.min(count - 2, Math.floor(at)),
      a = offset[c.grid]
    const diff = a[i + 1] - a[i]
    const w = weight[c.grid]
    return apex(metres) * (w[i] + (w[i + 1] - w[i]) * (at - i)) + cubic(
      a[i],
      a[i + 1],
      tangent(a[i] - (a[i - 1] ?? a[i]), diff),
      tangent(diff, (a[i + 2] ?? a[i + 1]) - a[i + 1]),
      at - i,
    )
  }
}
