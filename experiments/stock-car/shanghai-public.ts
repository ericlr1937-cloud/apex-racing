import * as T from 'three'
import { stamp } from './track'
import { elapsed } from './weather'
import { crowdMaterial, crowdSection, type Fan } from './shanghai-crowd'

// Keep visual variations independent of the circuit's site placement seed.
function noise(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

// Each row can mix 56 five-seat groups. Keep the 10 original slots per
// atlas cell so that an empty seat stays empty when its solid version appears.
const kit = ['#bc3033', '#d96c2b', '#264573', '#96262a', '#316068', '#34496a', '#ba7136']
const neutral = ['#252938', '#d8d4c9', '#58657b', '#282d39', '#a69e94', '#7b706b', '#ede7db', '#495060', '#393540']
const skinTones = ['#bc805f', '#a36950', '#dc9f78', '#905c46', '#eabb94']
const hairTones = ['#241d22', '#352523', '#67483b', '#221e23']
function supporters() {
  const rand = noise(1813)
  const seats: (Fan | undefined)[][] = Array.from({ length: 28 }, () => [])
  const pick = (list: string[]) => list[Math.floor(rand() * list.length)]
  const map = stamp(1920, 448, (g) => {
    const dot = (x: number, y: number, w: number, h: number, color: string) => {
      g.fillStyle = color
      g.beginPath()
      g.ellipse(x, y, w, h, 0, 0, 2 * Math.PI)
      g.fill()
    }
    const line = (x: number, y: number, u: number, v: number, w: number, color: string) => {
      g.lineWidth = w
      g.strokeStyle = color
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(u, v)
      g.stroke()
    }
    g.lineCap = 'round'
    for (let i = 0; i < 32; i++) {
      g.save()
      g.translate(240 * (i % 8), 112 * Math.floor(i / 8))
      if (i >= 28) {
        g.fillStyle = ['#c42923', '#dc7021', '#235d8d', '#ffffff'][i - 28]
        g.fillRect(0, 0, 240, 112)
        if (i < 31) {
          g.fillStyle = '#fff4d6'
          g.fillRect(0, 83, 240, 10)
          for (let k = 0; k < 3; k++) line(86 + k * 28, 65, 110 + k * 28, 26, 10, '#fff4d6')
          for (let x = 0; x < 240; x++) {
            g.fillStyle = 'rgba(21,22,41,' + (0.18 - 0.17 * Math.cos(x / 17)) + ')'
            g.fillRect(x, 0, 1, 112)
          }
        }
        g.restore()
        continue
      }
      const team = kit[i % kit.length]
      const packed = i < 21
      for (let j = 0; j < 10; j++) {
        const x = 16.5 + 23 * j
        line(x, 75, x, 91, 16, i % 2 ? '#4d323a' : '#2d4052')
        if (rand() < (packed ? 0.04 : 0.21)) continue
        const standing = rand() < (i < 7 ? 0.65 : packed ? 0.33 : 0.15)
        const height = 0.92 + rand() * 0.15
        const y = 104 - (standing ? 72 : 54) * height
        const skin = pick(skinTones)
        const shirt = rand() < (i < 7 ? 0.54 : 0.24) ? team : rand() < 0.13 ? pick(kit) : pick(neutral)
        const cap = rand() < 0.34
        const hair = cap ? pick([team, '#e3decf', '#222131']) : pick(hairTones)
        const cheer = rand(), trim = rand()
        const head = x + rand() * 3 - 1.5
        seats[i][j] = { offset: (j + 0.5) / 10, standing, shirt, skin, cap, hair, cheer, height, trim }
        const pants = pick(['#262c3b', '#3d4759', '#434550', '#594e49'])
        for (const dir of [-1, 1]) {
          const knee = x + dir * (standing ? 3.8 : 5.2)
          const foot = x + dir * (3 + rand() * 2)
          line(x + dir * 3.1, y + 29, knee, 82, 6.4, pants)
          line(knee, 82, foot, 100, 5.4, pants)
          line(foot, 101, foot + dir * 1.8, 101, 4, '#767777')
          if (!standing) dot(knee, 81, 3.4, 2.2, '#97a3b539')
        }
        // Tapered waist, shirt folds, sleeve piping, team scarves and passes.
        line(x, y + 13, x, y + 25, 13.7, shirt)
        line(x - 4.7, y + 28, x + 4.7, y + 28, 4.8, shirt)
        line(x - 5.2, y + 14, x - 4, y + 28, 3.8, '#1118276b')
        line(x - 4, y + 25, x + 3, y + 27, 1.6, '#11182747')
        line(x - 4, y + 8, x + 4, y + 8, 1.2, '#fff0bf80')
        if (trim < 0.18) {
          line(x - 3, y + 7, x + 4, y + 9, 3.2, team)
          line(x + 2, y + 8, x + 4, y + 23, 3.2, team)
          line(x + 2, y + 20, x + 5, y + 20, 1.4, '#f4debd')
        } else if (trim < 0.39) {
          line(x - 5, y + 14, x + 4, y + 15, 2, '#fff5dfbc')
        } else if (trim < 0.55) {
          for (const dir of [-1, 1]) line(x + dir * 3, y + 9, x, y + 19, 0.9, '#beb5a8')
          g.fillStyle = '#dbd6c6'
          g.fillRect(x - 1.6, y + 19, 3.2, 4.5)
        }
        for (const dir of [-1, 1]) {
          const up = cheer < 0.065 || (cheer < 0.24 && dir === (cheer < 0.15 ? 1 : -1))
          const elbow = x + dir * (7.4 + rand() * 1.4)
          const hand = up ? elbow - dir * rand() * 4 : x + dir * (cheer < 0.46 ? 1.8 : 4.8)
          const ey = y + (up ? 1 : 21)
          const hy = up ? y - 10 - rand() * 7 : y + (cheer < 0.46 ? 16 : 28)
          line(elbow, ey, hand, hy, 3.2, skin)
          dot(hand, hy, 1.8, 2.2, skin)
          line(x + dir * 4, y + 10, elbow, ey, 4.7, shirt)
          line(elbow, ey, hand, hy, 1.8, '#30263744')
        }
        dot(head, y + 3, 4, 5.9, '#21182575')
        dot(head, y, 3.45, 5.1, skin)
        line(head - 2, y - 1, head - 1, y + 3, 2.4, '#4c2d2466')
        dot(head, y - 3, 3.95, 3, hair)
        if (cap) line(head - 3, y - 2, head + 5, y - 1.5, 2, hair)
        else if (rand() < 0.31) line(head - 2, y, head + 2, y, 1.6, '#24202a')
        dot(head + 1, y - 5, 2.4, 0.65, '#fff2c260')
      }
      const shade = g.createLinearGradient(0, 38, 0, 105)
      shade.addColorStop(0, '#18203100')
      shade.addColorStop(0.57, '#131f3240')
      shade.addColorStop(1, '#101623b8')
      g.globalCompositeOperation = 'source-atop'
      g.fillStyle = shade
      g.fillRect(0, 0, 240, 112)
      g.restore()
    }
  })
  map.anisotropy = 4
  return { map, seats }
}

// Share a single atlas, material and draw per stand. Only the front sectors
// inside the camera range are replaced by individually posed solid figures.
export function terraces() {
  const rand = noise(783)
  const { map, seats } = supporters()
  const solid = crowdMaterial()
  const material = new T.MeshBasicMaterial({
    map, vertexColors: true, side: T.DoubleSide, alphaTest: 0.32,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.raceTime = elapsed
    shader.vertexShader = 'uniform float raceTime; attribute float flutter; attribute vec2 posture;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       if (flutter < 0.0) {
         transformed = vec3(0.);
       } else if (flutter > 0.0) {
         float wave = sin(raceTime * 4.5 + position.z * 3.7);
         transformed.x += flutter * 0.18 * wave;
         transformed.y += flutter * 0.08 * wave;
       } else if (posture.x != 0.) {
         // Turn part-way towards the camera at oblique trackside angles.
         // The centre of each seat stays fixed, even in an overhead shot.
         float sideView = modelViewMatrix[2].z;
         transformed.x -= posture.x * .65 * sideView;
         transformed.z -= posture.x * .24 * sideView * sideView;
         if (posture.y > 0.) {
           float t = raceTime * (2.3 + 2. * posture.y) + posture.y * 19.;
           transformed.z += .063 * sin(t);
           transformed.y -= .033 * (1. + cos(t));
         }
       }`,
    )
  }
  // Reuse an entire immutable 16 m foreground only on separate straights
  // with identical treads. Visibility, flags and seat masks remain local.
  type Layout = { groups: number[]; geometry: T.BufferGeometry }
  const stands = new Map<string, Layout[]>()
  let seed = 12287
  return (length: number, depth: number, rise: number, foreground = true) => {
    const vertices: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
    const flutter: number[] = [], posture: number[] = []
    const key = depth + '/' + rise
    const layouts = stands.get(key) ?? []
    const offset = Math.floor(rand() * layouts.length)
    const sectors = Array.from({ length: foreground ? length / 16 : 0 }, (_, i) => {
      const reuse = length > 64 && layouts.length >= length / 16 ? layouts[(i + offset) % layouts.length] : undefined
      return {
        centre: length / 2 - 16 * i - 8,
        reuse, people: reuse ? undefined : crowdSection(++seed),
        groups: [] as number[], strips: [] as number[],
      }
    })
    function panel(tile: number, x: number, y: number, z: number, dx: number, dz: number, height: number,
      shade: number, from = 0, to = 1, flag = false, portrait = false, sway = 0) {
      const n = vertices.length / 3
      vertices.push(x,y,z, x+dx,y,z+dz, x,y+height,z, x+dx,y+height,z+dz)
      const u = (t: number) => (240 * (tile % 8) + 5 + t * 230) * 65535 / 1920
      const top = 1 - (112 * Math.floor(tile / 8) + 6) / 448
      const bottom = top - 98 / 448
      uv.push(u(from), bottom * 65535, u(to), bottom * 65535, u(from), top * 65535, u(to), top * 65535)
      const value = shade * 255
      for (let k = 0; k < 4; k++) colors.push(value, value * .97, value * .96)
      const a = flag ? from * 127 : 0, b = flag ? to * 127 : 0
      flutter.push(a, b, a, b)
      const edge = portrait ? -dz * 63.5 : 0
      posture.push(edge, 0, -edge, 0, edge, sway * 127, -edge, sway * 127)
      indices.push(n, n+1, n+2, n+2, n+1, n+3)
    }
    const rows = Math.round(depth / 0.86)
    const step = depth / rows, lift = rise / rows
    const aisle = depth < 10 ? 1.38 : 0.88
    const pitch = (8 - aisle) / 10
    const club = () => Math.floor(rand() * kit.length)
    const teams = Array.from({ length: length / 8 }, club)
    const across = length / 4
    const groups = new Uint8Array(rows * across)
    // Keep local supporter colours without putting the same five people
    // beside one another or in successive rows. Each club has eight variants.
    function chooseGroup(team: number, at: number) {
      let variant = Math.floor(rand() * 8)
      for (;;) {
        const id = 2 * (team + kit.length * Math.floor(variant / 2)) + variant % 2
        if (id !== groups[at - 1] && id !== groups[at - across] && id !== groups[at - 2 * across] &&
            id !== groups[at - 3 * across] && id !== groups[at - 4 * across]) return id
        variant = (variant + 3) % 8
      }
    }
    for (let r = 0; r < rows; r++) {
      const x = -(r + 0.5) * step
      const y = (r + 1) * lift
      const light = 0.8 - 0.46 * (r / rows) ** 1.55
      // The opening crane travels parallel to the main stand. Turn individual
      // fans along the track and the gallery edge, group distant banks in fives.
      const portrait = depth < 10 || r < (foreground ? 5 : 11)
      for (let z = length / 2; z > -length / 2; z -= 16) {
        const bay = (length / 2 - z) / 16
        const sector = r < 3 ? sectors[bay] : undefined
        panel(31, x + step / 2 + 0.01, y - lift, z - 8 + aisle, 0, -2 * aisle, lift - 0.066, 0.18 * light)
        if (sector) sector.strips.push(flutter.length)
        for (let block = 0; block < 4; block++) {
          const side = block < 2 ? 0 : 1
          const start = z - side * (8 + aisle) - (block % 2) * 5 * pitch
          const team = rand() < 0.65 ? teams[bay * 2 + side] : club()
          const at = r * across + bay * 4 + block
          const group = sector?.reuse?.groups[r * 4 + block] ?? chooseGroup(team, at)
          groups[at] = group
          sector?.groups.push(group)
          const tile = Math.floor(group / 2), first = (group % 2) * 5
          const shade = light * (0.83 + 0.11 * Math.sin(start / 9 + r * 0.35) + rand() * 0.1)
          if (!portrait) {
            panel(tile, x + rand() * 0.17 - 0.085, y, start, 0, -5 * pitch, 2.21, shade, first / 10, (first + 5) / 10)
            continue
          }
          for (let j = 0; j < 5; j++) {
            // The five-slot permutation stays identical on shared foregrounds.
            const slot = first + (j * (1 + r % 4) + r + block) % 5
            const fan = seats[tile][slot]
            if (sector?.people && fan)
              sector.people.seat(fan, -step * (r + 0.73), y, start - sector.centre - (j + 0.5) * pitch)
            const sway = fan && fan.cheer < 0.24 ? rand() : 0
            panel(tile, x + rand() * 0.29 - 0.145, y, start - j * pitch, 0, -pitch,
              2.21, shade * (0.88 + rand() * 0.22), slot / 10, (slot + 1) / 10, false, true, sway)
          }
        }
        if (r < rows - 3 && rand() < 0.072) {
          const at = z - 1 - rand() * 4
          const h = 2.5 + rand() * 0.66
          const tile = 28 + Math.floor(rand() * 3)
          panel(31, x + 0.16, y + 1, at, 0.028, -0.04, h - 1, 0.58)
          for (let k = 0; k < 6; k++)
            panel(tile, x + 0.16 + k * 0.11, y + h - 0.92, at - k * 0.26, 0.11, -0.26, 0.92, light, k / 6, (k + 1) / 6, true)
        }
      }
    }
    for (let z = length / 2; z > -length / 2; z -= 16)
      if (rand() < 0.71) panel(28 + Math.floor(rand() * 3), 0.29, -0.23, z - 1 - rand() * 3, 0, -3.25, 1.58, 0.85)
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setAttribute('uv', new T.Uint16BufferAttribute(uv, 2, true))
    geo.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true))
    geo.setAttribute('posture', new T.Int8BufferAttribute(posture, 2, true))
    const masks = new T.Int8BufferAttribute(flutter, 1, true)
    geo.setAttribute('flutter', masks)
    geo.setIndex(indices)
    const mesh = new T.Mesh(geo, material)
    mesh.name = 'Spectators'
    const front = sectors.map(({ centre, people, strips, groups, reuse }) => {
      const group = people ? people.build(solid) : new T.Mesh(reuse!.geometry, solid)
      if (!reuse) layouts.push({ groups, geometry: group.geometry })
      group.name = 'Front row spectators'
      group.visible = false
      group.position.z = centre
      mesh.add(group)
      return {
        group,
        show(near: boolean) {
          if (near === group.visible) return
          group.visible = near
          // Twenty four-vertex portraits per row, excluding risers and flags.
          for (const start of strips) {
            masks.array.fill(near ? -127 : 0, start, start + 80)
            masks.addUpdateRange(start, 80)
          }
          masks.needsUpdate = true
        },
      }
    })
    if (layouts.length) stands.set(key, layouts)
    return Object.assign(mesh, { front })
  }
}

// Rebuild each crown from offset forks of the local transparent source. The
// standalone edition has no park image, so it uses the same branching skeleton
// with clusters of small leaves instead.
export function treeMap(shape: number, crown?: HTMLImageElement) {
  const rand = noise(643 + shape * 913)
  return stamp(512, 512, (g) => {
    const fork = (x: number, y: number, w: number) => {
      g.lineCap = 'round'
      g.strokeStyle = '#473932'
      g.lineWidth = w
      g.beginPath()
      g.moveTo(256, 510)
      g.quadraticCurveTo(254, 367, x, y)
      g.stroke()
      g.lineWidth = w * 0.34
      g.strokeStyle = '#977958'
      g.stroke()
    }
    fork(258, 202, 15)
    for (const side of [-1, 1]) fork(256 + side * (49 + rand() * 31), 221 + rand() * 94, 7)
    if (crown) {
      // The source flares into exposed roots below v=.9. Only the main stem
      // reaches the ground. Crop secondary branches above their bare trunks.
      for (const [side, width, h, foot] of [
        [1, 376, 550, 556], [-1, 313, 453, 477], [1, 304, 340, 420],
      ]) {
        g.save()
        g.translate(256, foot)
        g.scale(side, 1)
        g.rotate(shape === 0 ? 0.05 : shape === 1 ? -0.09 : -0.18)
        g.filter = side < 0 ? 'saturate(49%) brightness(83%)' : 'saturate(51%) brightness(98%)'
        const fraction = foot === 556 ? 0.93 : 0.65
        g.drawImage(crown, 0, 0, crown.naturalWidth, crown.naturalHeight * fraction,
          -0.647 * width, -h, width, h * fraction)
        g.restore()
      }
    } else {
      const greens = ['#2a3f33', '#475b39', '#657e43', '#849945', '#acb15c']
      for (let i = 0; i < 94; i++) {
        const y = 360 - 307 * rand(), x = 256 + (rand() - 0.5) * (285 + 39 * shape) * Math.sin(y / 131)
        for (let j = 0; j < 94; j++) {
          const a = rand() * 2 * Math.PI, r = rand() * 47
          const dy = r * Math.cos(a)
          g.fillStyle = greens[Math.max(0, Math.min(4, Math.floor(3.5 + rand() - y / 130 - dy / 24)))]
          g.fillRect(x + Math.sin(a) * r, y + dy, 3 + rand() * 8, 3 + rand() * 6)
        }
      }
    }
    g.globalCompositeOperation = 'source-atop'
    const light = g.createLinearGradient(130, 0, 258, 408)
    light.addColorStop(0, '#ffd48548')
    light.addColorStop(0.4, '#c8bd6d0c')
    light.addColorStop(1, '#202c3866')
    g.fillStyle = light
    g.fillRect(0, 0, 512, 512)
  })
}
