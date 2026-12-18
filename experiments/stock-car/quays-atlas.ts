import * as T from 'three'
import { detail, type Surfaces } from './surfaces'
import { stamp } from './track'
import { glazing } from './quays-facades'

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
      g.beginPath()
      g.rect(0, 0, 512, 2048)
      g.clip()
      const sky = g.createLinearGradient(238, 0, 402, 1536)
      sky.addColorStop(0, ['#a7bacc','#b6ced8','#ecceb1','#94afba'][k])
      sky.addColorStop(.61, ['#6c919d','#798c96','#b0987e','#657984'][k])
      sky.addColorStop(.89, ['#2b3d49','#485863','#5c5149','#283941'][k])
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
      const stone = ['#354d56','#b6aea1','#937558','#29383d'][k]
      const col = 512 / (k === 2 ? 16 : 12)
      const band = [4, 13, 5, 9][k], pier = [3, 8, 6, 2][k]
      for (let y = 0; y < 1536; y += 48) {
        const open = random() < .24
        const shade = random() * 22
        let occupied = false
        for (let x = 0; x < 511; x += col) {
          if (x === 0 || random() < .32) occupied = open && random() < .46
          g.globalAlpha = occupied ? .66 : .12 + .24 * random()
          rect(occupied ? '#ca9456' : '#0c1924', x, y, col, 48)
          g.globalAlpha = 1
          if (occupied) {
            const room = Math.floor(x/col+2*y/48+k)%5
            const drop = Math.max(0,shade-10+room*1.6)
            const end = x+col
            if (room!==2) rect(room===3?'#d3d6c3':'#ffe3ab',x+pier+4,y+band+7,col-pier-9,1.9)
            rect('#3027209b', x + pier, y + 36-room, col - pier, 12+room)
            if(room===2 || room===3) {
              rect('#1a2028aa',x+pier+4,y+28,10,6)
              rect('#171b20bd',x+pier+8,y+34,2,4)
              rect('#1d2025d6',x+pier+2,y+38,col-pier-4,2.2)
            }
            if(room===1) {
              rect('#211914ac',end-8,y+band,3,48-band)
              rect('#3d382d88',end-12,y+band,4,48-band)
            }
            rect('#655243ab',x+pier,y+band,col-pier,drop)
            for(let j=0;j<drop;j+=3) rect('#ffe1ac60',x+pier,y+band+j,col-pier,.63)
          } else if (random() > .48) {
            const drop = shade + random() * 7
            rect('#cbc5b044', x, y + band, col, drop)
            rect('#11213188', x, y + band + drop, col, 1)
          }
          rect('#121e28ab', x, y, pier + 2, 48)
          rect(stone, x, y, pier, 48)
          rect('#fff1d294', x, y, 1, 48)
          rect('#090d1299', x + pier - 1, y, 1, 48)
          if (k===1 || k===2) {
            rect('#16161658',x+1.4,y+band,1.1,48-band)
            rect('#fff7c559',x+pier-2.7,y+band,.88,48-band)
            rect('#191a1ca2',x+pier,y+44,col-pier,2.2)
          }
          if (k === 0 || k === 3) rect('#0e252aaa', x + col*.51, y, 1.2, 48)
        }
        rect('#141d27aa', 0, y, 512, band + (k === 1 ? 5 : 2))
        rect(stone, 0, y, 512, band)
        rect('#ffdfb797', 0, y, 512, 1)
        rect('#0f12166b', 0, y + band - 1, 512, 1)
        if (k === 1 || k === 3) {
          for (let x = 0; x < 512; x += col) rect('#29272488', x + pier/2, y, .95, band)
          rect('#17161266', 0, y + band*.62, 512, 1)
        }
      }

      shop(g, k, random)
      detail(g, photos.concrete, 512, 1792, 230, k === 1 ? .23 : .12)
      // Two fascia variants per finish break up runs of identical buildings.
      const names = [['P I E R   0 9', 'O R I E L'], ['MOTOR  CLUB', 'T H E   B A R'],
        ['A T R I U M', 'A R C A D E'], ['BAY HOUSE', 'M A R I N A']]
      for (let j = 0; j < 2; j++) {
        const y = 1792 + j * 44
        rect(['#153336','#68251e','#18222c','#39281f'][k], 0, y, 512, 44)
        rect('#c6a87588', 0, y + 5, 512, 1)
        rect('#c6a87588', 0, y + 38, 512, 1)
        g.save()
        g.translate(256, y + 29)
        g.scale(1.6, 1)
        g.font = k === 3 || j ? 'bold 22px Georgia' : 'bold 20px Arial'
        g.textAlign = 'center'
        g.fillStyle = '#ffedc6'
        g.fillText(names[k][j], 0, 0)
        g.restore()
      }
      g.textAlign = 'center'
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
  })
  glazing(glass)
  const lights = new T.MeshBasicMaterial({ map, color: new T.Color(1.75,1.63,1.56) })
  return { glass, lights }
}

// A backlit bar, two galleries and a timber-lined lobby. The back wall and
// returns meet at the same projected corners as the recess in glazing().
function shop(g: CanvasRenderingContext2D, kind: number, random: () => number) {
  g.save()
  g.translate(0, 1536)
  g.beginPath()
  g.rect(0, 0, 512, 256)
  g.clip()
  const rect = (color: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color
    g.fillRect(x,y,w,h)
  }
  const pool = (x: number, y: number, width: number, height: number, color: string) => {
    g.save()
    g.translate(x, y)
    g.scale(width, height)
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    glow.addColorStop(0, color)
    glow.addColorStop(1, '#ffb95d00')
    rect(glow, -1, -1, 2, 2)
    g.restore()
  }
  const gallery = kind % 2 === 0
  const ceiling = g.createLinearGradient(0,0,0,44)
  ceiling.addColorStop(0, '#100f10')
  ceiling.addColorStop(1, gallery ? '#4f4d48' : '#70513b')
  rect(ceiling, 0, 0, 512, 256)
  for (let x = -52; x < 570; x += 35) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(256, 128)
    g.strokeStyle = '#090b0c85'
    g.stroke()
  }
  for (let i = 0; i < 2; i++) {
    g.save()
    if (i) { g.translate(512,0); g.scale(-1,1) }
    g.beginPath()
    g.moveTo(0,0)
    g.lineTo(83,42)
    g.lineTo(83,214)
    g.lineTo(0,256)
    g.clip()
    rect(gallery ? '#242523' : '#2b1e18', 0,0,84,256)
    pool(50,91,50,136,'#d99f5a88')
    for (let x = 0; x < 83; x += gallery ? 23 : 5) rect('#08080866', x,0,1.5,256)
    g.restore()
  }
  const floor = g.createLinearGradient(0,214,0,256)
  floor.addColorStop(0, '#655543')
  floor.addColorStop(1, '#161b20')
  rect(floor,0,214,512,42)
  for (const x of [118,214,311,402]) {
    pool(x, 24, 31, 15, '#ffd788ac')
    rect('#fff2c3',x-5,22,11,3)
    pool(x,220,24,41,'#ffcd8763')
  }
  rect(['#3c4546','#281a16','#786754','#432f21'][kind], 82,42,348,172)
  for (let x = 82; x < 430; x += kind === 3 ? 5 : 43) {
    rect('#07080955',x,42,1.5,172)
    rect('#e0c69736',x+1.5,42,.9,172)
  }
  rect('#161412',82,202,348,12)
  if (kind === 1) {
    rect('#180e0a', 127,72,258,103)
    for (const y of [100,129,158]) {
      pool(254,y,172,35,'#ffb143a6')
      rect('#ffeea7', 130,y,252,2)
      for (let x = 135; x < 378; x += 6 + random() * 7) {
        const h = 7 + random() * 10
        rect(random() > .4 ? '#261710' : '#3c321a', x,y-h,5,h)
        rect('#251813', x+1.5,y-h-4,2,5)
        rect('#ccaf79', x+1,y-h*.75,3,h*.4)
      }
    }
  } else {
    const centres = kind === 0 ? [170, 335] : kind === 2 ? [142, 255, 368] : [260]
    for (const x of centres) {
      pool(x, 89, 75, 116, '#ffdd9bbf')
      const w = kind === 3 ? 133 : 63
      rect('#0c0c0a88',x-w/2+3,84,w,74)
      rect('#d6c09c',x-w/2,80,w,71)
      rect('#514e45',x-w/2+4,84,w-8,63)
      rect('#baa585',x-w/2+4,85,w-8,35)
      for (let i = 0; i < 57; i++) {
        rect(random() < .5 ? '#211a1666' : '#a68a5966', x-w/2+5+random()*(w-19),
          111+random()*21, 2+random()*8, .5+random()*3)
      }
    }
  }
  const start = kind === 3 ? 173 : kind === 1 ? 100 : 88
  const length = kind === 3 ? 204 : kind === 1 ? 312 : 110
  for (const x of gallery ? [start, 312] : [start]) {
    pool(x + length/2,213,length*.73,13,'#0d0b0ae6')
    rect('#201b17', x,173,length,39)
    for (let j = 1; j < length; j += 4) rect('#ae794844',x+j,175,1.7,34)
    rect('#a0927f', x-3,170,length+6,4)
    rect('#ffda94', x+3,175,length-6,1.6)
    if (!gallery) {
      for (let j = x+23; j < x+length; j += 51) {
        rect('#140f0b', j,39,1.4,65)
        pool(j,110,30,34,'#ffbf60cc')
        rect('#211813',j-10,101,20,9)
        rect('#ffe8aa',j-9,110,18,3)
      }
    }
  }
  g.restore()
}

// Each district renders its walls as indexed quads. Chamfers change the normal
// at the corners so the reflection sweeps past the car through a turn.
export class Panels {
  private positions: number[] = []
  private uvs: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private fascia = 0

  panel(p: T.Vector3, yaw: number, w: number, h: number, style: number, row: number, tint = 0xffffff) {
    if (row === 1 && w > 16) {
      const dx = Math.cos(yaw) * w / 4, dz = -Math.sin(yaw) * w / 4
      const other = (style + 1 + Math.floor(Math.abs(p.x + p.z)) % 3) % 4
      this.panel(new T.Vector3(p.x-dx,p.y,p.z-dz),yaw,w/2,h,style,row,tint)
      this.panel(new T.Vector3(p.x+dx,p.y,p.z+dz),yaw,w/2,h,other,row,tint)
      return
    }
    const i = this.positions.length / 3
    const dx = Math.cos(yaw) * w / 2, dz = -Math.sin(yaw) * w / 2
    const y = p.y - h / 2
    this.positions.push(p.x-dx,y,p.z-dz, p.x+dx,y,p.z+dz, p.x+dx,y+h,p.z+dz, p.x-dx,y+h,p.z-dz)
    const sign = row === 2 ? 1792 + 44 * (this.fascia++ % 2) : 0
    const floors = Math.min(32, Math.max(1, Math.round(h / 3.65)))
    const offset = row ? 0 : Math.floor(Math.abs(p.x * .37 + p.z * .67)) % Math.min(33 - floors, 7)
    const bottom = [1536 - 48 * offset,1792,sign+44,2048][row]
    const top = row ? [0,1536,sign,1880][row] : bottom - 48 * floors
    const cols = style === 2 ? 16 : 12
    const bays = row ? cols : Math.min(cols, Math.max(1, Math.round(w * cols / 31)))
    const start = row ? 0 : Math.floor(Math.abs(p.x + p.z)) % (cols - bays + 1)
    const left = (512 * style + 3 + 512 * start / cols) / 2048
    const right = left + (512 * bays / cols - 6) / 2048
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
