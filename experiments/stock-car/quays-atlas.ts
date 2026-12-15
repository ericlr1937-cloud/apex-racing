import * as T from 'three'
import { detail, type Surfaces } from './surfaces'
import { stamp } from './track'

// Four families of curtain wall, shop windows, awnings and overhead street signs
// share a sheet. Subsections of each tower use a whole number of storeys.
export function district(photos: Surfaces) {
  let seed = 93
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
  const map = stamp(2048, 2048, g => {
    const rect = (color: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = color
      g.fillRect(x, y, w, h)
    }
    for (let k = 0; k < 4; k++) {
      g.save()
      g.translate(512 * k, 0)
      const sky = g.createLinearGradient(238, 0, 402, 1536)
      sky.addColorStop(0, ['#a7bacc','#b6ced8','#ecceb1','#94afba'][k])
      sky.addColorStop(.61, ['#879598','#8599a9','#c59a74','#6b8691'][k])
      sky.addColorStop(.89, ['#373e49','#485863','#726461','#34434a'][k])
      sky.addColorStop(1, '#1c2328')
      g.fillStyle = sky
      g.fillRect(0, 0, 512, 1536)
      // Reflected skyline, broken at each pane by blinds and interior light.
      for (let x = -40; x < 512; x += 57 + random() * 112) {
        const w = 72 + random() * 96
        const y = 280 + random() * 940
        rect('#1c2c3a55', x, y, w, 1536 - y)
        rect('#ffd19b44', x, y, w * .14, 1536 - y)
        for (let v = y; v < 1536; v += 37) rect('#8b9bb940', x, v, w, 6)
      }
      const stone = ['#4d5b60','#b6aea1','#87705f','#29383d'][k]
      const col = k === 2 ? 32 : 42.6667
      for (let y = 0; y < 1536; y += 48) {
        for (let x = 0; x < 511; x += col) {
          g.globalAlpha = .07 + .39 * random()
          rect(random() < .083 ? '#ffbe72' : '#0c1924', x, y, col, 47)
          g.globalAlpha = 1
          if (random() > .62) {
            const drop = 7 + 30 * random()
            rect('#cbc5b04a', x, y, col, drop)
            rect('#11213177', x, y + drop, col, 2)
          }
          if (random() < .064) rect('#ffedbaaa', x + 5, y + 9, col - 9, 2)
          rect('#121e28aa', x, y, 3, 48)
          if (k === 2 || k === 1) rect(stone, x, y, k === 2 ? 6 : 4, 48)
          rect('#ffe0afa1', x, y, 1, 48)
        }
        const band = [4, 12, 5, 8][k]
        rect('#141d27bb', 0, y, 512, band + 3)
        rect(stone, 0, y, 512, band)
        rect('#ffdfb7a4', 0, y, 512, 2)
      }

      // Pedestrian-level windows have full-height doors and a lit ceiling.
      const lobby = g.createLinearGradient(0, 1536, 0, 1792)
      lobby.addColorStop(0, '#101a22')
      lobby.addColorStop(.4, k % 2 ? '#94704e' : '#495566')
      lobby.addColorStop(.82, '#373233')
      lobby.addColorStop(1, '#151720')
      g.fillStyle = lobby
      g.fillRect(0, 1536, 512, 256)
      for (let x = 0; x < 512; x += 64) {
        rect('#ffe6b5', x + 8, 1580, 54, 3)
        rect('#211a19b0', x + 8, 1633, 48, 94)
        for (let i = 0; i < 4; i++) {
          rect('#dda56870', x + 8, 1644 + i * 23, 48, 3)
          rect('#ffdfae70', x + 12 + random() * 22, 1651 + i * 23, 11, 14)
        }
        rect('#1c2329', x, 1536, 5, 256)
        rect('#aa9480', x, 1536, 1, 256)
        rect('#a7c3d519', x + 5, 1536, 5 + 52 * random(), 250)
      }
      rect('#141b22', 0, 1610, 512, 6)
      rect('#201d19', 0, 1772, 512, 20)
      for (const x of [246, 265]) rect('#dcc29b', x, 1682, 3, 47)
      detail(g, photos.concrete, 512, 1792, 180, .095)
      rect(['#153336','#87251e','#18222c','#523126'][k], 0, 1792, 512, 88)
      g.font = k === 3 ? 'bold 43px Georgia' : 'bold 38px Arial'
      g.textAlign = 'center'
      g.fillStyle = '#ffedc6'
      g.fillText(['P I E R    0 9','M O T O R   C L U B','A T R I U M','B A Y   H O U S E'][k], 256, 1850)
      rect('#184e52', 0, 1880, 512, 168)
      g.strokeStyle = '#e8eeec'
      g.lineWidth = 4
      g.strokeRect(9, 1889, 494, 150)
      g.font = 'bold 50px Arial'
      g.fillStyle = '#f4f5ef'
      g.fillText(['Bayfront','Central','South Pier','Grand Quay'][k], 257, 1961)
      for (const x of [80,256,432]) {
        g.beginPath()
        g.moveTo(x - 15, 1997)
        g.lineTo(x, 1982)
        g.lineTo(x + 15, 1997)
        g.moveTo(x, 1982)
        g.lineTo(x, 2020)
        g.stroke()
      }
      g.restore()
    }
  })
  const glass = new T.MeshStandardMaterial({
    map, metalness: .4, roughness: .29, vertexColors: true,
    emissiveMap: map, emissive: new T.Color(.105, .09, .074),
  })
  const lights = new T.MeshBasicMaterial({ map, color: new T.Color(1.75,1.63,1.56) })
  return { glass, lights }
}

// Each district renders its walls as indexed quads. Chamfers change the normal
// at the corners so the reflection sweeps past the car through a turn.
export class Panels {
  private positions: number[] = []
  private uvs: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  panel(p: T.Vector3, yaw: number, w: number, h: number, style: number, row: number, tint = 0xffffff) {
    const i = this.positions.length / 3
    const dx = Math.cos(yaw) * w / 2, dz = -Math.sin(yaw) * w / 2
    const y = p.y - h / 2
    this.positions.push(p.x-dx,y,p.z-dz, p.x+dx,y,p.z+dz, p.x+dx,y+h,p.z+dz, p.x-dx,y+h,p.z-dz)
    const top = row ? [0,1536,1792,1880][row] : 1536 - 48 * Math.min(32, Math.max(1, Math.round(h / 3.65)))
    const bottom = [1536,1792,1880,2048][row]
    const left = (512 * style + 3) / 2048
    const right = left + (row ? 506 : Math.min(506, Math.max(30, w * 16))) / 2048
    const high = 1 - (top + 3) / 2048, low = 1 - (bottom - 3) / 2048
    this.uvs.push(left,low, right,low, right,high, left,high)
    const c = new T.Color(tint)
    for (let j = 0; j < 4; j++) this.colors.push(c.r,c.g,c.b)
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }

  commit(scene: T.Scene, material: T.Material) {
    if (!this.indices.length) return
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const walls = new T.Mesh(geo, material)
    walls.receiveShadow = true
    scene.add(walls)
  }
}
