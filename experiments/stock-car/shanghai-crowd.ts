import * as T from 'three'
import { elapsed } from './weather'

// The same ten seats are used for both the distant painting and the solid
// foreground. Preserve even the gaps when the camera crosses a sector.
export type Fan = {
  offset: number
  shirt: string
  skin: string
  hair: string
  cap: boolean
  standing: boolean
  cheer: number
  height?: number
  trim?: number
}

const palette = new Map<string, T.Color>()
function cloth(color: string) {
  let tint = palette.get(color)
  if (!tint) {
    tint = new T.Color(color)
    palette.set(color, tint)
  }
  return tint
}
function ellipse(sides: number) {
  return Array.from({ length: sides }, (_, i) => {
    const angle = Math.PI * 2 * (i + 0.5) / sides
    return { u: Math.cos(angle), v: Math.sin(angle) }
  })
}
const contours = { 4: ellipse(4), 6: ellipse(6) }

export function crowdMaterial() {
  // Baked diffuse light, no normal buffer, lights, shadow pass or alpha fill.
  const material = new T.MeshBasicMaterial({ vertexColors: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.raceTime = elapsed
    shader.vertexShader = 'uniform float raceTime; attribute vec3 gesture;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       if (gesture.x > .1) {
         float t = raceTime * (3.5 + 3. * gesture.y) + gesture.z * 6.283;
         float arc = sin(t) * (.58 + .42 * sin(t * .31 + gesture.z));
         transformed.z += gesture.x * .104 * arc;
         transformed.x += gesture.x * .037 * cos(t);
         transformed.y -= gesture.x * .019 * arc * arc;
       } else if (gesture.x > 0.) {
         float t = raceTime * (1.1 + 1.5 * gesture.y) + gesture.z * 6.283;
         transformed.z += gesture.x * .53 * sin(t);
         transformed.x += gesture.x * .32 * cos(t);
       }`,
    )
  }
  return material
}

// A section is one immutable indexed mesh. Local +X faces the track, +Y
// points up and Z runs along the row. All dimensions below are metres.
export function crowdSection(seed: number) {
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const positions: number[] = [], colors: number[] = [], gestures: number[] = [], indices: number[] = []
  function seat(fan: Fan, x: number, y: number, z: number, withSeat = true) {
    const { standing, shirt, skin, hair, cap, cheer } = fan
    const height = fan.height ?? 0.91 + rand() * 0.17, width = 0.85 + rand() * 0.27
    const yaw = (rand() - 0.49) * 0.66
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const phase = rand(), speed = rand()
    const light = 0.7 + rand() * 0.28
    const sway = standing ? 0.052 : 0.027
    const hip = standing ? 0.87 : 0.47
    const lean = standing ? rand() * 0.11 : rand() * 0.23 - 0.035
    const shoulder = hip + 0.52 - 0.43 * lean
    const neck = shoulder + 0.065
    const pants = ['#313343', '#37425a', '#555865', '#796655', '#263048'][Math.floor(rand() * 5)]
    const shoe = rand() < 0.55 ? '#dbdad1' : '#232533'
    const team = rand() < 0.38 ? '#fff6e4' : shirt
    const stripe = fan.trim ?? rand()
    const trim = cloth(shirt).g > 0.48 ? '#2b3344' : '#fff1d7'
    const headTurn = (rand() - 0.5) * 1.46
    const base = standing ? 0.205 : 0
    const chest = base + lean
    const face = chest + 0.056
    const longHair = !cap && rand() < 0.29

    // Stitch elliptical cross sections together. Tilt turns a vertical
    // limb through the elbow/knee. Rotating the ring around Y turns the face.
    let last = -1
    function ring(n: 4 | 6, px: number, py: number, pz: number, rx: number, rz: number,
      color: string, value: number, tilt = 0, motion = 0, turn = 0, back?: string) {
      const start = positions.length / 3
      const ct = Math.cos(tilt), st = Math.sin(tilt)
      const ca = Math.cos(turn), sa = Math.sin(turn)
      const front = cloth(color), rear = back ? cloth(back) : front
      for (let i = 0; i < n; i++) {
        const { u, v } = contours[n][i]
        const behind = i > 0 && i < n - 1
        const dx = px + rx * ct * u * ca - rz * v * sa
        const dz = (pz + rz * v * ca + rx * ct * u * sa) * width
        const fringe = back && behind ? longHair ? 0.093 : 0.026 : 0
        positions.push(x + c * dx - s * dz, y + (py - rx * st * u - fringe) * height, z + s * dx + c * dz)
        const key = u * (ct * 0.26 - st * 0.4) - v * 0.32
        const lum = value * light * (0.74 + key)
        const tint = behind ? rear : front
        colors.push(Math.min(255, tint.r * lum * 255), Math.min(255, tint.g * lum * 255), Math.min(255, tint.b * lum * 268))
        const shift = motion || (py > hip ? sway * Math.min(1, (py - hip) * 2) : 0)
        gestures.push(255 * shift, 255 * speed, 255 * phase)
        if (last >= 0) {
          const j = (i + 1) % n
          indices.push(last + i, start + i, last + j, last + j, start + i, start + j)
        }
      }
      last = start
    }
    function close(n: number) {
      for (let i = 1; i < n - 1; i++) indices.push(last, last + i + 1, last + i)
      last = -1
    }
    function bottom() {
      indices.push(last, last + 1, last + 2, last, last + 2, last + 3)
    }
    // Narrow fabric and facial details follow the surface slope and head yaw.
    function patch(px: number, py: number, pz: number, w: number, h: number, color: string, brightness: number,
      slope = 0, head = false) {
      const start = positions.length / 3
      const tint = cloth(color)
      const turn = head ? headTurn : 0
      for (let k = 0; k < 4; k++) {
        const v = (k & 1) * 2 - 1, u = k < 2 ? -1 : 1
        const depth = px + v * slope
        const dx = (head ? face : 0) + depth * Math.cos(turn) - (pz + u * w) * Math.sin(turn)
        const dz = ((pz + u * w) * Math.cos(turn) + depth * Math.sin(turn)) * width
        positions.push(x + c * dx - s * dz, y + (py + v * h) * height, z + s * dx + c * dz)
        const lum = light * brightness * (0.88 - u * 0.11)
        colors.push(tint.r * lum * 255, tint.g * lum * 255, tint.b * lum * 255)
        gestures.push(255 * sway * Math.min(1, (py + v * h - hip) * 2), 255 * speed, 255 * phase)
      }
      indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
    }

    // A padded seat rests on the concrete tread, beneath the seated pelvis.
    if (withSeat) {
      ring(4, -0.015, 0, 0, 0.21, 0.26, '#192339', 0.41)
      ring(4, 0, 0.417, 0, 0.26, 0.29, '#824042', 0.76)
      close(4)
    }
    const stance = rand() * 0.038
    for (const side of [-1, 1]) {
      const knee = standing ? 0.256 : 0.35 + rand() * 0.045
      const foot = knee + rand() * 0.085 - 0.045
      const spread = (0.105 + stance) * side
      ring(4, foot + 0.074, 0, spread, 0.173, 0.089, shoe, 0.31)
      ring(4, foot, 0.106, spread, 0.102, 0.083, pants, 0.58)
      ring(4, knee, 0.445, spread, 0.132, 0.116, pants, 0.98, standing ? 0 : -0.65)
      ring(4, standing ? 0.197 : -0.024, hip, 0.087 * side, 0.141, 0.133, pants, 0.54, standing ? 0 : -1.57)
      last = -1
    }
    ring(6, base, hip - 0.042, 0, 0.161, 0.18, shirt, 0.46)
    ring(6, base + lean * 0.51, hip + 0.182, 0, 0.148, 0.172, shirt, 0.84)
    ring(6, chest, shoulder - 0.028, 0, 0.153, 0.215, shirt, 1.04)
    ring(6, chest, shoulder + 0.039, 0, 0.102, 0.098, team, 1.08)
    ring(6, chest + 0.014, neck + 0.026, 0, 0.072, 0.068, skin, 0.53)
    last = -1
    if (stripe < 0.18) {
      const scarf = cloth(shirt).r > 0.25 ? '#243349' : '#b62f29'
      patch(chest + 0.142, shoulder - 0.023, 0, 0.09, 0.027, scarf, 1.02)
      patch(chest + 0.143 - 0.26 * lean, shoulder - 0.145, 0.056, 0.038, 0.134, scarf, 0.91, 0.245 * lean)
      patch(chest + 0.146 - 0.46 * lean, shoulder - 0.248, 0.056, 0.038, 0.012, trim, 0.87, 0.02 * lean)
    } else if (stripe < 0.39) {
      patch(chest + 0.133 - 0.139 * lean, shoulder - 0.11, 0, 0.091, 0.024, trim, 0.83, 0.044 * lean)
      patch(chest + 0.133 - 0.205 * lean, shoulder - 0.153, 0, 0.091, 0.006, trim, 0.71, 0.011 * lean)
    } else if (stripe < 0.55) {
      patch(chest + 0.136 - 0.17 * lean, shoulder - 0.107, 0, 0.009, 0.097, '#b2a48e', 0.84, 0.175 * lean)
      patch(chest + 0.139 - 0.38 * lean, shoulder - 0.226, 0, 0.038, 0.057, '#dedac8', 0.86, 0.1 * lean)
    } else if (stripe < 0.72) {
      patch(chest + 0.135 - 0.12 * lean, shoulder - 0.093, 0.054, 0.019, 0.024, trim, 0.9, 0.04 * lean)
    }

    const clasp = cheer >= 0.24 && cheer < 0.46
    for (const side of [-1, 1]) {
      const up = cheer < 0.065 || (cheer < 0.24 && side === (cheer < 0.15 ? 1 : -1))
      const elbowZ = side * (0.225 + rand() * 0.043)
      const elbowY = shoulder + (up ? 0.156 + rand() * 0.08 : -0.256)
      const elbowX = chest + (up ? 0.086 : 0.028 + rand() * 0.08)
      const handZ = up ? elbowZ + side * (rand() * 0.12 - 0.049) : side * (clasp ? 0.053 : 0.09 + rand() * 0.052)
      const handX = up ? elbowX + rand() * 0.134 : standing || clasp ? chest + 0.216 : 0.364
      const handY = up ? elbowY + 0.292 : clasp ? shoulder - 0.109 : hip + 0.109 + rand() * 0.091
      const sleeve = () => ring(4, chest, shoulder - 0.019, side * 0.153, 0.113, 0.103, shirt, 1.03)
      const cuff = () => ring(4, (chest + elbowX) / 2, (shoulder + elbowY) / 2, (side * 0.165 + elbowZ) / 2,
        0.093, 0.094, shirt, 0.83, 0, up ? 0.13 : 0)
      const elbow = () => ring(4, elbowX, elbowY, elbowZ, 0.078, 0.078, skin, 0.72, up ? 0 : -0.66, up ? 0.28 : 0)
      const wrist = () => ring(4, handX, handY, handZ, 0.06, 0.057, skin, 0.94, up ? 0 : clasp ? -1.83 : -1.12, up ? 1 : 0)
      if (up) {
        sleeve()
        bottom()
        cuff()
        elbow()
        wrist()
        ring(4, handX + 0.01, handY + 0.065, handZ, 0.059, 0.078, skin, 1.05, 0, 1)
        ring(4, handX + 0.022, handY + 0.106, handZ, 0.032, 0.042, skin, 1.18, 0, 1)
      } else {
        ring(4, handX + 0.05, handY + (clasp ? 0.042 : -0.021), handZ - side * 0.028, 0.048, 0.055, skin, 0.71,
          clasp ? -1.83 : -1.12)
        bottom()
        wrist()
        elbow()
        cuff()
        sleeve()
      }
      close(4)
    }
    const fringe = cap ? '#34262a' : hair
    ring(6, face, neck - 0.011, 0, 0.075, 0.074, skin, 0.54, 0, 0, headTurn)
    ring(6, face, neck + 0.104, 0, 0.12, longHair ? 0.125 : 0.098, skin, 1.12, 0, 0, headTurn, fringe)
    ring(6, face - 0.019, neck + 0.158, 0, 0.121, 0.104, hair, 0.74, 0, 0, headTurn)
    ring(6, face - 0.022, neck + 0.228, 0, 0.068, 0.066, hair, 1.25, 0, 0, headTurn)
    close(6)
    if (rand() < 0.36) {
      patch(0.106, neck + 0.102, 0, 0.061, 0.019, '#232330', 0.6, 0, true)
      patch(0.107, neck + 0.115, 0, 0.059, 0.003, '#718391', 0.85, 0, true)
    } else {
      for (const side of [-1, 1])
        patch(0.104, neck + 0.096, side * 0.031, 0.014, 0.005, '#694638', 0.65, 0.002, true)
    }
    patch(0.111, neck + 0.071, 0, 0.011, 0.019, skin, 1.02, -0.01, true)
    patch(0.082, neck + 0.032, 0, 0.022, cheer < 0.31 ? 0.013 : 0.004, '#8a5146', 0.75, 0.003, true)
    if (cap) {
      const dx = Math.cos(headTurn) * 0.059, dz = Math.sin(headTurn) * 0.059
      ring(6, face + dx, neck + 0.135, dz, 0.15, 0.1, hair, 0.53, 0, 0, headTurn)
      ring(6, face + dx, neck + 0.159, dz, 0.147, 0.101, hair, 1.32, 0, 0, headTurn)
      close(6)
    }
  }
  function build(material: T.Material) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true))
    geo.setAttribute('gesture', new T.Uint8BufferAttribute(gestures, 3, true))
    geo.setIndex(indices)
    const mesh = new T.Mesh(geo, material)
    mesh.name = 'Front row spectators'
    mesh.visible = false
    return mesh
  }
  return { seat, build }
}
