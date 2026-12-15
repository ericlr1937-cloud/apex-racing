import * as T from 'three'
import { course } from './race'
import { stamp } from './track'
import { terrain } from './ims'

// Survey-aligned architectural reconstructions. Group repeated elements by sector
// so that the far stands can be culled in a handful of draw calls.
export function indianapolis(scene: T.Scene, data: Uint8Array) {
  scene.add(terrain(data, false))
  let seed = 901
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const cube = new T.BoxGeometry(),
    plane = new T.PlaneGeometry()
  const metal = new T.MeshStandardMaterial({ metalness: 0.23, roughness: 0.61 })
  const glass = new T.MeshStandardMaterial({ metalness: 0.6, roughness: 0.18, envMapIntensity: 1.4 })
  const white = 0xe2e0d7,
    silver = 0x8e9496,
    iron = 0x46494b,
    dark = 0x1a1e23,
    navy = 0x11324c,
    red = 0xc32221
  const spectators = stamp(768, 1024, (g) => {
    g.fillStyle = '#424753'
    g.fillRect(0, 0, 768, 1024)
    const colors = [
      '#473b34',
      '#535d6f',
      '#d3b8a6',
      '#bd2720',
      '#f0ebe1',
      '#db711a',
      '#283350',
      '#196894',
      '#937873',
      '#e4e4de',
      '#222932',
    ]
    for (let i = 0; i < 24; i++) {
      const x = i * 32
      g.fillStyle = '#24282a'
      g.fillRect(x, 0, 9, 1024)
      g.fillStyle = '#989692'
      g.fillRect(x + 8, 0, 3, 1024)
      for (let j = 0; j < 49; j++) {
        const y = j * 21
        if (j < 3 || j === 25 || j === 26) {
          g.fillStyle = i % 2 === 0 ? '#acaaa5' : '#8f8b84'
          g.fillRect(x + 1, y, 29, 22)
          continue
        }
        if (rnd() < 0.14) continue
        g.fillStyle = '#1c1f22'
        g.fillRect(x - 1, y, 22, 18)
        g.fillStyle = colors[Math.floor(rnd() * colors.length)]
        g.fillRect(x + 2, y + 1, 21, 17)
        g.fillStyle = rnd() > 0.45 ? '#dba47a' : '#774735'
        g.fillRect(x + 1, y + 6, 8, 9)
        g.fillStyle = colors[Math.floor(rnd() * colors.length)]
        g.fillRect(x - 1, y + 5, 6, 11)
      }
    }
    const light = g.createLinearGradient(0, 0, 768, 0)
    light.addColorStop(0, '#14172100')
    light.addColorStop(1, '#0d0f18a0')
    g.fillStyle = light
    g.fillRect(0, 0, 768, 1024)
  })
  const people = new T.MeshLambertMaterial({ map: spectators, side: T.DoubleSide })
  const sign = (label: string, bg: string, width = 1024) =>
    new T.MeshBasicMaterial({
      map: stamp(width, 96, (g) => {
        g.fillStyle = bg
        g.fillRect(0, 0, width, 96)
        g.fillStyle = '#fffaf2'
        g.font = 'italic 900 68px Arial'
        g.textAlign = 'center'
        g.fillText(label, width / 2, 72, width - 40)
      }),
      side: T.DoubleSide,
    })
  const title = sign('INDIANAPOLIS', '#162636')
  const stripe = sign('A P E X     /     5 0 0', '#b0201a')
  const boards = sign('I N D I A N A P O L I S    •    M O T O R    S P E E D W A Y', '#24272a', 2048)
  const score = new T.MeshBasicMaterial({
    map: stamp(128, 1024, (g) => {
      g.fillStyle = '#101517'
      g.fillRect(0, 0, 128, 1024)
      g.font = 'bold 39px monospace'
      for (let i = 0; i < 20; i++) {
        g.fillStyle = '#e8e6d8'
        g.fillText(String(i + 1).padStart(2, '0'), 5, i * 51 + 39)
        g.fillStyle = '#ffa635'
        g.fillText(String((27 + i * 29) % 100).padStart(2, '0'), 70, i * 51 + 39)
      }
    }),
    side: T.DoubleSide,
  })
  const collection = new Map<T.Material, { m: T.Matrix4; c: number }[]>()
  let anchor = new T.Matrix4()
  function add(
    mat: T.Material,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    ry = 0,
    rx = 0
  ) {
    const local = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'ZYX'))
    local
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z)
      .premultiply(anchor)
    if (!collection.has(mat)) collection.set(mat, [])
    collection.get(mat)!.push({ m: local, c: color })
  }
  function beam(c: number, x: number, y: number, z: number, w: number, h: number, d: number, rz = 0) {
    add(metal, c, x, y, z, w, h, d, rz)
  }
  function flush() {
    for (const [material, items] of collection) {
      const batch = new T.InstancedMesh(
        material === metal || material === glass ? cube : plane,
        material,
        items.length
      )
      items.forEach(({ m, c }, i) => {
        batch.setMatrixAt(i, m)
        batch.setColorAt(i, new T.Color(c))
      })
      scene.add(batch)
    }
    collection.clear()
  }
  // Each bank of seats runs parallel to the local heading. The higher rear tier
  // has its own leading edge, walkway, guard rail, canopy and triangular truss.
  function grandstand(start: number, end: number, height: number, covered = false, front = 17) {
    const count = Math.round((end - start) / 22),
      pitch = (end - start) / count
    for (let i = 0; i < count; i++) {
      const c = course(start + pitch * (i + 0.5))
      const width = pitch * (1 + Math.min(0.23, 35 / Math.abs(c.bendRadius))) + 0.12
      anchor = new T.Matrix4().makeRotationY(c.heading).setPosition(c.x, c.height, c.z)
      function tier(x: number, y: number, depth: number, rise: number) {
        const slope = Math.atan2(rise, depth),
          length = Math.hypot(rise, depth)
        const mid = x + depth * 0.5
        beam(iron, mid, y + rise * 0.5 - 1.2, 0, length, 2, width, slope)
        add(people, 0xffffff, mid, y + rise * 0.5, 0, length, width, 1, slope, 0, -Math.PI / 2)
        beam(silver, x, y - 0.18, 0, 0.35, 1.05, width)
        beam(white, x - 0.2, y + 0.95, 0, 0.055, 0.07, width)
        for (let k = 0; k < 6; k++) beam(silver, x - 0.2, y + 0.56, width * (k / 6 - 0.5), 0.055, 0.8, 0.06)
        beam(dark, x + depth - 1, y * 0.5 + rise * 0.5 - 1.4, 0, 2, y + rise + 2, width)
      }
      const upper = covered && height > 20
      tier(front, 2.55, upper ? 17 : 26, upper ? 6.4 : height - 3)
      if (upper) {
        tier(front + 11, 11.9, 17, 8)
        add(
          i % 4 === 0 ? stripe : title,
          0xffffff,
          front + 10.48,
          10.95,
          0,
          width - 0.4,
          1.7,
          1,
          0,
          -Math.PI / 2
        )
        beam(iron, front + 10.75, 10.72, 0, 0.5, 2.1, width)
        beam(white, front + 10.7, 11.8, 0, 0.72, 0.12, width)
      }
      if (covered) {
        const x = front + 13,
          h = height
        beam(0x686b6a, x, h - 0.42, 0, 34, 0.64, width, 0.056)
        beam(0xc8c4b8, x, h - 0.03, 0, 34, 0.15, width, 0.056)
        beam(white, front - 4, h - 1.27, 0, 0.35, 0.92, width)
        beam(dark, front - 4, h - 1.7, 0, 0.36, 0.13, width)
        for (const dz of [-pitch / 2, 0]) {
          beam(silver, front + 3, (h - 4) * 0.5, dz, 0.29, h + 3, 0.32)
          beam(0xc8bfb4, front + 2.86, (h - 4) * 0.5, dz, 0.075, h + 3, 0.36)
          beam(iron, front + 28, h * 0.5 - 1, dz, 0.34, h + 2, 0.39)
          beam(iron, x, h - 2.16, dz, 33, 0.18, 0.25, 0.056)
          for (let k = 0; k < 12; k++) {
            beam(silver, front - 2 + k * 2.72, h - 2.3 + k * 0.152, dz, 3, 0.14, 0.13, k % 2 ? 0.47 : -0.37)
          }
          beam(iron, front + 6.4, h - 5.5, dz, 9, 0.23, 0.28, 0.8)
        }
      } else if (i % 3 === 1) {
        beam(white, front + 25, height + 1, 0, 0.12, 7, 0.12)
        beam(i % 2 ? red : navy, front + 25, height + 3.52, 1.47, 0.07, 1.67, 3)
      }
    }
    flush()
  }
  grandstand(-85, 460, 25, true)
  grandstand(460, 650, 19, true, 20)
  grandstand(660, 910, 15, false, 21)
  grandstand(970, 1290, 16, false, 28)
  grandstand(2440, 2730, 16, false, 24)
  grandstand(2810, 3430, 15, false, 23)
  grandstand(3440, 3690, 16, false, 22)
  grandstand(3700, 3930, 22, true, 20)
  anchor.identity()
  // Pit garages, shadowed bays, observation suites and the eleven-level tower.
  beam(0x68676a, -31, -0.77, -10, 39, 0.36, 755)
  for (const x of [-16, -27, -30]) beam(white, x, -0.573, -10, 0.19, 0.04, 755)
  for (const z of [-205, 160]) {
    const x = -53
    beam(0x969392, x, 1, z, 24, 9, 296)
    beam(dark, x + 10, 8, z, 19.6, 5, 296)
    for (let i = 0; i < 37; i++) {
      const u = z - 144 + 8 * i
      beam(0x202023, x + 12.15, 1.68, u, 0.32, 4.4, 7.46)
      beam(white, x + 12.45, 4.2, u, 0.38, 0.76, 7.86)
      beam(i % 3 ? navy : red, x + 12.47, 3.6, u, 0.48, 0.47, 7.91)
      beam(silver, x + 19.94, 7, u, 0.82, 5, 0.23)
      add(glass, i % 4 ? 0x42647a : 0x4b7885, x + 20.01, 8, u, 0.16, 4.25, 7.82)
      beam(iron, x + 20.12, 8.94, u, 0.09, 0.13, 7.9)
      for (let j = 0; j < 4; j++) beam(silver, x + 20.17, 8, u - 4 + j * 2, 0.14, 4.3, 0.1)
      beam(white, -28, 0.12, u, 2.4, 1.32, 0.24)
      beam(i % 3 ? red : white, -29, 2.2, u, 0.14, 4, 0.14)
    }
    for (const y of [5.3, 10.6]) {
      beam(white, x + 7, y, z, 31, 0.64, 296)
      beam(iron, x + 7, y - 0.46, z, 30.5, 0.3, 296)
    }
    for (let i = 0; i < 8; i++)
      add(i % 3 ? title : stripe, 0xffffff, x + 22.55, 5.2, z - 129.5 + 37 * i, 36.8, 1.27, 1, 0, Math.PI / 2)
  }
  beam(0xb1a999, -61, 20, -33, 15, 48, 16)
  for (let level = 0; level < 11; level++) {
    const y = 4.12 * level + 1
    const w = level < 2 ? 37 : level < 7 ? 27 : level < 10 ? 23 : 17
    const d = w + 8
    add(glass, 0x2c4a5c, -59, y + 1.54, -33, w, 3.82, d)
    for (let j = 0; j <= 16; j++)
      beam(iron, -58.93 + w / 2, y + 1.6, -33 + d * (j / 16 - 0.5), 0.21, 3.8, 0.12)
    for (const side of [-1, 1]) {
      for (let j = 0; j <= 9; j++)
        beam(silver, -59 + w * (j / 9 - 0.5), y + 1.6, -33 + side * (d / 2 + 0.03), 0.16, 3.8, 0.14)
      beam(white, -59, y + 4.63, -33 + side * (d / 2 + 2.62), w + 5.2, 0.09, 0.11)
      for (let j = 0; j < 12; j++)
        beam(white, -59 + (w + 4) * (j / 11 - 0.5), y + 4.2, -33 + side * (d / 2 + 2.62), 0.07, 0.93, 0.08)
    }
    beam(iron, -59, y + 3.24, -33, w + 4.8, 0.34, d + 4.8)
    beam(white, -59, y + 3.66, -33, w + 5.3, 0.59, d + 5.3)
    beam(silver, -59, y + 4.68, -33, w + 5.5, 0.08, d + 5.4)
    beam(dark, -59, y + 4.21, -33, w + 5.18, 0.53, d + 5.15)
  }
  add(boards, 0xffffff, -42.49, 16.68, -33, 39.9, 1.83, 1, 0, Math.PI / 2)
  beam(white, -59, 46.7, -33, 17, 1.42, 24)
  for (let j = -2; j <= 2; j++) {
    beam(white, -59, 51, -33 + j * 5, 0.16, 8, 0.16)
    beam(j === 0 ? red : navy, -59, 53.78, -31.32 + j * 5, 0.08, 1.87, 3.45)
  }
  // Scoring pylon visible from T4, and the starter's stand at the line.
  beam(dark, -24, 14, -81, 2.67, 32, 2.77)
  beam(white, -24, 30, -81, 2.98, 0.61, 3.06)
  beam(red, -24, 28.8, -81, 2.88, 1.8, 2.98)
  add(score, 0xffffff, -24, 16, -79.56, 2.63, 22, 1)
  add(score, 0xffffff, -22.63, 16, -81, 2.66, 22, 1, 0, Math.PI / 2)
  for (const z of [-37.6, -34.4]) beam(iron, 13, 2, z, 0.42, 8, 0.42)
  beam(white, 12.8, 5.32, -36, 4, 1.95, 4.8)
  beam(0x1e2226, 12.8, 6.34, -36, 4.26, 0.21, 5)
  beam(navy, 12.8, 4.4, -36, 4.18, 0.27, 5)
  for (const z of [-38, -34]) {
    beam(iron, 14, 7.8, z, 0.16, 3, 0.16)
    beam(silver, 11, 7.8, z, 0.11, 3, 0.11)
    beam(iron, 12.62, 7.16, z, 3.3, 0.086, 0.1)
  }
  add(sign('500', '#142636', 256), white, 12.8, 5.41, -33.58, 3.98, 1.54, 1)
  beam(white, 12.9, 9.28, -36, 4.69, 0.18, 5.18, -0.09)
  flush()
}
