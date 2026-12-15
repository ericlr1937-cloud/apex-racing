import * as T from 'three'
import { course, finish, wrap } from './race'
import { point } from './track'
import { field } from './replay-timing'

type V = [number, number, number]
type View = {
  eye: V
  aim: V
  fov: number
  iris: number
  trackside?: 'line' | 'braking' | 'grid' | 'turn' | 'duel'
  signal?: boolean
  onboard?: boolean
  portrait?: boolean
  pan?: number
}
const shot = (eye: V, aim: V, fov: number, iris = 0.045): View => ({ eye, aim, fov, iris })
const close = (...args: Parameters<typeof shot>): View => ({ ...shot(...args), portrait: true })
export const gridStart = -10000
export const firstLight = -5000

// The grid cameras use the timing line as their origin. Positive Z is back
// down the straight. Every pose is a function of time, including after a seek.
function gridShot(eye: V, aim: V, fov: number, iris = 0.04): View {
  return { ...shot(eye, aim, fov, iris), trackside: 'grid' }
}
function gridApproach(u: number) {
  // Clear the skybridge, then descend along the pit wall towards the front row.
  return gridShot([9 - 8 * u, 35 - 17 * u, 85 - 42 * u], [0, 0.7, -25 + 23 * u], 45)
}
function gridPass(u: number) {
  // Fly between the bridge and gantry. Ease out over the two front rows.
  const v = u * (1.4 - 0.4 * u)
  const z = 63 - 47 * v
  return gridShot([6 - 1.5 * v, 26 - 7 * v, z], [-0.4, 0.4, z - 5], 45)
}
function signal(u: number) {
  return { ...gridShot([-4.85 + 2.62 * u, 3.16, 12.7 - 1.5 * u], [0, 6.44, 0.53], 12.5, 0.1), signal: true }
}
// Keep the final light, its extinction and the first motion in one frame.
function ignition() {
  return { ...gridShot([0.15, 3.65, 38], [0, 2.88, 0], 18.65, .024), signal: true }
}
function release() {
  return gridShot([0.15, 1.22, -34], [0, 0.72, 0], 17, 0.09)
}
function leadingPair(u: number) {
  const v = u * u * (3 - 2 * u)
  return shot([4.4 - 2.5 * v, 5.2 - 4.25 * v, -15 + 7.2 * v], [2.6 - 1.5 * v, 0.47, 1.3], 31, 0.066)
}
function firstTurn(u: number): View {
  // Move on a separate rail across the infield. Pan behind the leader to
  // keep the chasing pack in frame while the track turns back on itself.
  const sweep = u * (1.55 - u * 0.55)
  const z = -455 + 6 * u - 37 * Math.sin(Math.PI * u) ** 2
  return { ...shot([21 + 111 * sweep, 101 - 11 * u, z], [0, 0.45, 7], 35), trackside: 'turn' }
}

type Cut = [number, number, number, number, (u: number) => View]
// Time in the edit, race clock (ms), playback rate, featured number, camera.
// Keep the race clock continuous through the entire launch and T1–4 battle.
export const stripe = 42
const lineTime = field[0].end - 750
const cuts: Cut[] = [
  [0, -16000, 1, 81, gridApproach],
  [4, -12000, 1, 81, gridPass],
  [7, -9000, 1, 81, (u) => close([1.71 + .32*u, .55 - .12*u, -2.62 + .98*u], [.84, .365, -1.56], 32, .017)],
  [8.5, -7500, 1, 81, (u) => close([-1.42 + .34*u, 1.23, -1.12 + .78*u], [0, .765, -.07], 23, .014)],
  [10, -6000, 1, 81, (u) => close([.98 - 1.3*u, 1.22 - .48*u, -3.69 - .55*u], [.18 - .15*u, .48 - .22*u, -1.64 - .47*u], 24, .009)],
  [11, -5000, 1, 81, signal],
  [14.5, -1500, 1, 81, ignition],
  [17, 1000, 1, 81, release],
  [18, 2000, 1, 81, leadingPair],
  // Identify the second papaya car by its nose before cutting to its camera.
  [20, 4000, 1, 4, (u) => shot([2.54 - 1.35*u, 1.76 + .51*u, -5.35], [0, .47, -1.26], 31, .022)],
  [21.5, 5500, 1, 4, (u) => shot([.19 + u * 1.3, 1.79 + u * .38, 6.9], [0, 0.47, -1.4], 48)],
  [23, 7000, 1, 4, () => ({ ...shot([0, 1.21, 0.78], [0, 0.51, -6.7], 71, 0.006), onboard: true })],
  [26, 10000, 1, 81, (u) => firstTurn(u * 2.5 / 5.5)],
  [28.5, 12500, 1, 4, (u) => shot([-2.9 + u * 1.5, 0.97 + u * 1.58, -11.4], [1.54, 0.51, 0], 28, 0.066)],
  [30, 14000, 1, 63, (u) => shot([1.52, 0.63 + u * 0.21, 7.5], [-0.7, 0.54, -0.45], 38)],
  [32, 16000, 1, 1, (u) => shot([-2.4 + u * 2, 5.6 + 2.8 * u, 9.5], [1.25, 0.37, 1.8], 46, 0.06)],
  [34.5, 18500, 1, 1, (u) => ({ ...shot([8 + 5*u, 20 - 7*u, -13 + 6*u], [1.35, .45, 0], 34), trackside: 'duel' })],
  [37.5, 21500, 1, 1, (u) => shot([-.8 + u * 1.7, 2.2, 7.6], [1.1, 0.48, -2.1], 43, 0.056)],
  // The two passes happen together. Rejoin the leading trio after the exit.
  [39.25, 23250, 1, 81, (u) => shot([-4.3 + 2.2*u, 6.1 - 3.65*u, -12.4 + 3.6*u], [0, .47, 4.5 - 3*u], 32, .03)],
  [
    40.5,
    // The change of compound bridges the time jump to the finishing straight.
    lineTime - 120,
    .16,
    81,
    (u) => close([1.94 + .2*u, .56 - .19*u, -2.51 + 1.13*u], [.75, .35, -1.58 + .14*u], 36 + 3*u, .011),
  ],
  [41.25, lineTime, 1, 81, () => ({ ...shot([0, 0, 0], [0, 0.6, 0], 31, 0.08), trackside: 'line' })],
  [42.875, lineTime + 1625, .51, 81, (u) => close([2.8 + u, 1.6 - 0.9 * u, 7.8], [0, 0.48, -1.1], 26, 0.068)],
  [44.5, lineTime + 2453.75, .28, 81, (u) => close([-4.95 + 3.7*u, .61 + .98*u, -7.1], [0, .5, -.45 - .91*u], 26 - 10*u*u, .047)],
]
export function montage(seconds: number) {
  const i = cuts.findIndex((_, i) => seconds < (cuts[i + 1]?.[0] ?? Infinity))
  const [start, at, rate, n, frame] = cuts[i]
  const u = (seconds - start) / ((cuts[i + 1]?.[0] ?? 48) - start)
  return {
    start, rate,
    time: at + 1000 * (seconds - start) * rate,
    car: field.find((c) => c.number === n)!,
    view: frame(u),
  }
}

export function liveView(mode: number, time: number, s: number, d: number, speed: number, pole: boolean): View {
  // Leave the driver's mount rigid. For broadcast shots retain one side
  // through a sequence of bends and broaden the view on the straights.
  const pace = T.MathUtils.smoothstep(speed, 18, 87)
  if (mode === 0 && pole) {
    if (time < -6000) return gridApproach((time - gridStart) / 4000)
    if (time < -3000) return gridPass((time + 6000) / 3000)
    if (time < -1500) return signal((time + 3000) / 1500)
    if (time < 1000) return ignition()
    if (time < 2000) return release()
    if (time < 6500) return leadingPair((time - 2000) / 4500)
    if (time >= 10500 && time < 15500) return firstTurn((time - 10000) / 5500)
  }
  if (mode === 0 && time < 4400) return shot([-d, 3.04, -15], [0.44 - d, 0.5, 4], 28)
  // A fixed position opposite the lower terrace. The pack crosses the frame
  // at full speed. Pan gently down the queue instead of chasing one car.
  if (mode === 0 && pole && time >= 6500 && time < 10500) {
    const u = T.MathUtils.smoothstep(time, 6650, 10100)
    return { ...shot([0, 0, 0], [0, 0, 0], 33 + u * 12), trackside: 'braking', pan: u }
  }
  const m = mode || [1, 4, 2, 1, 3][Math.floor(Math.max(0, time) / 6500) % 5]
  if (m === 2) {
    // Mount on the leading face of the roll hoop, ahead of the camera pod.
    const mount = pole ? close([-.041, 1.10, .17], [-.041, .04, -7.6], 72, .005)
      : shot([0, 1.21, .92], [0, .5, -7.6], 70, .005)
    return { ...mount, onboard: true }
  }
  if (m === 3) return close([3, 0.89, -7.74], [0, 0.48, 0], 27, 0.07)
  if (m === 4) {
    const clear = T.MathUtils.smoothstep(Math.abs(wrap(s - finish + 475) - 475), 260, 460)
    return shot(
      [2 + clear, 3.7 + 3.1 * clear, 8.8 + 0.6 * clear],
      [0, 0.56, -3.7],
      46 + 6 * pace,
    )
  }
  return shot([0, 1.53, 6.34 + 0.32 * pace], [0, 0.42, -3.4], 49 + 9 * pace)
}

// Side and rear rigs follow the chassis. A safety inset keeps the camera on
// the track side of a barrier during hairpins or a pit-lane pass.
export function frameView(camera: T.PerspectiveCamera, view: View, root: T.Object3D, s: number, d: number) {
  const anchored = view.trackside === 'grid' || view.trackside === 'turn'
  const origin = anchored ? point(finish, 0) : root.position
  const rotation = anchored
    ? new T.Quaternion().setFromAxisAngle(T.Object3D.DEFAULT_UP, course(finish).heading)
    : root.quaternion
  const follow = (v: V) => new T.Vector3(...v).applyQuaternion(rotation).add(origin)
  const target = follow(view.aim)
  camera.position.copy(follow(view.eye))
  if (view.trackside === 'turn') target.copy(point(s - view.aim[2], 0, view.aim[1]))
  if (view.trackside === 'duel') {
    // Translate over the switchback without rotating the horizon with the car.
    camera.position.copy(root.position).add(new T.Vector3(...view.eye).applyAxisAngle(T.Object3D.DEFAULT_UP, course(finish).heading))
  }
  if (view.trackside === 'line') camera.position.copy(point(finish - 2.5, -6.88, 0.76))
  if (view.trackside === 'braking') {
    camera.position.copy(point(finish + 399, 6.67, 1.09))
    target.copy(point(finish + 369 + (view.pan ?? 0) * 26, -2.7, 0.96))
  }
  const [x, y, z] = view.eye
  if (!view.trackside && y < 4 && (Math.abs(x + d) > 5 || Math.abs(z) > 6)) {
    const c = course(s - z)
    const origin = point(s - z, 0)
    const right = new T.Vector3(Math.cos(c.heading), 0, -Math.sin(c.heading))
    const offset = camera.position.clone().sub(origin).dot(right)
    camera.position.addScaledVector(
      right,
      T.MathUtils.clamp(offset, 1 - c.leftWall, c.rightWall - 1) - offset,
    )
  }
  camera.lookAt(target)
  // Increase depth precision over the paddock. With the cockpit near plane
  // the apron and turf can occupy the same depth samples in a long aerial.
  camera.near = T.MathUtils.clamp((camera.position.y - origin.y - 5) * 0.055, 0.055, 1.2)
  camera.fov = Math.min(
    anchored && !view.signal ? 59 : 96,
    (2 * Math.atan(Math.tan((view.fov * Math.PI) / 360) * Math.max(1, 1.47 / camera.aspect)) * 180) / Math.PI,
  )
  camera.updateProjectionMatrix()
  return camera.position.distanceTo(target)
}
