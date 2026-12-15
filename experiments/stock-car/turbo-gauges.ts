import * as T from 'three'
import { stamp } from './track'
import { clamp, type Race } from './race'

// The 1975 3.0 has a plain tachometer. The manifold-pressure insert
// belongs to a later model year. Angles are clockwise from twelve o'clock.
const rad = Math.PI / 180
const cream = '#fff9e9'
const vermilion = '#e83e26'
export const tachAngle = (rpm: number) => -135 + 264 * clamp(rpm / 8000, 0, 1)
export const speedAngle = (kmh: number) => -132 + 260 * clamp(kmh / 300, 0, 1)
type Ink = CanvasRenderingContext2D

function dial(g: Ink, n: number) {
  g.save()
  g.translate((n % 3) * 512 + 256, Math.floor(n / 3) * 512 + 256)
  g.beginPath()
  g.arc(0, 0, 256, 0, Math.PI * 2)
  g.clip()
  const base = g.createRadialGradient(-55, 96, 8, 0, 0, 255)
  base.addColorStop(0, '#25242a')
  base.addColorStop(0.77, '#19191c')
  base.addColorStop(0.96, '#09090b')
  base.addColorStop(1, '#030305')
  g.fillStyle = base
  g.fillRect(-256, -256, 512, 512)
  const text = (s: string, x: number, y: number, size = 24, fill = cream) => {
    g.font = '600 ' + size + 'px Arial'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = fill
    g.fillText(s, x, y)
  }
  const tick = (angle: number, distance: number, length: number, width: number, color = cream) => {
    g.save()
    g.rotate(angle * rad)
    g.fillStyle = color
    g.fillRect(-width / 2, -distance, width, length)
    g.restore()
  }
  const label = (s: string, a: number, r: number, sz: number) =>
    text(s, Math.sin(a * rad) * r, -Math.cos(a * rad) * r, sz)
  const jewel = (x: number, y: number, r: number, color: string) => {
    for (const [rr, c] of [
      [r + 4, '#080709'],
      [r, color],
    ] as const) {
      g.beginPath()
      g.arc(x, y, rr, 0, Math.PI * 2)
      g.fillStyle = c
      g.fill()
    }
    g.fillStyle = '#ffffff40'
    g.fillRect(x - r * 0.65, y - r * 0.5, r * 0.75, 2)
  }
  if (n === 2) {
    for (let i = 0; i <= 40; i++) {
      const a = tachAngle(i * 200)
      const major = i % 5 === 0
      tick(a, 233, major ? 44 : 23, major ? 10 : 6)
      if (major && i) label(String(i / 5), a, 153, 43)
    }
    for (let i = 6500; i <= 6860; i += 14) tick(tachAngle(i), 232, 73, 3, vermilion)
    text('UPM / RPM', 0, 112, 20)
    text('× 1000', 0, 139, 20)
    for (const x of [-1, 1]) {
      g.save()
      g.scale(x, 1)
      g.fillStyle = '#18322a'
      g.fill(new Path2D('M43 -62h23v-8l18 14-18 14v-8H43Z'))
      g.restore()
    }
    jewel(0, -74, 11, '#162037')
  } else if (n === 3) {
    for (let i = 0; i <= 60; i++) {
      const a = speedAngle(i * 5)
      tick(a, 232, i % 10 === 0 ? 41 : i % 2 === 0 ? 25 : 14, i % 10 === 0 ? 9 : 5)
      if (i % 10 === 0 && i) label(String(i * 5), a, 150, 32)
    }
    text('km/h', 0, 112, 24)
    text('ELECTRONIC', 0, 163, 13, '#aaa9a4')
    g.fillStyle = '#020202'
    g.fillRect(-98, -82, 196, 36)
    ;[...'019753'].forEach((ch, i) => text(ch, i * 32 - 80, -62, 28))
    // Black window for the independent trip-counter drums.
    g.fillStyle = '#080808'
    g.fillRect(-70, 44, 140, 41)
  } else if (n === 4) {
    for (let i = 0; i < 60; i++) {
      tick(i * 6, 228, i % 5 === 0 ? 38 : 17, i % 5 === 0 ? 12 : 6)
      if (i % 15 === 0) label(String(i / 5 || 12), i * 6, 144, 38)
    }
    text('QUARZ', 0, 80, 16)
  } else {
    for (const side of [-1, 1]) {
      const labels =
        n === 0
          ? side === -1
            ? ['0', '½', '1']
            : ['MIN', '', 'MAX']
          : side === -1
            ? ['40', '80', '120', '160']
            : ['0', '2', '4', '6', '8', '10']
      for (let j = 0; j < labels.length; j++) {
        const a = side * (126 - (72 * j) / (labels.length - 1))
        label(labels[j], a, 164, 26)
        tick(a, 231, 28, 9)
      }
      for (let i = 0; i < 18; i++) tick(side * (126 - 4 * i), 230, 20, 4)
      for (let i = 0; i < 16; i++)
        tick(side * ((n === 1 && side === -1 ? 54 : 118) + i * 0.5), 231, 27, 4, vermilion)
    }
    if (n === 0) {
      text('TANK', -80, 3, 20)
      text('OEL', 83, 3, 20)
      jewel(0, -90, 17, '#5a3117')
    } else {
      text('TEMP', -77, 0, 19)
      text('DRUCK', 83, 0, 19)
      jewel(0, -105, 16, '#46291a')
      jewel(0, -54, 16, '#4b1514')
      jewel(0, 83, 16, '#153626')
      text('°C', -80, -62, 18)
    }
  }
  text('VDO', 0, 191, 16, '#cac9be')
  text('MADE IN GERMANY', 0, 211, 9, '#afada5')
  g.restore()
}

export function turboGauges(panel: T.Group) {
  const print = stamp(1536, 1024, (g) => {
    for (let i = 0; i < 5; i++) dial(g, i)
  })
  const ink = new T.MeshBasicMaterial({ map: print, toneMapped: false })
  const red = new T.MeshBasicMaterial({ color: 0xff5435, toneMapped: false })
  const dark = new T.MeshStandardMaterial({ color: 0x111114, roughness: 0.56 })
  const rim = new T.MeshStandardMaterial({ color: 0x333438, roughness: 0.34, metalness: 0.74 })
  const black = new T.MeshBasicMaterial({ color: 0x08070a })
  const crystal = new T.MeshPhysicalMaterial({
    color: 0x465465,
    roughness: 0.2,
    metalness: 0.45,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    envMapIntensity: 1.7,
  })
  const parts: T.Mesh[] = []
  function fixed(geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) {
    const obj = new T.Mesh(geo, mat)
    obj.position.set(x, y, z)
    panel.add(obj)
    return obj
  }
  // The pointers are the only moving parts of the five bezels. All centres
  // and lengths are local millimetres, independent of pixel density or FOV.
  function needle(x: number, y: number, len: number, w: number, mat: T.Material = red, z = 9) {
    const shape = new T.Shape()
    shape.moveTo(-w, -len * 0.16)
    shape.lineTo(-w * 0.42, len)
    shape.lineTo(w * 0.42, len)
    shape.lineTo(w, -len * 0.16)
    const arm = new T.Mesh(new T.ShapeGeometry(shape), mat)
    arm.position.set(x, y, z)
    parts.push(arm)
    return arm
  }
  const digits: T.Mesh[] = []
  const tape = stamp(64, 640, (g) => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold 54px monospace'
    for (let j = 0; j < 10; j++) {
      g.fillStyle = '#101012'
      g.fillRect(0, j * 64, 64, 64)
      g.fillStyle = cream
      g.fillText(String(j), 32, j * 64 + 33)
    }
  })
  tape.wrapT = T.RepeatWrapping
  const tapeMat = new T.MeshBasicMaterial({ map: tape, toneMapped: false })
  const lamps: T.Mesh[] = []
  const coords = [
    [-199, -23, 42],
    [-108, -7, 50],
    [0, 0, 55],
    [108, -7, 50],
    [199, -23, 42],
  ]
  for (const [i, [x, y, r]] of coords.entries()) {
    const face = new T.CircleGeometry(r - 4, 80)
    const uv = face.attributes.uv
    for (let k = 0; k < uv.count; k++)
      uv.setXY(k, ((i % 3) + uv.getX(k)) / 3, (1 - Math.floor(i / 3) + uv.getY(k)) / 2)
    fixed(new T.CircleGeometry(r + 2, 80), black, x, y, 1)
    fixed(face, ink, x, y, 3)
    for (const [radius, tube, depth, mat] of [
      [r - 1, 2.6, 4, dark],
      [r - 3, 1.45, 7, rim],
      [r - 4.2, 0.72, 6, black],
    ] as const)
      fixed(new T.TorusGeometry(radius, tube, 10, 80), mat, x, y, depth)
    fixed(
      new T.SphereGeometry(r - 4, 48, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)
        .rotateX(Math.PI * 0.5)
        .scale(1, 1, 0.07),
      crystal,
      x,
      y,
      10
    )
    if (i < 2) {
      for (const side of [-1, 1]) {
        const px = x + side * 5
        needle(px, y, r - 11, 1.35)
        fixed(new T.CircleGeometry(3, 18), dark, px, y, 10)
      }
      if (!i) {
        const low = new T.Mesh(new T.CircleGeometry(2.6, 18), new T.MeshBasicMaterial({ color: 0xffac38 }))
        low.position.set(x, y + 13.5, 6)
        lamps.push(low)
      }
    } else {
      if (i === 4) {
        needle(x, y, 21, 1.85)
        needle(x, y, 33, 1.22, red, 9.3)
        needle(x, y, 34, 0.45, rim, 9.6)
      } else needle(x, y, r - 8, 1.58)
      fixed(new T.CircleGeometry(6.4, 32), black, x, y, 10)
      fixed(new T.CircleGeometry(5.1, 32), dark, x, y, 10.4)
    }
    if (i === 3)
      for (let j = 0; j < 4; j++) {
        const geo = new T.PlaneGeometry(6.15, 7.5)
        const v = geo.attributes.uv
        for (let k = 0; k < 4; k++) v.setY(k, v.getY(k) * 0.1)
        const wheel = new T.Mesh(geo, tapeMat)
        wheel.position.set(x + 6.28 * (j - 1.5), y - 12, 4)
        digits.push(wheel)
      }
  }
  const active = new T.Group()
  active.add(...parts, ...digits, ...lamps)
  panel.add(active)
  const start = new Date()
  const seconds = start.getHours() * 3600 + start.getMinutes() * 60 + start.getSeconds()
  let last = -1
  return (race: Race) => {
    const km = Math.max(0, race.player.s - 100) * 0.001
    const fuel = clamp(0.82 - km * 0.003, 0, 1)
    lamps[0].visible = fuel < 0.1
    const turn = (i: number, a: number) => (parts[i].rotation.z = -rad * a)
    turn(0, -126 + 72 * fuel)
    turn(1, 76 + race.rpm / 800)
    turn(2, -106 + 18 * (1 - Math.exp(-race.time / 95)))
    turn(3, 120 - 36 * clamp(race.rpm / 4900, 0, 1))
    turn(4, tachAngle(race.rpm))
    turn(5, speedAngle(race.player.v * 3.6))
    const time = seconds + race.time
    turn(6, time / 120)
    turn(7, time / 10)
    turn(8, time * 6)
    const counter = Math.floor(km * 10)
    if (counter !== last) {
      last = counter
      digits.forEach((mesh, j) => {
        const digit = Math.floor(counter / 10 ** (3 - j)) % 10
        const uv = mesh.geometry.attributes.uv
        for (let i = 0; i < 4; i++) uv.setY(i, (i < 2 ? 1 : 0.9) - digit / 10)
        uv.needsUpdate = true
      })
    }
  }
}
