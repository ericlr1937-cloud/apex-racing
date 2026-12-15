import * as T from 'three'
import type { Race } from './race'
import { instruments } from './instruments'

// Mount the live readout on the screen recessed into F26's steering wheel.
// Kept separate from shared car geometry and shown only from the driver's seat.
export function wheelDisplay(scene: T.Scene) {
  const screen = instruments(true)
  const display = new T.Mesh(new T.PlaneGeometry(0.114, 0.078), screen.material)
  display.matrixAutoUpdate = false
  const local = new T.Matrix4().makeRotationX(-0.32).setPosition(0, 0.567, -0.296)
  scene.add(display)
  return function draw(race: Race, mount: T.Object3D, visible: boolean, aspect: number) {
    display.visible = visible
    if (!visible) return
    mount.updateWorldMatrix(true, false)
    display.matrix.multiplyMatrices(mount.matrixWorld, local)
    display.matrixWorldNeedsUpdate = true
    screen.update(race, aspect < 1)
  }
}
