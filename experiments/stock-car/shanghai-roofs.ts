import { stamp } from './track'
import { detail } from './surfaces'

// A separate repeatable random stream keeps the positions of the park trees
// independent of the number of rivets, window panes and other painted details.
function noise() {
  let state = 217
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}

export function lightRoof(pit: boolean, mask?: HTMLCanvasElement) {
  const random = noise()
  const w = pit ? 26.8 : 45
  const h = pit ? 32 : 32.6
  return stamp(512, 512, (g) => {
    g.scale(512 / w, 512 / h)
    const rect = (x: number, y: number, width: number, length: number, color: string) => {
      g.fillStyle = color
      g.fillRect(x, y, width, length)
    }
    // Rolled zinc sheets, standing seams and transverse expansion joints.
    rect(0, 0, w, h, pit ? '#b6b9b6' : '#d5d6d2')
    const n = pit ? 40 : 60
    for (let i = 0; i < n; i++) {
      const x = (i * w) / n
      rect(x, 0, w / n, h, 'rgba(50,63,71,' + 0.13 * random() + ')')
      rect(x, 0, 0.086, h, '#37414b85')
      rect(x + 0.087, 0, 0.055, h, '#fffefaaf')
      for (let j = 0; j < 8; j++)
        rect(x + 0.02, j * 4 + 0.3, 0.19, 0.08, '#414d5688')
    }
    for (const y of [0, h / 2]) {
      rect(0, y, w, 0.22, '#59626a')
      rect(0, y, w, 0.095, '#f2f1e8')
      for (let i = 0; i < 120; i++)
        rect(random() * w, y + 0.21, random() * 0.19, 0.2 + random() * 2.2, '#36352714')
    }
    for (const x of [0.13, w - 0.57]) {
      rect(x, 0, 0.44, h, '#44515b')
      rect(x, 0, 0.1, h, '#e9e8e4')
      for (let y = 1; y < h; y += 4) rect(x, y, 0.42, 0.44, '#18232b')
    }
    if (pit) {
      // Wet lines under the cable routes and contact shadows at the exact
      // footprint of each plant deck and clerestory, including distant LOD.
      rect(7.64, 0, 1.73, h, '#55616a')
      rect(15.57, 0, 1.84, h, '#43505c99')
      for (const x of [7.8, 9.16])
        for (let y = 0; y < h; y += 2) rect(x, y, 0.095, 1.6, '#edd191')
      for (let y = 0; y < h; y += 0.31) rect(7.95, y, 1.02, 0.073, '#b6c1c4')
      g.shadowColor = '#111d2bd9'
      g.shadowOffsetX = 4
      g.shadowOffsetY = 9
      g.shadowBlur = 8
      rect(9.4, 12.25, 5.8, 7.5, '#36424b')
      rect(2.15, 3.2, 3.3, 25.6, '#3d4852')
      g.shadowColor = 'transparent'
      // Soft, local occlusion below the intake and the tall ventilation pipes.
      g.fillStyle = '#1a242f58'
      g.beginPath()
      g.moveTo(9.4, 12.26)
      g.lineTo(12.38, 12.26)
      g.lineTo(14.25, 21.92)
      g.lineTo(11.12, 21.92)
      g.fill()
      rect(2.6, 28.67, 3.06, 0.72, '#2c333952')
      for (const y of [8, 24]) {
        rect(15.4, y, 4.98, 0.95, '#626a6c')
        rect(19.4, y - 0.21, 1.2, 1.45, '#39434a')
        rect(19.5, y - 0.12, 1, 1.17, '#d7d6ce')
      }
    } else {
      for (const x of [9, 34]) {
        for (const [r, color] of [[2.52, '#889196'], [2.31, '#f3f3ed'], [2.13, '#293a44'], [1.82, '#485e68']] as const) {
          g.fillStyle = color
          g.beginPath()
          g.arc(x, h / 2, r, 0, 2 * Math.PI)
          g.fill()
        }
        rect(x - 2, h / 2 - 0.055, 4, 0.11, '#9dabb1')
        rect(x - 0.055, h / 2 - 2, 0.11, 4, '#9dabb1')
      }
    }
    g.resetTransform()
    detail(g, mask, 512, 512, 256, 0.29)
  })
}

// One facade for each height family. The corner piers, balcony stacks and
// roofline are geometry. Glazing and most floor divisions cost no triangles.
export function towerGlass(floors: number, facade?: HTMLImageElement) {
  const random = noise()
  return stamp(256, 384, (g) => {
    g.fillStyle = '#b1b2ac'
    g.fillRect(0, 0, 256, 384)
    const dy = 384 / floors
    if (facade && floors !== 11) {
      // 16 bays by 12 floors in the source. Keep floor height consistent with
      // the 3D roof lines and avoid projecting an image over every tower.
      const tileHeight = 12 * dy
      for (let y=0; y<384; y+=tileHeight) g.drawImage(facade,0,y,256,tileHeight)
      const sky = g.createLinearGradient(0,0,0,384)
      sky.addColorStop(0,'#91b9d273')
      sky.addColorStop(.44,'#9dc8d636')
      sky.addColorStop(.86,'#151c301e')
      sky.addColorStop(1,'#121822aa')
      g.fillStyle = sky
      g.fillRect(0,0,256,384)
      for(let i=0; i<floors; i++) for(let j=0; j<16; j++) {
        const shade = random()
        if (shade<.58) continue
        g.fillStyle=shade>.979?'#ffdba7ad':shade>.71?'#e0e4e23a':'#181e235d'
        g.fillRect(16*j+3,i*dy+dy*.09,8,dy*(.25+.47*random()))
      }
      return
    }
    for (let i = 0; i < floors; i++) {
      const y = i * dy
      g.fillStyle = '#626865'
      g.fillRect(0, y, 256, 1.7)
      g.fillStyle = '#e6e4db'
      g.fillRect(0, y + dy - 2, 256, 2)
      for (let j = 0; j < 8; j++) {
        const x = 4 + j * 32
        g.fillStyle = '#485054'
        g.fillRect(x, y + 2, 25, dy * 0.68)
        const reflection = random()
        g.fillStyle = reflection < 0.05 ? '#d5bf99' : reflection < 0.4 ? '#566978' : '#83939b'
        g.fillRect(x + 1, y + 4, 23, dy * 0.56)
        if (random() > 0.76) {
          g.fillStyle = '#b7baba'
          g.fillRect(x + 1, y + 4, 23, random() * dy * 0.52)
        }
        g.fillStyle = '#bec6c6'
        g.fillRect(x + 14, y + 2, 1.5, dy * 0.64)
      }
    }
    for (const x of [0, 64, 192, 256]) {
      g.fillStyle = '#d1d0cb'
      g.fillRect(x - 4, 0, 8, 384)
      g.fillStyle = '#5b6468'
      g.fillRect(x + 4, 0, 2, 384)
    }
  })
}
