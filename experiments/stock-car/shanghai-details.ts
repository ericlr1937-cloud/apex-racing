import * as T from 'three'
import { stamp } from './track'

// The spectator facing, workshop interiors and distant reflections are
// opaque. The steelwork and sunshades in front of them supply the parallax.
export function suiteGlass(facade?: HTMLImageElement) {
  let seed = 1234
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return stamp(2048, 128, (g) => {
    // Ground the reflection by breaking the horizon into the opposing rake,
    // warm crowd highlights, service stairs and a recessed roof silhouette.
    const reflections = document.createElement('canvas')
    reflections.width=2048
    reflections.height=128
    const r=reflections.getContext('2d')!
    if (facade) for (let i=0;i<4;i++) r.drawImage(facade,0,0,512,128,i*512,0,512,128)
    r.fillStyle='#15222e'
    r.fillRect(0,44,2048,6)
    for (let i=0;i<64;i++) {
      r.fillStyle='#19222f'
      r.fillRect(i*32,48,1.4,58)
      r.fillStyle='#d5d2ca'
      r.fillRect(i*32+1.4,48,.95,58)
    }
    for (let i = 0; i < 32; i++) {
      const x = i * 64
      const sky = g.createLinearGradient(0, 0, 0, 128)
      const horizon = 0.61 + random() * 0.05
      sky.addColorStop(0, '#16222a')
      sky.addColorStop(0.24, '#425966')
      sky.addColorStop(horizon - 0.035, '#94b2c2')
      sky.addColorStop(horizon, '#c0ced1')
      sky.addColorStop(horizon + 0.014, '#344451')
      sky.addColorStop(1, '#202c37')
      g.fillStyle = sky
      g.fillRect(x, 0, 64, 128)
      // Unequal blinds, lights and faint broken reflections of the roof.
      g.fillStyle = i % 7 < 2 ? '#13253256' : random() > 0.5 ? '#fcdfb81c' : '#22364427'
      g.fillRect(x, 0, 64, 128)
      if (i % 7 === 0 || i % 7 === 4) {
        g.fillStyle = '#d8dad25c'
        const stop = 30 + Math.floor(random() * 60)
        for (let y = 8; y < stop; y += 3) g.fillRect(x, y, 64, 1.5)
      }
      if (i % 5 < 2) {
        g.fillStyle = '#ffeecebf'
        g.fillRect(x + 8, 25, 43, 2)
        g.fillRect(x + 30, 34, 26, 1)
      }
      for (let k = 0; k < 60; k++) {
        g.fillStyle = random() < 0.4 ? '#bb745d55' : '#d5eaf433'
        g.fillRect(x + random() * 61, 84 + random() * 24, 3, 2)
      }
      g.fillStyle = '#13202c'
      g.fillRect(x, 0, 3, 128)
      g.fillStyle = '#b5c6ca'
      g.fillRect(x + 3, 0, 1, 128)
    }
    g.globalAlpha=.28
    g.drawImage(reflections,0,0)
    g.globalAlpha=1
    const recess=g.createLinearGradient(0,0,0,128)
    recess.addColorStop(0,'#08101bee')
    recess.addColorStop(.25,'#0e141d77')
    recess.addColorStop(.68,'#15233137')
    recess.addColorStop(1,'#090e19b0')
    g.fillStyle=recess
    g.fillRect(0,0,2048,128)
    for (const y of [0, 39, 108, 125]) {
      g.fillStyle = '#13232f'
      g.fillRect(0, y, 2048, 3)
      g.fillStyle = '#8b9da0'
      g.fillRect(0, y + 3, 2048, 1)
    }
  })
}

// Four 8 m bays per tile. Deep shadows live inside the garages, while
// the door frames, pit boards and equipment on the apron are geometry.
export function workshops() {
  return stamp(2048, 256, (g) => {
    for (let i = 0; i < 4; i++) {
      g.save()
      g.translate(i * 512, 0)
      const depth = g.createLinearGradient(0, 0, 0, 256)
      depth.addColorStop(0, '#060c13')
      depth.addColorStop(0.62, '#42515d')
      depth.addColorStop(0.65, '#111921')
      depth.addColorStop(1, '#565961')
      g.fillStyle = depth
      g.fillRect(0, 0, 512, 256)
      g.fillStyle = '#111822'
      for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 4, 176)
      for (let j = 0; j < 3; j++) {
        const x = j * 132 + 70
        g.fillStyle = '#080f18'
        g.fillRect(x, 112, 108, 107)
        g.fillStyle = '#758891'
        for (let y = 126; y < 216; y += 15) g.fillRect(x + 6, y, 96, 1)
        g.fillStyle = '#bbdce2'
        g.fillRect(x + 20, 91, 64, 14)
        g.fillStyle = '#e4ffff'
        g.fillRect(x, 46, 102, 4)
        g.fillRect(x + 19, 65, 64, 2)
      }
      for (const x of [31, 396]) {
        g.fillStyle = '#0a0f14'
        for (let j = 0; j < 4; j++) {
          g.beginPath()
          g.roundRect(x, 210 - 24 * j, 80, 23, 5)
          g.fill()
        }
      }
      const door = [10, 27, 238, 13][i]
      for (let y = 0; y < door; y += 8) {
        g.fillStyle = '#444f5a'
        g.fillRect(0, y, 512, 8)
        g.fillStyle = '#76828d'
        g.fillRect(0, y + 1, 512, 1)
      }
      for (const x of [0, 496]) {
        g.fillStyle = '#aeaead'
        g.fillRect(x, 0, 16, 256)
      }
      g.restore()
    }
  })
}

export function garageNumbers(teams: number[]) {
  // An atlas retains the physical aspect of each number plate along the
  // 320 m span without a giant texture or forty separate draw calls.
  const xyz: number[] = []
  const uv: number[] = []
  const indices: number[] = []
  const map = stamp(2048, 160, (g) => {
    g.fillStyle = '#17212b'
    g.fillRect(0, 0, 2048, 160)
    g.font = 'bold 23px Arial, sans-serif'
    g.textAlign = 'center'
    for (let i = 0; i < 40; i++) {
      const x = (i % 8) * 256
      const y = Math.floor(i / 8) * 32
      g.fillStyle = '#' + teams[Math.floor(i / 3) % teams.length].toString(16).padStart(6, '0')
      g.fillRect(x, y, 256, 5)
      g.fillRect(x, y + 5, 48, 27)
      g.fillRect(x + 67, y + 5, 4, 27)
      g.fillStyle = '#faf5e6'
      g.fillText(String(i + 1).padStart(2, '0'), x + 45, y + 27)
      g.fillStyle = '#7f929e'
      g.fillRect(x + 90, y + 17, 143, 1)
      g.fillRect(x + 253, y + 7, 1, 23)
      const right = 0.5 - i / 40
      const left = 0.5 - (i + 1) / 40
      xyz.push(left, -0.5, 0, right, -0.5, 0, right, 0.5, 0, left, 0.5, 0)
      const u = (x + 1) / 2048, v = 1 - (y + 31) / 160
      const u2 = (x + 255) / 2048, v2 = 1 - (y + 1) / 160
      uv.push(u, v, u2, v, u2, v2, u, v2)
      const j = i * 4
      indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  return { map, geometry }
}

export function soffit() {
  return stamp(1024, 1024, (g) => {
    const shade = g.createLinearGradient(0, 0, 0, 1024)
    shade.addColorStop(0, '#7b858c')
    shade.addColorStop(0.33, '#464f57')
    shade.addColorStop(0.84, '#28313e')
    shade.addColorStop(1, '#59626c')
    g.fillStyle = shade
    g.fillRect(0, 0, 1024, 1024)
    for (let y = 0; y < 1024; y += 12) {
      g.fillStyle = '#ffffff29'
      g.fillRect(0, y, 1024, 2)
      g.fillStyle = '#0e12184f'
      g.fillRect(0, y + 2, 1024, 3)
    }
    for (const [x, y, r] of [[248, 366, 159], [737, 622, 223], [180, 827, 87]]) {
      const rim = g.createRadialGradient(x, y, r * 0.16, x, y, r * 1.07)
      rim.addColorStop(0, '#d46343')
      rim.addColorStop(0.57, '#ab3624')
      rim.addColorStop(0.75, '#6e1b1b')
      rim.addColorStop(0.81, '#421d22')
      rim.addColorStop(0.82, '#ae775e')
      rim.addColorStop(0.85, '#76322c')
      rim.addColorStop(0.9, '#262d36')
      rim.addColorStop(0.94, '#b7b6ad')
      rim.addColorStop(0.95, '#101724b5')
      rim.addColorStop(1, '#10172400')
      g.fillStyle = rim
      g.fillRect(x - r * 1.07, y - r * 1.07, r * 2.14, r * 2.14)
      for (let j = 0; j < 28; j++) {
        g.save()
        g.translate(x, y)
        g.rotate((j * Math.PI) / 14)
        g.fillStyle = '#240c0a47'
        g.fillRect(r * 0.23, -1, r * 0.62, 2)
        g.restore()
      }
    }
  })
}
