import * as T from 'three'
import { car, clamp, course, frontAxle, halfLength, halfWidth, isClassic, modelId, Race, tyreRadius, wheelbase } from './race'
import { setRoadPose } from './pose'
import { t } from './language'

export const reelLength = 48
type XYZ = [number, number, number]
type Shot = {
  eye: XYZ
  aim: XYZ
  angle: number
  aperture: number
  fixed?: number
  seat?: number
  detail?: boolean
}
const mix = (a: number, b: number, x: number) => a + (b - a) * x
const ramp = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b)
const rig = new T.Object3D()
const aim = new T.Vector3()

// Time is absolute, so the live view and frame-by-frame output share cuts,
// suspension, gear changes, steering and distance travelled by each wheel.
export function direct(race: Race, seconds: number) {
  const f = seconds % reelLength
  const gallery = f < 12 || f >= 42
  const t = Math.max(0, f - 16)
  const launch = Math.min(t, 3.5)
  const second = clamp(t - 3.5, 0, 3.5)
  const third = Math.max(0, t - 7)
  let s = 100 + 3 * launch ** 2 + 21 * second + 2 * second ** 2 + 35 * third + 1.6 * third ** 2
  let v = 6 * launch + 4 * second + 3.2 * third
  let d = -1.5
  if (f >= 26 && f < 28) { s = 460 + 46 * (f - 27); v = 46; d = 0 }
  if (f >= 28 && f < 32) { s = 114 + 66 * (f - 28); v = 66; d = 0.65 }
  if (f >= 32 && f < 36) { s = 65 + 44 * (f - 32); v = 44; d = -1 }
  if (f >= 36 && f < 42) { s = 25 + 57 * (f - 36); v = 57; d = 0.25 }
  if (gallery) { s = 0; v = 0; d = 0 }
  const state = race.player
  state.v = v
  state.s = s
  state.d = d
  state.spin = gallery ? 0 : -(s - 100) / tyreRadius
  state.steer = gallery ? 0.125 : -Math.atan(wheelbase / course(s).bendRadius)
  state.roll = gallery ? 0 : 0.004 * Math.sin(s * 0.18)
  state.pitch = gallery ? 0 : 0.002 * Math.cos(s * 0.62) + 0.019 * ramp(16,16.25,f) * (1-ramp(17,20,f))
  race.time = f
  race.gear = v < 21 ? 1 : v < 35 ? 2 : v < 52 ? 3 : 4
  race.rpm = f < 16
    ? Math.round(1020 * ramp(12.12,12.36,f) + 2500 * Math.exp(-((f-12.62)**2)/0.086) +
        3560 * Math.exp(-((f-14.43)**2)/0.115) + 2700 * ramp(15.33,15.97,f))
    : Math.round(Math.max(1130, 3750 * (1-ramp(16,17.9,f)), race.redline * v / [21.4,35.9,52,73][race.gear-1]))
  const make = (eye: XYZ, target: XYZ, angle: number, aperture = 0.068): Shot => ({ eye, aim: target, angle, aperture })
  const side = halfWidth, end = halfLength
  const low = modelId === 'formula'
  let shot: Shot
  if (f < 2) {
    shot = make([5.1-f*1.2,1.6-f*.54,-5.2+f*.4],[0,low ? .45 : .64,-.15],32,0.06)
  } else if (f < 4) {
    const u = f-2
    shot = low
      ? make([1.2-.36*u,.59,-end-1],[.38-.17*u,.21,-end+.22],16,.015)
      : make([1.38-.35*u,.73+.04*u,-end-1],[side*.69,.59,-end+.27],16,.016)
  } else if (f < 6) {
    const u = f-4
    shot = make([side+1.14,tyreRadius+.14*u,-frontAxle-.55+.45*u],
      [side-.06,tyreRadius,-frontAxle],20,.014)
  } else if (f < 8) {
    const u = f-6
    shot = make([6.58-0.9*u,0.74+0.23*u,-3.3-1.27*u],[0,0.635,-0.19],23,0.09)
  } else if (f < 10) {
    const u = f-8
    shot = make([-3.75+1.42*u,1.32-0.46*u,-6.8],[0,low?0.48:0.62,-0.48],24,0.09)
  } else if (f < 12) {
    const u = f-10
    shot = make([3.7+1.4*u,1.52-0.56*u,-5.8+0.77*u],[0,0.58,-0.21],25)
  } else if (f < 14 && isClassic) {
    shot = {...make([0,0,0],[0,0,-1],25-3*(f-12),0),seat:-0.432}
  } else if (f < 16) {
    const u = (f-14)/2
    shot = make([-2.5+1.18*u,0.41+0.27*u,5.18+0.67*u],[0,0.62,0.16],29)
  } else if (f < 18.5) {
    const u = f-16
    shot = make([0.05+0.4*u,0.52+u*0.76,5.6+1.04*u],[0,0.65,-1.35],33,0.042)
  } else if (f < 20.5) {
    const u = f-18.5
    shot = make([2.8+1.65*u,0.46+0.3*u,-6.44+1.14*u],[0,0.605,-0.24],25)
  } else if (f < 22) {
    const u = f-20.5
    shot = make([side+0.62,0.35+u*0.11,-0.27-u*0.45],[side*0.87,0.44,-end+0.47],46,0.017)
  } else if (f < 26 && isClassic) {
    shot = {...make([0,0,0],[0,0,-1],60-1.5*(f-22),0),seat:-0.13}
  } else if (f < 26) {
    shot = make([0,1.55,5.72],[0,0.53,-2],44,0.026)
  } else if (f < 28) {
    shot = {...make([7.2,0.64,0],[0,0.66,(27-f)*41.7],23,0.06),fixed:460}
  } else if (f < 29) {
    const u = f-28
    shot = make([side+1.25,.25+.14*u,-frontAxle+1.33-.44*u],
      [side-.1,tyreRadius,-frontAxle],25,.019)
  } else if (f < 30) {
    const u = f-28
    shot = make([-2.18-1.42*u,0.36+0.21*u,-7.65+1.01*u],[0,0.51,-0.43],23)
  } else if (f < 32) {
    const u = f-30
    shot = make([5.4-2.7*u,5.4+1.6*u,3.42+u],[0,0,-0.92],35,0.03)
  } else if (f < 34) {
    const u = f-32
    shot = make([3.8-u*0.92,0.38+u*0.12,5.57+u],[0,0.51,0.69],27,0.046)
  } else if (f < 36) {
    const u = f-34
    shot = make([-3.2-u*0.82,0.62,-6.22+u*0.8],[0,0.61,-0.19],24,0.058)
  } else if (f < 38) {
    const u = f-36
    shot = make([-5.4+u*1.83,2.82-u,5.61+u*0.65],[0,0.58,0.12],24)
  } else if (f < 40) {
    const u = f-38
    shot = make([0,1.28+1.26*u,6.49+u*2.1],[0,0.59,-1.46],34,0.033)
  } else if (f < 42) {
    shot = {...make([-6.3,1.1,0],[0,0.62,(40.82-f)*50],29,0.05),fixed:299.74}
  } else {
    const u = f-42
    shot = make([5.65-u*0.61,0.64+u*0.27,-4.25-u*0.93],[0,0.68,-0.08],24,0.089)
  }
  // Keep the same dolly scale for a whole shot, even on very long vehicles.
  shot.detail = (f >= 2 && f < 6) || (f >= 20.5 && f < 22) || (f >= 28 && f < 29)
  return { shot, gallery }
}

export function frameShot(camera: T.PerspectiveCamera, shot: Shot, root: T.Object3D, gallery: boolean) {
  const scale = Math.max(halfLength / 2.185, halfWidth / 0.965)
  const {eye,aim: target,angle,fixed} = shot
  const portrait = Math.max(1, 1.69 / camera.aspect)
  camera.position.fromArray(eye)
  aim.fromArray(target)
  if (fixed !== undefined) {
    setRoadPose(rig, car(fixed, 0, 0))
  } else {
    if (!shot.detail) camera.position.multiplyScalar(scale)
    if ((modelId === 'h1' || modelId === 'leszkikrov') && target[1] !== tyreRadius) aim.y += 0.31
    rig.position.copy(root.position)
    rig.quaternion.copy(root.quaternion)
  }
  if (!gallery) {
    camera.position.applyQuaternion(rig.quaternion).add(rig.position)
    aim.applyQuaternion(rig.quaternion).add(rig.position)
  }
  camera.up.set(0,1,0)
  camera.lookAt(aim)
  camera.fov = T.MathUtils.radToDeg(2*Math.atan(portrait*Math.tan(T.MathUtils.degToRad(angle/2))))
  camera.updateProjectionMatrix()
  return camera.position.distanceTo(aim)
}

export function directorButton(toggle: () => void, fromPit: () => void) {
  const pit = document.createElement('button')
  pit.onclick = fromPit
  document.getElementById('back')!.before(pit)
  const button = document.createElement('button')
  button.id = 'director'
  button.setAttribute('aria-keyshortcuts','J')
  button.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 8h18v12H3zM3 8l-1-4 18-3 1 4zM7 4l2 3m4-4 2 3M3 12h18M8 8l-2 4m9-4-2 4"/></svg><span></span>'
  const label = () => {
    button.title = t('自动运镜 · J 开关，Esc 或点击退出 · K 自由录制 · Shift + K 录完一轮自动保存','Director · J to toggle, Esc or click to exit · K to record · Shift + K for one full take')
    button.querySelector('span')!.textContent = t('自动运镜','Director')
    pit.textContent = t('结束试驾并看运镜','End drive & play film')
    button.title += t(' · M 切换原声',' · M toggles soundtrack')
  }
  window.addEventListener('apex-language',label)
  label()
  button.onclick = toggle
  document.getElementById('locations')!.appendChild(button)
}
