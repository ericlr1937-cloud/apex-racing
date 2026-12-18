import * as T from 'three'
import {
  course,
  frontAxle,
  halfLength,
  isClassic,
  isGT,
  modelId,
  rearAxle,
  wheelbase,
  type State,
} from './race'
import { point } from './track'

// Draw both cars and their mounts on one timeline, one physics step behind.
// Road distance is continuous across the finish. Only wheel rotation wraps.
export function samplePose(previous: State, current: State, alpha: number, target: State) {
  Object.assign(target, current)
  target.s = T.MathUtils.lerp(previous.s, current.s, alpha)
  target.d = T.MathUtils.lerp(previous.d, current.d, alpha)
  target.yaw = T.MathUtils.lerp(previous.yaw, current.yaw, alpha)
  target.steer = T.MathUtils.lerp(previous.steer, current.steer, alpha)
  target.roll = T.MathUtils.lerp(previous.roll, current.roll, alpha)
  target.pitch = T.MathUtils.lerp(previous.pitch, current.pitch, alpha)
  const rotation = current.spin - previous.spin
  target.spin = previous.spin + alpha * Math.atan2(Math.sin(rotation), Math.cos(rotation))
  return target
}

// The lane rises on entry to the bank and falls on exit. Use the wheelbase as a
// sampling interval, so the car follows that slope even near the outer wall.
export function setRoadPose(root: T.Object3D, c: State) {
  const { heading, bank, bendRadius } = course(c.s)
  const front = course(c.s + frontAxle),
    rear = course(c.s - rearAxle)
  // Pitch is applied in the rolled frame. Project world elevation onto its Y axis.
  const rise = (front.height - rear.height) * Math.cos(bank) + c.d * (front.bank - rear.bank)
  const run = wheelbase * (1 + (c.d * Math.cos(bank)) / bendRadius)
  root.position.copy(point(c.s, c.d, 0.001))
  root.rotation.set(Math.atan2(rise, run), heading, bank, 'YZX')
}

// Slip describes the external car's rotation relative to the road. In the
// driving frame it would also turn the driver's view on every steering tap.
export function setCarPose(root: T.Object3D, c: State) {
  setRoadPose(root, c)
  root.rotateY(c.yaw)
}

export const cameraNames = ['保险杠', '跟车', '引擎盖', '回望', '车手'] as const
function mount(height: number, z: number, pitch: number, fov: number, rear = false) {
  return {
    offset: new T.Vector3(0, height, z),
    rotation: new T.Quaternion().setFromEuler(new T.Euler(pitch, rear ? Math.PI : 0, 0, 'YXZ')),
    fov,
  }
}
const highHood = mount(1.52, -0.94, -0.065, 62)
const highChase = mount(2.46, 6.54, -0.158, 57)
const mounts = {
  // Just ahead of the bumper fascia, behind the splitter tip. This preserves
  // near-plane clearance to the other car at nose-to-tail contact.
  保险杠: mount(0.55, -2.38, -0.018, 58),
  跟车: mount(2.13, 6.54, -0.128, 57),
  引擎盖: mount(1.29, -0.64, -0.065, 62),
  回望: mount(1.23, 2.29, -0.06, 57, true),
}

// Rigid transform in the car frame. Never target a point farther along the road.
// Only the viewport aspect may change the projection. There is no speed zoom,
// impact noise, automatic panning, or interpolation from a previous camera.
export function carCamera(camera: T.PerspectiveCamera, root: T.Object3D, name: keyof typeof mounts) {
  // Keep the tall H1's bonnet and rear cargo just below the sightline.
  let rig = mounts[name]
  if (modelId === 'h1' && name === '引擎盖') rig = highHood
  if (modelId === 'h1' && name === '跟车') rig = highChase
  if (name === '保险杠') rig.offset.z = isGT ? -2.38 : isClassic ? -2.1 : -halfLength
  if (name === '回望') rig.offset.z = isGT ? 2.29 : isClassic ? 2.1 : halfLength
  if (name === '跟车') rig.offset.z = Math.max(6.54, halfLength + 4.05)
  camera.position.copy(rig.offset).applyQuaternion(root.quaternion).add(root.position)
  camera.quaternion.copy(root.quaternion).multiply(rig.rotation)
  const fov =
    camera.aspect >= 1
      ? rig.fov
      : T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(rig.fov * 0.5)) / camera.aspect))
  if (camera.fov !== fov) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}
