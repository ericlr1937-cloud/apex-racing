import { circuit } from './circuit'
import { Timing } from './timing'

// The two drivers share one selected chassis. Only change it between sessions.
export const hasGarage = typeof document !== 'undefined' && !!document.getElementById('catalog')
export const turbo = {
  id: '930',
  frontAxle: 1.2503,
  rearAxle: 1.0633,
  radius: 0.3202,
  halfWidth: 0.9645,
  halfLength: 2.185,
}
export const gt = {
  id: 'xz',
  frontAxle: 1.54,
  rearAxle: 1.15,
  radius: 0.32917735,
  halfWidth: 0.968,
  halfLength: 2.347,
}
export let modelId: string,
  isClassic: boolean,
  isGT: boolean,
  frontAxle: number,
  rearAxle: number,
  wheelbase: number
export let halfWidth: number, halfLength: number, tyreRadius: number
let wallWidth: number, wallLength: number
export function setChassis(model: typeof gt) {
  modelId = model.id
  isClassic = model.id === '930'
  isGT = model.id === 'xz'
  ;({ frontAxle, rearAxle, halfWidth, halfLength, radius: tyreRadius } = model)
  wheelbase = frontAxle + rearAxle
  wallWidth = isGT ? 0.97 : halfWidth
  wallLength = isGT ? 2.52 : halfLength
}
setChassis(typeof document !== 'undefined' && document.getElementById('data-classic') ? turbo : gt)

// Tangent entry, apex and exit arcs. Keep the two straights exactly 182 m apart.
export const straight = 310,
  radius = 91,
  width = 9.4,
  finish = 136
const entry = Math.PI / 6
const entryRadius = 116
const apexRadius = entryRadius - (entryRadius - radius) / Math.cos(entry)
const entryLength = entry * entryRadius
const turn = 2 * entryLength + (Math.PI - 2 * entry) * apexRadius
export let half = straight + turn,
  lap = 2 * half
let gp: ReturnType<typeof circuit> | undefined
export let isRoadCourse = false
export let trackId = 'oval'
export function setRoute(id: string, csv: string) {
  gp = id === 'oval' ? undefined : circuit(csv, finish, id)
  trackId = id
  isRoadCourse = !!gp
  lap = gp ? gp.length : 2 * (straight + turn)
  half = lap / 2
}
export function selectShanghai(csv: string) {
  setRoute('shanghai', csv)
}
if (
  !hasGarage &&
  typeof document !== 'undefined' &&
  new URLSearchParams(location.search).get('track') === 'shanghai'
)
  selectShanghai(document.getElementById('shanghai-csv')!.textContent!)

export function wallAt(c: { leftWall: number; rightWall: number }, side: number) {
  return side > 0 ? c.rightWall : c.leftWall
}
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
export const wrap = (s: number) => ((s % lap) + lap) % lap
export function course(s: number) {
  if (gp) return gp.sample(s)
  const k = wrap(s)
  const far = k >= half
  const d = far ? k - half : k
  const u = d - straight
  let x = 0,
    z = -d,
    a = 0,
    bendRadius = Infinity
  if (u > 0) {
    if (u < entryLength || u > turn - entryLength) {
      const exit = u > turn / 2
      bendRadius = entryRadius
      a = exit ? Math.PI - (turn - u) / entryRadius : u / entryRadius
      x = (exit ? entryRadius - 2 * radius : -entryRadius) + entryRadius * Math.cos(a)
      z = -straight - entryRadius * Math.sin(a)
    } else {
      bendRadius = apexRadius
      a = entry + (u - entryLength) / apexRadius
      x = -radius + apexRadius * Math.cos(a)
      z = -straight - apexRadius * Math.sin(a) - (entryRadius - apexRadius) * Math.sin(entry)
    }
  }
  // Blend across the join too, so the last metres of the previous turn have a matching slope.
  const ramp = 42
  const tilt = clamp(0.5 + (d < ramp ? -d : Math.min(u, half - d)) / (ramp * 2), 0, 1)
  return {
    x: far ? -2 * radius - x : x,
    z: (far ? -straight - z : z) + 100,
    heading: a + (far ? Math.PI : 0),
    height: 0,
    bank: (Math.PI / 12) * tilt * tilt * (3 - 2 * tilt),
    left: width,
    right: width,
    leftWall: width,
    rightWall: width,
    limit: 76,
    curved: u > 0,
    bendRadius,
  }
}
export type Mode = 'garage' | 'manual' | 'demo'
export type Control = 'gas' | 'brake' | 'left' | 'right'
export function car(s: number, d: number, v: number) {
  return {
    s,
    d,
    v,
    side: 0,
    yaw: 0,
    yawRate: 0,
    steer: 0,
    rack: 0,
    spin: 0,
    roll: 0,
    pitch: 0,
    scrub: 0,
    braking: false,
    damage: 0,
  }
}
export type State = ReturnType<typeof car>
export type Hit = { on: State; side: number; end: number; force: number; wall: boolean }
// Approximate road speeds in m/s at each car's shift point. The early 930
// has four forward ratios. These also drive the tach and engine audio.
const sixSpeed = [18, 29, 40, 52, 65, 79]
const turboFourSpeed = [21.4, 35.9, 52, 73]
// v is ground speed. Project it onto the road before resolving a contact.
const forwardSpeed = (c: State) => Math.sqrt(Math.max(0, c.v * c.v - c.side * c.side))
// Moment of inertia divided by mass in m², tuned for the footprint of the GT.
const inertia = 2.25
const approach = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-dt * rate))
export class Race {
  private readonly upshift = isClassic ? turboFourSpeed : sixSpeed
  readonly redline = isClassic ? 6700 : 8000
  readonly timing = new Timing(finish, lap)
  throttle = 0
  brake = 0
  gear = 1
  automatic = true
  private cut = 0
  shift(direction: number) {
    if (this.mode !== 'manual') return false
    const next = this.gear + Math.sign(direction)
    if (next < 1 || next > this.upshift.length || this.player.v > this.upshift[next - 1] * 1.025) return false
    this.automatic = false
    this.gear = next
    this.cut = 0.11
    this.updateEngine()
    return true
  }
  toggleGearbox() {
    this.automatic = !this.automatic
    this.updateEngine()
  }
  rpm = 1100
  get shiftCue() {
    return this.gear > 0 && this.gear < this.upshift.length && this.rpm >= this.redline - 300
  }
  lapNumber = 0
  lapTime = 0
  bestLap = 0
  private lapStart = 0
  player = car(100, 0, 0)
  other = car(110, 3, 22)
  time = 0
  hits = 0
  last = -2
  events: Hit[] = []
  constructor(public mode: Mode) {
    if (isRoadCourse) this.other = car(112, 2.75, 0)
    if (mode === 'garage' && (isClassic || hasGarage)) this.player.steer = 0.21
    if (mode === 'demo') {
      // Finish the staged impact before Hockenheim's early first corner.
      const start = trackId === 'hockenheim' ? 93 : 270
      this.player = car(start, -2, 40)
      this.other = car(start + 12, 1.55, 33)
      this.updateEngine()
    }
  }
  private updateEngine() {
    const v = this.player.v
    if (this.automatic) {
      while (this.gear < this.upshift.length && v >= this.upshift[this.gear - 1]) this.gear++
      while (this.gear > 1 && v < this.upshift[this.gear - 2] * 0.84) this.gear--
    }
    this.rpm = Math.max(1100, Math.round((this.redline * v) / this.upshift[this.gear - 1]))
  }
  private updateClock(before: number, dt: number) {
    const line = finish + this.lapNumber * lap
    const after = this.player.s
    if (before < line && after >= line) {
      // Interpolate through the timing line, excluding the initial launch from the first lap.
      const crossing = this.time - (dt * (after - line)) / (after - before)
      const elapsed = crossing - this.lapStart
      if (this.lapNumber && (!this.bestLap || elapsed < this.bestLap)) this.bestLap = elapsed
      this.lapStart = crossing
      this.lapNumber++
    }
    if (this.lapNumber) this.lapTime = this.time - this.lapStart
  }
  get slow() {
    return this.mode === 'demo' && this.time - this.last < 0.88 && this.hits > 0
  }
  get finished() {
    return this.mode === 'demo' && this.time > 5.6
  }
  advance(dt: number, held: Set<Control>) {
    this.time += dt
    this.events.length = 0
    const p = this.player,
      b = this.other,
      t = this.time
    const direction = Number(held.has('right')) - Number(held.has('left'))
    if (this.mode === 'garage') {
      const target = (isClassic || hasGarage) && !direction ? 0.21 : direction * 0.385
      p.steer += (target - p.steer) * (1 - Math.exp(-dt * 7))
      return
    }
    const manual = this.mode === 'manual'
    const before = p.s
    const auto = (c: State, d: number, v: number) => {
      const turn = clamp(0.77 * (d - c.d) - c.side * 0.33, -1, 1)
      const power = clamp(0.26 * (v - c.v) + 0.19, -1, 1)
      this.move(c, dt, turn, power)
    }
    if (manual) this.move(p, dt, direction, held.has('brake') ? -1 : held.has('gas') ? 1 : 0)
    else auto(p, t < 0.68 ? -2 : this.hits ? -0.9 : 2, 40)
    auto(
      b,
      manual ? (isRoadCourse ? 2.75 : 3.2) : this.hits ? 4 : 1.55,
      manual ? (isRoadCourse ? 37 : 24) : 33
    )
    this.contact(p, b)
    this.walls(p)
    this.walls(b)
    this.updateEngine()
    if (manual) {
      this.updateClock(before, dt)
      this.timing.update(t, p.s, b.s, this.lapNumber, this.lapTime, this.bestLap)
    }
    if (this.events.length && t - this.last > 0.33) {
      this.hits++
      this.last = t
    }
  }
  // On the grid the rack moves, but neither the race clock nor the AI starts.
  steerOnGrid(dt: number, held: Set<Control>) {
    this.steerRack(this.player, dt, Number(held.has('right')) - Number(held.has('left')), 0)
  }
  private steerRack(c: State, dt: number, input: number, centrifugal: number) {
    const speed = c.v
    const response = input === 0 ? 15 : 12 - speed * 0.068
    c.rack = approach(c.rack, input, response, dt)
    const request = c.rack * (17 - 0.085 * speed)
    c.steer = clamp(Math.atan((wheelbase * (request - centrifugal)) / (speed * speed + 78)), -0.42, 0.42)
    return request
  }
  private move(c: State, dt: number, input: number, power: number) {
    const { curved, bendRadius, bank, limit, left, right } = course(c.s)
    const speed = c.v
    if (isRoadCourse && this.mode === 'manual') {
      const inside = Math.min(1, 1 + c.d / bendRadius)
      const target = limit * Math.sqrt(Math.max(0.2, inside))
      power = Math.min(power, clamp((target - speed) * 0.85, -1, 1))
    }
    c.braking = power < -0.1
    if (c === this.player) {
      if (power > 0 && (!this.automatic || this.gear === this.upshift.length)) {
        // Both modes respect the top gear limit. Never weaken assisted braking.
        const headroom = this.upshift[this.gear - 1] - speed
        power *= clamp(headroom * 2, 0, 1)
        if (!this.automatic) power *= this.cut > 0 ? 0 : 1 - 0.12 * (this.gear - 1)
      }
      this.cut = Math.max(0, this.cut - dt)
      this.throttle = Math.max(power, 0)
      this.brake = Math.max(-power, 0)
    }
    const cos = Math.cos(bank),
      sin = Math.sin(bank)
    const pathRadius =
      Math.sign(bendRadius) * Math.max(3, Math.abs(bendRadius) + Math.sign(bendRadius) * c.d * cos)
    const forward = forwardSpeed(c)
    const centrifugal = (forward * forward) / pathRadius
    const demand = centrifugal * cos - 9.81 * sin
    // Progressive keyboard steering. The virtual rack drives both the front
    // wheel animation and tyre force. Release centres faster than turn-in.
    const request = this.steerRack(c, dt, input, centrifugal)
    const lowSpeed = (speed * speed) / (speed * speed + 78)
    // Signed road force. Positive d is right. Banking and aero increase the
    // load available to the tyres. A tyre on the verge progressively loses grip.
    const verge = clamp((Math.max(c.d - right, -c.d - left) + 0.95) / 1.9, 0, 1)
    const normal = 9.81 * cos + centrifugal * sin
    const grip = (1.55 * normal + 0.00175 * speed * speed) * (1 - 0.43 * verge)
    const drive = clamp(power * (power < 0 ? 15 : 9.4), -grip * 0.95, grip)
    const lateralGrip = Math.sqrt(Math.max(0, grip * grip - drive * drive))
    const damping = input === 0 ? 3.65 : 2.05
    const wanted = request * lowSpeed - demand - damping * c.side
    const tyre = clamp(wanted, -lateralGrip, lateralGrip)
    const slip = clamp((Math.abs(wanted) - 0.9 * lateralGrip) / (0.36 * grip), 0, 1)
    c.scrub = approach(c.scrub, slip * clamp((speed - 5) / 13, 0, 1), 14, dt)
    const drag = 0.55 + 0.0014 * speed * speed + verge * (1.3 + 0.05 * speed) + 1.4 * c.scrub
    const slope = trackId === 'ims' || trackId === 'shanghai' ? (course(c.s + 2).height - course(c.s - 2).height) / 4 : 0
    c.v = clamp(speed + dt * (drive - drag - 9.81 * slope), 0, 76)
    // Lateral speed is a component of ground speed. At rest the steering
    // wheel can turn, but neither axle moves sideways.
    const maxSide = Math.min(13, c.v * 0.43)
    c.side = clamp(c.side + dt * (tyre + demand), -maxSide, maxSide)
    const desiredYaw = -Math.atan2(c.side, c.v + 3)
    c.yawRate += dt * (90 * (desiredYaw - c.yaw) - 16 * c.yawRate)
    c.yaw = clamp(c.yaw + dt * c.yawRate, -0.56, 0.56)
    const rolling = clamp(c.v / 4, 0, 1)
    c.roll = approach(c.roll, clamp(tyre * 0.0011, -0.03, 0.03) * rolling, 8, dt)
    c.pitch = approach(c.pitch, clamp((drive - drag) * 0.00084, -0.016, 0.009) * rolling, 10, dt)
    c.d += dt * c.side
    c.s += dt * forwardSpeed(c) * (curved ? bendRadius / pathRadius : 1)
    c.spin = (c.spin - (dt * c.v) / tyreRadius) % (Math.PI * 2)
  }
  private walls(c: State) {
    const sign = Math.sign(c.d)
    const reach = wallWidth * Math.cos(c.yaw) + wallLength * Math.abs(Math.sin(c.yaw))
    const edge = wallAt(course(c.s), sign)
    if (Math.abs(c.d) < edge - reach) return
    c.d = sign * (edge - reach)
    const force = c.side * sign
    if (force <= 0) return
    // Scraping slows the car along the wall. Only the normal component
    // rebounds, with less bounce on a glancing blow.
    const along = Math.max(0, forwardSpeed(c) - force * 0.39)
    const end = c.yaw * sign > 0 ? 1.75 : -1.75
    c.side = -sign * force * (0.1 + 0.14 * clamp(force / 6, 0, 1))
    c.v = Math.hypot(along, c.side)
    if (force > 0.95) {
      c.yawRate -= sign * end * force * 0.11
      this.hit(c, sign, end, force, true)
    }
  }
  // Broad phase in track coordinates, then four separating axes of the two oriented rectangles.
  private contact(a: State, b: State) {
    const dz = wrap(b.s - a.s + half) - half,
      dx = b.d - a.d
    if (Math.abs(dz) > 5.2 || Math.abs(dx) > 4.9) return
    const axes = (c: State) => [
      [Math.cos(c.yaw), Math.sin(c.yaw)],
      [-Math.sin(c.yaw), Math.cos(c.yaw)],
    ]
    const A = axes(a),
      B = axes(b)
    const extent = (axes: number[][], x: number, z: number) =>
      halfWidth * Math.abs(x * axes[0][0] + z * axes[0][1]) +
      halfLength * Math.abs(x * axes[1][0] + z * axes[1][1])
    let penetration = Infinity,
      nx = 0,
      nz = 0
    for (const [x, z] of [...A, ...B]) {
      const gap = dx * x + dz * z
      const overlap = extent(A, x, z) + extent(B, x, z) - Math.abs(gap)
      if (overlap <= 0) return
      if (overlap < penetration) {
        penetration = overlap
        nx = x * Math.sign(gap || 1)
        nz = z * Math.sign(gap || 1)
      }
    }
    const offset = 0.5 * penetration + 0.0001
    a.d -= nx * offset
    b.d += nx * offset
    a.s -= nz * offset
    b.s += nz * offset
    // Equal masses, contact at the midpoint of the overlapping pair.
    // Off-centre hits also transfer angular momentum. The effective mass
    // includes both moment arms, so rotation is paid for by the impact.
    const va = forwardSpeed(a),
      vb = forwardSpeed(b)
    const arm = (dx * nz - dz * nx) * 0.5
    const speed = (a.side - b.side) * nx + (va - vb) * nz + arm * (a.yawRate + b.yawRate)
    if (speed <= 0) return
    const impulse = (1.24 * speed) / (2 + (2 * arm * arm) / inertia)
    a.side -= nx * impulse
    b.side += nx * impulse
    a.v = Math.hypot(Math.max(0, va - nz * impulse), a.side)
    b.v = Math.hypot(Math.max(0, vb + nz * impulse), b.side)
    a.yawRate -= (arm * impulse) / inertia
    b.yawRate -= (arm * impulse) / inertia
    if (speed < 0.85) return
    const side = Math.abs(nx) > 0.5 ? Math.sign(nx) : clamp(dx * 0.5, -0.85, 0.85)
    const end =
      Math.abs(nz) > 0.5 ? -Math.min(2.2, halfLength) * Math.sign(nz) : clamp(-dz * 0.5, -1.92, 1.92)
    this.hit(a, side, end, speed, false)
    this.hit(b, -side, -end, speed, false)
  }
  private hit(on: State, side: number, end: number, force: number, wall: boolean) {
    on.damage = Math.min(1, on.damage + force / 28)
    this.events.push({ on, side, end, force, wall })
  }
}
