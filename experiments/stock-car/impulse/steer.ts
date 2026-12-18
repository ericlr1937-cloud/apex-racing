import { MathUtils, type Group, type PerspectiveCamera } from 'three'
import type { raceUnit } from '../chasing-light-race'

type Race = Awaited<ReturnType<typeof raceUnit>>
const smooth = MathUtils.smoothstep

// Split the steering rack across the two uprights. The inside wheel
// follows the smaller arc. Camber and wheel spin live below these pivots.
function leftLock(root: Group, degrees: number) {
  const wheelbase = 3.56
  const curvature = Math.tan(MathUtils.degToRad(degrees)) / wheelbase
  for (const corner of ['Steer_FL', 'Steer_FR']) {
    const pivot = root.getObjectByName(corner)!
    pivot.rotation.y = Math.atan2(wheelbase * curvature, 1 + pivot.position.x * curvature)
  }
}

export function showTurn(unit: Race, camera: PerspectiveCamera, index: number, red: number, f: number) {
  if (f < 60 || f >= 126) {
    unit.show(camera, index)
    return
  }
  // The leading car is beyond the replay's detailed range in this shot.
  // Exclude it from the fixed-wheel batch and draw its articulated rig once.
  const leader = unit.grid[red]
  leader.root.visible = false
  unit.show(camera, index)
  leader.root.visible = true
  leader.lod(leader.root.position.distanceTo(camera.position), true, false)

  // Hold lock through the short dip in local curvature at the inside kerb.
  // 16 turns first and starts unwinding before 81 reaches the late apex.
  leftLock(leader.root, 17 * smooth(f, 66, 85) - 15.6 * smooth(f, 89, 122))
  leftLock(unit.grid[index].root, .5 + 13 * smooth(f, 62, 91) - 10 * smooth(f, 103, 126))
}
