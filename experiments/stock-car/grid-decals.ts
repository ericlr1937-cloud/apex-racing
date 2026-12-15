import * as T from 'three'
import { stamp } from './track'
import panels from './field-panels.json'

// Hand-set lettering based on the 2025 launch and Shanghai photographs.
// Each projected surface occupies a cell of the same canvas as the numbers.
const lettering: Record<string, [string, string, string, string, string, string, string]> = {
  McLaren: ['OKX', 'Google', 'Mastercard', 'DP WORLD', 'Avenga', 'webex', 'FxPro'],
  Mercedes: ['PETRONAS', 'PETRONAS', 'INEOS', 'PETRONAS', 'AMG', 'IWC', 'SAP'],
  'Red Bull': ['ORACLE', 'Gate.io', 'Red Bull', 'Mobil 1', 'HONDA', 'Gate.io', 'ORACLE'],
  Ferrari: ['UniCredit', 'FERRARI', 'hp', 'UniCredit', 'RICHARD MILLE', 'Shell', 'hp'],
  'Racing Bulls': ['VISA', 'VISA', 'Racing Bulls', 'Cash App', 'HONDA', 'VISA', 'HUGO'],
  Williams: ['ATLASSIAN', 'WILLIAMS', 'Duracell', 'kraken', 'Gulf', 'WILLIAMS', 'Gulf'],
  Haas: ['MoneyGram', 'HAAS', 'HAAS', 'Haas', 'MoneyGram', 'HAAS', 'TOYOTA'],
  Sauber: ['KICK', 'KICK', 'Stake', 'KICK', 'Sauber', 'Stake', 'KICK'],
  'Aston Martin': ['aramco', 'aramco', 'Aston Martin', 'aramco', 'BOSS', 'Cognizant', 'JCB'],
  Alpine: ['BWT', 'ALPINE', 'BWT', 'BWT', 'Castrol', 'BWT', 'Renault'],
}
const white = '#f8fafc', black = '#0b1015'
export function gridDecals(number: number, team: string) {
  const [side, wing, engine, front, cockpit, nose, tip] = lettering[team]
  const papaya = team === 'McLaren'
  const light = papaya || ['Racing Bulls', 'Haas', 'Sauber'].includes(team)
  const ink = light ? black : white
  const map = stamp(panels.size[0], panels.size[1], (g) => {
    type Cell = Exclude<keyof typeof panels, 'size'>
    function draw(cell: Cell, render: (w: number, h: number) => void) {
      const [x, y, w, h] = panels[cell]
      g.save()
      g.translate(x, y)
      g.beginPath()
      g.rect(2, 2, w - 4, h - 4)
      g.clip()
      render(w, h)
      g.restore()
    }
    function word(str: string, x: number, y: number, w: number, size: number,
      color: string, italic = false, outline = 0) {
      g.font = (italic ? 'italic ' : '') + '900 ' + size + 'px Arial, sans-serif'
      g.fillStyle = color
      if (outline) {
        g.strokeStyle = color === black ? white : black
        g.lineWidth = outline
        g.strokeText(str, x, y, w)
      }
      g.fillText(str, x, y, w)
    }
    function disc(x: number, y: number, r: number, color: string) {
      g.fillStyle = color
      g.beginPath()
      g.arc(x, y, r, 0, 2 * Math.PI)
      g.fill()
    }
    g.lineJoin = 'round'
    g.textAlign = 'center'
    draw('number', (w, h) => {
      word(String(number), w / 2 - 2, h - 12, w - 23, 105, white, true, 10)
    })
    draw('nose', (w) => {
      word(nose, w / 2, 29, w - 12, 31, ink, false, light ? 0 : 2)
      word(tip, w / 2, 66, w - 22, 36, ink, true, light ? 0 : 2)
      if (papaya) {
        g.fillStyle = '#ffce08'
        g.fillRect(9, 80, 118, 22)
        word('DEWALT', w / 2, 98, 104, 19, black)
        word('McLaren', w / 2, 133, w - 14, 29, black, true)
      } else {
        word(team, w / 2, 111, w - 13, 26, ink, true, 2)
      }
    })
    draw('front', (w) => word(front, w / 2, 26, w - 20, 30, ink, false, 2))
    draw('cockpit', (w) => word(cockpit, w / 2, 27, w - 16, 31, ink))
    draw('wing', (w) => {
      word(wing, w / 2, 41, w - 19, 48, papaya ? white : ink, false, 3)
    })
    draw('side', (w) => {
      if (papaya) {
        // Light lettering over the exposed carbon of the intake.
        g.fillStyle = white
        const glyphs = ['111101111', '101110101', '101010101']
        glyphs.forEach((bits, i) => {
          for (let j = 0; j < 9; j++) {
            if (bits[j] === '1') g.fillRect(11 + 49 * i + (j % 3) * 14, 12 + Math.floor(j / 3) * 15, 14, 15)
          }
        })
        word('DP', 201, 35, 64, 32, white, true)
        word('WORLD', 201, 55, 70, 17, white)
      } else {
        word(side, w / 2, 55, w - 16, 54, white, team === 'Mercedes' || team === 'Haas', 4)
      }
    })
    draw('engine', (w) => {
      if (papaya) {
        disc(63, 31, 26, '#e4141c')
        disc(94, 31, 26, '#ffb30e')
        word('Mastercard', 178, 39, 121, 22, black)
      } else if (team === 'Ferrari') {
        disc(66, 32, 30, '#0878bf')
        word(engine, 64, 44, 50, 42, white, true)
        word('Shell', 162, 46, 105, 45, '#be1021', true, 3)
      } else if (team === 'Red Bull') {
        disc(124, 33, 30, '#f7bb0b')
        word(engine, w / 2, 50, 229, 52, '#e40e2b', true, 4)
      } else {
        word(engine, w / 2, 48, w - 18, 47, team === 'Mercedes' ? '#8d1028' : ink, true, 3)
      }
    })
  })
  return new T.MeshStandardMaterial({
    map, side: T.DoubleSide, alphaTest: 0.32, roughness: 0.36, polygonOffset: true,
    polygonOffsetFactor: -0.45, polygonOffsetUnits: -1,
  })
}
