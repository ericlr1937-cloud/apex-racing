import * as T from 'three'
import { course, finish, half, lap, straight, width } from './race'
import type { point as position, stamp as texture } from './track'
import { detail } from './surfaces'

// Distances along the lap and away from the centreline are in metres. Stands
// are vertical. The catch net and its supports follow the road's banking.
export function scenery(scene: T.Scene, point: typeof position, stamp: typeof texture, grass?: HTMLCanvasElement) {
  let seed = 778
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const boxes: { matrix: T.Matrix4; color: number }[] = []
  const box = (
    s: number, d: number, y: number, w: number, h: number, len: number,
    color: number, roll = 0, banked = false,
  ) => {
    const frame = course(s)
    const origin = banked ? point(s, d, y) : new T.Vector3(
      frame.x + d * Math.cos(frame.heading), y, frame.z - d * Math.sin(frame.heading),
    )
    const q = new T.Quaternion().setFromEuler(new T.Euler(
      0, frame.heading, roll + (banked ? frame.bank : 0), 'YXZ',
    ))
    boxes.push({ matrix: new T.Matrix4().compose(origin, q, new T.Vector3(w, h, len)), color })
  }
  const panel = (
    s: number, d: number, y: number, w: number, h: number,
    map: T.Texture, yaw = 0, pitch = 0, banked = false,
  ) => {
    const face = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
    )
    const frame = course(s)
    if (banked) face.position.copy(point(s, d, y))
    else face.position.set(frame.x + d * Math.cos(frame.heading), y, frame.z - d * Math.sin(frame.heading))
    face.rotation.set(pitch, frame.heading + yaw, banked ? frame.bank : 0, 'YXZ')
    scene.add(face)
  }

  const turf = stamp(256, 256, (g) => {
    for (let j = 0; j < 8; j++) {
      g.fillStyle = j % 2 ? '#797545' : '#666a3e'
      g.fillRect(32 * j, 0, 32, 256)
    }
    detail(g, grass, 256, 256, 128, 0.8)
    for (let i = 0; i < 11000; i++) {
      g.fillStyle = rand() > 0.5 ? '#aca66925' : '#252b1747'
      g.fillRect(rand() * 256, rand() * 256, 2, 3)
    }
  })
  turf.wrapS = turf.wrapT = T.RepeatWrapping
  turf.repeat.set(42, 42)
  const field = new T.Mesh(
    new T.PlaneGeometry(1800, 1800),
    new T.MeshStandardMaterial({ map: turf, roughness: 1, color: 0xa3aa95 }),
  )
  field.rotation.x = -Math.PI / 2
  field.position.y = -2.78
  scene.add(field)

  const iron = 0x353c43, silver = 0x9fa2a0, white = 0xd4d3c9, orange = 0xdc421b
  for (let i = 0; i < 318; i++) {
    const s = (i * lap) / 318
    box(s, width + 0.22, 2.72, 0.073, 3.24, 0.095, iron, 0, true)
    box(s, width - 0.095, 4.76, 0.073, 1.105, 0.095, iron, 0.632, true)
    box(s, width + 0.22, 1.26, 0.16, 0.34, 0.165, 0x646565, 0, true)
  }
  // Cantilevered lighting racks with separate housings and slightly warm lenses.
  for (let i = 0; i < 26; i++) {
    const s = (i + 0.48) * lap / 26
    const y = 14.35 + Math.sin(course(s).bank) * width
    box(s, 13, y / 2 - 1.3, 0.155, y + 3, 0.155, silver)
    box(s, 12.35, y - 1.35, 1.85, 0.085, 0.093, iron, -0.72)
    box(s, 12.1, y - 0.78, 2.05, 0.13, 0.14, iron)
    box(s, 11.27, y - 0.74, 0.2, 0.17, 3.63, iron)
    for (let j = -2; j <= 2; j++) {
      const slot = s + j * 0.72
      box(slot, 11.27, y - 0.34, 0.47, 0.71, 0.63, iron, 0.46)
      box(slot, 11.04, y - 0.45, 0.036, 0.53, 0.535, 0xffebc6, 0.46)
    }
  }
  // Real distances to the start of each turn. Boards face the approaching driver.
  for (const metres of [150, 100, 50]) {
    const sign = stamp(384, 256, (g) => {
      g.fillStyle = '#171c24'
      g.fillRect(0, 0, 384, 256)
      g.fillStyle = '#f8f5e8'
      g.fillRect(8, 8, 368, 240)
      g.fillStyle = metres === 50 ? '#df3b16' : '#20262d'
      g.textAlign = 'center'
      g.font = '900 186px "Arial Black",Arial'
      g.fillText(String(metres), 192, 197, 346)
    })
    for (const end of [straight, half + straight]) {
      const s = end - metres
      box(s, width + 0.26, 2.28, 0.11, 2.4, 0.1, iron)
      box(s, width - 0.53, 3.04, 1.64, 1.13, 0.095, iron)
      panel(s - 0.052, width - 0.53, 3.04, 1.64, 1.13, sign)
    }
  }

  // Roof sections, raked seating blocks and stair aisles. Render the spectators
  // on a slope so the rows occlude naturally without thousands of character draws.
  const seats = stamp(1024, 512, (g) => {
    const coats = ['#934039', '#a79785', '#ece1d1', '#242530', '#daac42', '#28446a', '#ce3e1d']
    g.fillStyle = '#191c1e'
    g.fillRect(0, 0, 1024, 512)
    for (let j = 0; j < 25; j++) {
      const v = j * 20
      g.fillStyle = '#484e52'
      g.fillRect(0, v + 16, 1024, 4)
      for (let i = 0; i < 64; i++) {
        const u = i * 16 + 2 * rand(), y = v + 6 * rand()
        g.fillStyle = '#435260'
        g.fillRect(u, v + 6, 14, 13)
        if (rand() < 0.18) continue
        g.fillStyle = coats[Math.floor(rand() * coats.length)]
        g.fillRect(u, y + 6, 13, 11)
        g.fillStyle = rand() > 0.42 ? '#b08a6b' : '#372e28'
        g.fillRect(u + 3, y, 7, 7)
        if (rand() > 0.55) g.fillRect(u + 11, y - 1, 2, 11)
      }
      for (const u of [0, 512]) {
        g.fillStyle = '#848074'
        g.fillRect(u, v, 32, 17)
        g.fillStyle = '#958069'
        g.fillRect(u + 13, v, 3, 20)
      }
    }
    const shade = g.createLinearGradient(0, 0, 0, 512)
    shade.addColorStop(0, '#0b121add')
    shade.addColorStop(0.29, '#0e162348')
    shade.addColorStop(1, '#0d182300')
    g.fillStyle = shade
    g.fillRect(0, 0, 1024, 512)
  })
  seats.wrapS = T.RepeatWrapping
  seats.repeat.x = 6
  for (const s of [152, half + 156]) {
    panel(s, 27.1, 7.1, 192, 21.4, seats, -Math.PI / 2, -1.06)
    box(s, 36.7, 5.25, 0.52, 16.1, 192, iron)
    box(s, 17.53, -0.43, 0.52, 5.25, 192, 0x7a7872)
    box(s, 17.16, 2.1, 0.35, 0.88, 192, 0x232934)
    box(s, 17.17, 2.6, 0.33, 0.09, 192, orange)
    box(s, 17.15, 3.2, 0.045, 0.067, 192, silver)
    box(s, 26.64, 16.48, 24.35, 0.27, 194, 0xa6a6a4, -0.083)
    box(s, 14.51, 17.48, 0.24, 0.79, 194, 0x363941)
    box(s, 14.45, 17.87, 0.28, 0.12, 194, orange)
    for (let i = -8; i <= 8; i++) {
      const truss = s + i * 12
      box(truss, 36.88, 6.35, 0.46, 18.33, 0.42, 0x686663)
      box(truss, 17.35, 2.71, 0.081, 1.02, 0.081, silver)
      box(truss, 26.64, 16.1, 24.35, 0.42, 0.29, iron, -0.083)
      box(truss, 27.22, 14.98, 20.53, 0.14, 0.23, 0x484c50, -0.175)
      for (let j = 0; j < 7; j++)
        box(truss, 21 + j * 2.2, 15.59 - j * 0.28, 0.1, 1 + j * 0.21, 0.12, iron, j % 2 ? 0.71 : -0.71)
      if (i % 2 === 0) box(truss, 17.94, 8.71, 0.20, 15.82, 0.20, silver)
    }
  }

  // Infield pit apron, service bays, a shaded glass gallery and race control.
  const pits = finish + 36
  box(pits, -22.5, -1.51, 25, 2.9, 223, 0x646364)
  box(pits, -34, 1.15, 11, 6.75, 192, 0x919088)
  box(pits, -33, 5.95, 10, 3.33, 185, 0x2d3a41)
  box(pits, -32.8, 4.55, 14.3, 0.35, 195, white)
  box(pits, -32.8, 7.56, 13.7, 0.39, 194, silver)
  box(pits, -25.87, 7.69, 0.22, 0.26, 194, iron)
  box(pits, -26.35, 5.51, 0.05, 0.055, 193, silver)
  const awnings = [0xd4461b, 0xb7943c, 0x274d73, 0xc9c7be, 0x414549]
  for (let i = 0; i < 24; i++) {
    const s = pits - 92 + i * 8, color = awnings[Math.floor(i / 2) % awnings.length]
    box(s, -28.44, 1.8, 0.18, 3.71, 7.29, rand() > 0.34 ? 0x181e26 : 0x44494b)
    box(s, -27.48, 3.98, 2.5, 0.52, 7.93, color)
    box(s, -27.99, 6.07, 0.33, 2.76, 0.17, silver)
    box(s, -26.37, 5.12, 0.051, 0.93, 0.064, silver)
    box(s, -24.8, 0.01, 6.56, 0.035, 0.12, white)
    box(s, -22.1, 0.74, 0.63, 1.47, 7.92, 0x686761)
    if (i % 5 !== 0) {
      box(s, -23.99, 2.84, 3.93, 0.27, 5.3, color, 0.06)
      for (const edge of [-2.5, 2.5]) box(s + edge, -22.29, 2, 0.065, 1.85, 0.065, iron)
    }
  }
  const tower = finish + 11
  box(tower, -33.5, 11, 11.65, 7.6, 20.33, 0x4c5053)
  for (const floor of [9.2, 12.8]) {
    box(tower, -32.36, floor, 12.73, 2.85, 21.17, 0x293840)
    box(tower, -32.33, floor + 1.55, 14.28, 0.47, 23.65, white)
    for (let j = -3; j <= 3; j++) box(tower + j * 3.1, -26, floor, 0.28, 2.8, 0.12, silver)
  }
  for (let j = 0; j < 6; j++) box(tower - 8 + j * 3, -33, 16.4, 0.045, 3 + rand() * 4, 0.045, iron)

  // Slim finish bridge with triangulated supports and a dark bank of signal lights.
  const header = stamp(2048, 160, (g) => {
    g.fillStyle = '#20262d'
    g.fillRect(0, 0, 2048, 160)
    g.fillStyle = '#ef4c18'
    g.fillRect(0, 152, 2048, 8)
    g.fillStyle = '#f3f4ed'
    g.textAlign = 'center'
    g.font = 'italic 900 103px "Arial Black", Arial'
    g.fillText('APEX', 808, 113)
    g.font = 'italic bold 64px Arial'
    g.fillText('OVAL SERIES', 1238, 106)
    for (const end of [0, 1600]) {
      for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) {
        if ((i + j) % 2) g.fillRect(end + 38 * i, 38 * j, 38, 38)
      }
    }
  })
  for (const side of [-1, 1]) {
    const d = side * (width + 1.36)
    for (const x of [-0.47, 0.47]) box(finish, d + x, 3.36, 0.16, 9.25, 0.43, iron)
    for (let i = 0; i < 7; i++) box(finish, d, i + 0.98, 0.12, 1.33, 0.18, silver, i % 2 ? 0.76 : -0.76)
    box(finish, d, -0.24, 1.5, 4.71, 1.36, 0x696863)
  }
  box(finish, 0, 7.52, 22.96, 1.81, 1.08, iron)
  panel(finish - 0.55, 0, 7.52, 22.96, 1.81, header)
  box(finish, 0, 6.32, 2.97, 0.68, 0.59, 0x15181b)
  for (let j = -2; j <= 2; j++) box(finish - 0.3, j * 0.53, 6.32, 0.34, 0.34, 0.07, 0x472322)

  const solids = new T.InstancedMesh(
    new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: 0.76 }), boxes.length,
  )
  boxes.forEach(({ matrix, color }, i) => {
    solids.setMatrixAt(i, matrix)
    solids.setColorAt(i, new T.Color(color))
  })
  scene.add(solids)
}
