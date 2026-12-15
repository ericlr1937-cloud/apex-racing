import * as T from 'three'
import { course, finish, lap } from './race'
import { point, stamp } from './track'
import { suiteGlass, workshops } from './shanghai-details'
import { detail, type Surfaces } from './surfaces'
import { elapsed } from './weather'

export type Venue = {
  title: string
  base: string
  accent: string
  kerb: string
  stripe?: string
  runoff: number
  lawn: string
  landscape: 'park' | 'airfield' | 'forest' | 'dry' | 'alpine' | 'stadium'
  relief: number
  spacing: number
  entries: number[]
}

// Distances to selected corner entries in simulation metres. The signs and
// lock-up marks share these references. Scenery is original, not survey data.
export const venues: Record<string, Venue | undefined> = {
  austin: {
    title: 'AUSTIN',
    base: '#172e52',
    accent: '#e6392d',
    kerb: '#ca3c38',
    runoff: 0x2264ab,
    lawn: '#9e965c',
    landscape: 'airfield',
    relief: 58,
    spacing: 21,
    entries: [742, 1790, 2250, 2660, 3850, 4100, 4380, 5130],
  },
  saopaulo: {
    title: 'INTERLAGOS',
    base: '#0b503d',
    accent: '#e7cf19',
    kerb: '#198e54',
    runoff: 0x2d8969,
    lawn: '#64833e',
    landscape: 'stadium',
    relief: 76,
    spacing: 12,
    entries: [454, 1500, 2110, 2410, 2810, 3340],
  },
  melbourne: {
    title: 'MELBOURNE',
    base: '#103e56',
    accent: '#38c298',
    kerb: '#24764b',
    runoff: 0x258573,
    lawn: '#788445',
    landscape: 'park',
    relief: 18,
    spacing: 8,
    entries: [452, 1180, 1540, 1970, 2640, 3430, 4250, 4760],
  },
  sakhir: {
    title: 'SAKHIR',
    base: '#8a2433',
    accent: '#efba72',
    kerb: '#bb2325',
    runoff: 0xb09a7d,
    lawn: '#bd9b72',
    landscape: 'dry',
    relief: 57,
    spacing: 105,
    entries: [810, 1590, 2350, 2810, 3510, 4220, 5010],
  },
  sepang: {
    title: 'SEPANG',
    base: '#204241',
    accent: '#fbcb27',
    kerb: '#ba2521',
    runoff: 0x288268,
    lawn: '#637b39',
    landscape: 'park',
    relief: 43,
    spacing: 6,
    entries: [710, 1680, 2660, 3230, 3600, 4320, 5210],
  },
  mexicocity: {
    title: 'MEXICO CITY',
    base: '#144a42',
    accent: '#ed4232',
    kerb: '#b12b21',
    runoff: 0x348576,
    lawn: '#918b4a',
    landscape: 'stadium',
    relief: 95,
    spacing: 17,
    entries: [1050, 1900, 2460, 2850, 3500, 3730, 3890],
  },
  ims: {
    title: 'INDIANAPOLIS',
    base: '#223059',
    accent: '#df253d',
    kerb: '#bebbb9',
    runoff: 0x777a76,
    lawn: '#748149',
    landscape: 'stadium',
    relief: 11,
    spacing: 25,
    entries: [465, 1060, 2470, 3075],
  },
  monza: {
    title: 'MONZA',
    base: '#154f3d',
    accent: '#d4232a',
    kerb: '#c41d20',
    runoff: 0x177349,
    lawn: '#808548',
    landscape: 'park',
    relief: 27,
    spacing: 7,
    entries: [1050, 2250, 2980, 4060, 5220],
  },
  silverstone: {
    title: 'SILVERSTONE',
    base: '#163062',
    accent: '#db2851',
    kerb: '#262935',
    runoff: 0x387aa9,
    lawn: '#8e935c',
    landscape: 'airfield',
    relief: 14,
    spacing: 30,
    entries: [505, 990, 2010, 2640, 3800, 5590],
  },
  spa: {
    title: 'SPA',
    base: '#25252a',
    accent: '#f4c721',
    kerb: '#b72b31',
    stripe: '#f4c521',
    runoff: 0x4a806d,
    lawn: '#536943',
    landscape: 'forest',
    relief: 127,
    spacing: 5.5,
    entries: [486, 2520, 3095, 3970, 5030, 6850],
  },
  catalunya: {
    title: 'CATALUNYA',
    base: '#9c2418',
    accent: '#ffb92a',
    kerb: '#b72e20',
    runoff: 0x347d78,
    lawn: '#b29860',
    landscape: 'dry',
    relief: 62,
    spacing: 16,
    entries: [915, 1790, 2240, 2640, 3600, 4110],
  },
  spielberg: {
    title: 'SPIELBERG',
    base: '#862635',
    accent: '#faf6df',
    kerb: '#cb312e',
    runoff: 0x578a40,
    lawn: '#799d55',
    landscape: 'alpine',
    relief: 194,
    spacing: 10,
    entries: [553, 1500, 2310, 2770, 3130, 3880],
  },
  hockenheim: {
    title: 'HOCKENHEIM',
    base: '#124892',
    accent: '#29b8e8',
    kerb: '#2268ab',
    runoff: 0x5081bb,
    lawn: '#8a894c',
    landscape: 'stadium',
    relief: 21,
    spacing: 9,
    entries: [379, 935, 2210, 2920, 3520, 3880],
  },
}

// A single cutout for a row of fans. The steps, aisle rails and gaps between
// rows supply the depth when the camera looks along the straight.
function spectatorRow() {
  let seed = 2077
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (palette: string[]) => palette[Math.floor(rand() * palette.length)]
  const shirts = ['#db202b', '#fd3436', '#a71328', '#e13229', '#152740', '#e7e6dc', '#164c39', '#ffc65c']
  const faces = ['#e7b88e', '#b97a57', '#c58d6a', '#784c38', '#eca779']
  return stamp(1536, 128, (g) => {
    g.lineCap = 'round'
    for (let i = 0; i < 48; i++) {
      const x = i * 32 + 16 + (rand() - 0.5) * 5
      const y = (rand() < 0.29 ? 44 : 63) + (rand() - 0.5) * 13
      g.fillStyle = '#28384a'
      g.beginPath()
      g.roundRect(x - 14, 92, 28, 36, 6)
      g.fill()
      if (rand() < 0.08) continue
      const shirt = pick(shirts)
      const skin = pick(faces)
      const wave = rand()
      for (const side of [-1, 1]) {
        const raised = wave < 0.15 || (wave < 0.39 && side === 1)
        g.strokeStyle = skin
        g.lineWidth = 5
        g.beginPath()
        g.moveTo(x + side * 9, y + 16)
        g.lineTo(x + side * 16, y + (raised ? 5 : 33))
        g.lineTo(x + side * 14, y + (raised ? -13 : 40))
        g.stroke()
      }
      if (wave < 0.15) {
        for (const [k, c] of ['#107248', '#fff2dd', '#fa322c'].entries()) {
          g.fillStyle = c
          g.fillRect(x - 18 + k * 12, y - 17, 12, 7)
        }
      }
      g.fillStyle = '#192232'
      g.fillRect(x - 9, y + 35, 18, 56)
      g.fillStyle = shirt
      g.beginPath()
      g.roundRect(x - 12, y + 8, 24, 35, 7)
      g.fill()
      g.fillStyle = '#18121e55'
      g.fillRect(x + 5, y + 15, 7, 26)
      g.fillStyle = skin
      g.beginPath()
      g.ellipse(x, y + 3, 6, 8, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = rand() < 0.4 ? shirt : '#2a2526'
      g.beginPath()
      g.arc(x, y + 1, 7, Math.PI, Math.PI * 2)
      g.fill()
      if (rand() < 0.5) g.fillRect(x - 8, y, 16, 2)
      if (rand() < 0.3) {
        g.fillStyle = '#27252b'
        g.fillRect(x - 6, y + 2, 12, 3)
      }
    }
    const shade = g.createLinearGradient(0, 60, 0, 128)
    shade.addColorStop(0, '#191d2a00')
    shade.addColorStop(1, '#071222bd')
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = shade
    g.fillRect(0, 60, 1536, 68)
  })
}

export function buildVenue(scene: T.Scene, v: Venue, photos: Surfaces, crown?: HTMLImageElement) {
  const { grass, concrete } = photos
  const { landscape, base, accent } = v
  const pine = landscape === 'alpine' || landscape === 'forest'
  const dry = landscape === 'dry'
  let seed = v.entries[0] * 171
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const route = Array.from({ length: Math.ceil(lap / 3) }, (_, i) => point(i * 3, 0))
  const bounds = new T.Box3().setFromPoints(route)
  const centre = bounds.getCenter(new T.Vector3())
  const size = bounds.getSize(new T.Vector3()).addScalar(2000)
  const turf = stamp(256, 256, (g) => {
    g.fillStyle = v.lawn
    g.fillRect(0, 0, 256, 256)
    g.fillStyle = '#15271714'
    for (let i = 0; i < 256; i += 64) g.fillRect(i, 0, 32, 256)
    detail(g, grass, 256, 256, 128, dry ? 0.45 : 0.85)
    for (let i = 0; i < 8000; i++) {
      g.fillStyle = random() > 0.5 ? '#f0dc9670' : '#243a0052'
      g.fillRect(random() * 256, random() * 256, 1 + random(), random() * 4)
    }
  })
  turf.wrapS = turf.wrapT = T.RepeatWrapping
  turf.repeat.set(size.x / 36, size.z / 36)
  const ground = new T.Mesh(new T.PlaneGeometry(size.x, size.z), new T.MeshStandardMaterial({ map: turf }))
  ground.rotation.x = -Math.PI / 2
  ground.position.copy(centre).y = -0.055
  scene.add(ground)

  // Keep the road and all its visible neighbours flat. The distant slopes
  // start well beyond a whole grid cell, even at a switchback.
  const terrain = new T.PlaneGeometry(size.x, size.z, Math.ceil(size.x / 33), Math.ceil(size.z / 33))
  terrain.rotateX(-Math.PI / 2).translate(centre.x, -0.25, centre.z)
  const vertices = terrain.getAttribute('position')
  const colors = []
  const low = new T.Color(v.lawn)
  const high = new T.Color(pine ? 0x233835 : dry ? 0xb18b70 : 0x536445)
  const rock = new T.Color(landscape === 'alpine' ? 0xc6cecb : 0x53636b)
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getZ(i)
    let nearest = Infinity
    for (let j = 0; j < route.length; j += 8) {
      const q = route[j]
      nearest = Math.min(nearest, (x - q.x) ** 2 + (z - q.z) ** 2)
    }
    const slope = T.MathUtils.smoothstep(Math.sqrt(nearest), 145, 470)
    const ridge = 0.57 + 0.19 * Math.sin(x / 162 - z / 105) + 0.12 * Math.sin(x / 64 + z / 79)
    const elevation = slope * v.relief * (ridge + 0.18 * random())
    vertices.setY(i, elevation - 0.25)
    colors.push(
      ...low
        .clone()
        .lerp(high, Math.min(1, slope * 3))
        .lerp(rock, T.MathUtils.smoothstep(elevation, 91, 176))
        .multiplyScalar(0.65 + 0.3 * random())
        .toArray()
    )
  }
  terrain.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  terrain.computeVertexNormals()
  scene.add(new T.Mesh(terrain, new T.MeshLambertMaterial({ vertexColors: true })))

  const flush: Array<() => void> = []
  const plane = new T.PlaneGeometry()
  const box = new T.BoxGeometry()
  function batch(name: string, shape: T.BufferGeometry, surface: T.Material, cell = 0) {
    const tiles = new Map<string, { matrix: T.Matrix4; color: T.Color }[]>()
    flush.push(() => {
      for (const rows of tiles.values()) {
        const group = new T.InstancedMesh(shape, surface, rows.length)
        group.name = name
        if (v === venues.monza) {
          group.castShadow = name === 'Circuit structures' || name === 'Tree lines' || name === 'Circuit name'
          group.receiveShadow = surface instanceof T.MeshStandardMaterial
        }
        rows.forEach(({ matrix, color }, i) => {
          group.setMatrixAt(i, matrix)
          group.setColorAt(i, color)
        })
        group.computeBoundingSphere()
        scene.add(group)
      }
    })
    return (matrix: T.Matrix4, tint: T.ColorRepresentation) => {
      const [x, , z] = matrix.elements.slice(12)
      const key = cell ? Math.floor(x / cell) + ',' + Math.floor(z / cell) : ''
      let rows = tiles.get(key)
      if (!rows) tiles.set(key, (rows = []))
      rows.push({ matrix, color: new T.Color(tint) })
    }
  }
  const structure = new T.MeshStandardMaterial({ metalness: 0.18, roughness: 0.67 })
  if (v === venues.monza) {
    // Reuse the barrier's concrete relief. Only one map for all the instanced
    // beams, slabs and pillars, with a little grime at their joints.
    structure.map = stamp(512, 512, (g) => {
      g.fillStyle = '#dedfdc'
      g.fillRect(0, 0, 512, 512)
      detail(g, concrete, 512, 512, 256, 0.93)
      const rim = g.createLinearGradient(0, 0, 0, 512)
      rim.addColorStop(0, '#1d233185')
      rim.addColorStop(0.08, '#14182316')
      rim.addColorStop(0.57, '#14182300')
      rim.addColorStop(0.95, '#14182323')
      rim.addColorStop(1, '#14182379')
      g.fillStyle = rim
      g.fillRect(0, 0, 512, 512)
      g.fillStyle = '#131a2244'
      g.fillRect(0, 0, 3, 512)
      g.fillRect(509, 0, 3, 512)
    })
    structure.roughness = 0.81
  }
  const solid = batch('Circuit structures', box, structure, 380)
  const panel = (name: string, map: T.Texture) => batch(name, plane, new T.MeshBasicMaterial({ map }))
  const pi = Math.PI,
    quarter = pi / 2
  const pale = 0xe6dfcb,
    steel = 0x838c8d,
    dark = 0x222d37
  function site(s: number, d = 0, reverse = false) {
    const frame = new T.Matrix4()
      .makeRotationY(course(s).heading + (reverse ? pi : 0))
      .setPosition(point(s, d))
    return (
      kind: typeof solid,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      depth: number,
      color: T.ColorRepresentation = 0xffffff,
      yaw = 0,
      pitch = 0,
      roll = 0
    ) => {
      const local = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'))
      local.scale(new T.Vector3(w, h, depth)).setPosition(x, y, z)
      kind(local.premultiply(frame), color)
    }
  }

  const header = panel(
    'Circuit name',
    stamp(2048, 192, (g) => {
      g.fillStyle = base
      g.fillRect(0, 0, 2048, 192)
      g.fillStyle = accent
      g.save()
      g.transform(1, 0, -0.48, 1, 0, 0)
      for (const x of [-10, 460, 544, 1542, 1626, 1710]) g.fillRect(x, 0, x < 0 || x > 1700 ? 431 : 55, 192)
      g.restore()
      g.fillStyle = '#fff9ec'
      g.textAlign = 'center'
      g.font = 'italic 900 141px "Arial Black",Arial'
      g.fillText(v.title, 1024, 146, 881)
      g.fillStyle = pine || dry || landscape === 'stadium' ? base : '#fff9ec'
      g.font = 'italic 900 79px "Arial Black",Arial'
      g.fillText('APEX', 182, 126)
      for (let row = 0; row < 4; row++) {
        for (let x = 0; x < 8; x++) {
          if ((row + x) % 2 === 0) g.fillRect(1737 + x * 32, 32 + row * 32, 32, 32)
        }
      }
    })
  )
  const portal = site(finish)
  if (v === venues.monza) {
    // Separate the cloth from its hoist. Only the free end moves, including the edge seam.
    const fabric = new T.MeshStandardMaterial({
      roughness: 0.92,
      side: T.DoubleSide,
      map: stamp(384, 192, (g) => {
        for (const [index, tint] of ['#008757', '#fffbea', '#d71e32'].entries()) {
          g.fillStyle = tint
          g.fillRect(index * 128, 0, 128, 192)
        }
        g.strokeStyle = '#27221e37'
        g.lineWidth = 4
        g.strokeRect(2, 2, 380, 188)
      }),
    })
    fabric.onBeforeCompile = (shader) => {
      shader.uniforms.flagTime = elapsed
      shader.vertexShader =
        'uniform float flagTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float phase=instanceMatrix[3].z*.71+uv.x*9.2-flagTime*5.1;
        transformed.z+=uv.x*(.22*sin(phase+uv.y*.83)+.067*sin(2.36*phase));
        transformed.y+=uv.x*(.09*sin(phase*.77)-.16);
      `
        )
    }
    const flags = batch('Tricolour', new T.PlaneGeometry(1, 1, 20, 4), fabric)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 10; j++) {
        const p = site(111 + j * 21)
        const y = side > 0 && j >= 2 ? 15.7 : 8.42
        const x = side * (side > 0 && j >= 2 ? 15.9 : 14.3)
        p(solid, x, y * 0.5, 0, 0.074, y, 0.074, steel)
        p(solid, x, y + 0.04, 0, 0.112, 0.14, 0.112, pale)
        p(flags, x + 1.19, y - 0.8, 0.65, 2.72, 1.43, 1, 0xffffff, -0.5)
      }
    }
    // A lateral catwalk, braced roof, antennae and recessed lights above the gantry.
    const lamps = batch('Gantry luminaires', box, new T.MeshBasicMaterial({ color: 0xffe9be }))
    for (const h of [9.32, 9.88, 10.37]) portal(solid, 0, h, -0.66, 25.98, 0.049, 0.056, steel)
    for (let i = -6; i <= 6; i++) {
      portal(solid, i * 2, 9.81, -0.66, 0.055, 1.2, 0.061, steel)
      portal(solid, i * 2, 6.68, 0, 0.084, 0.14, 1.85, dark)
      if (i % 2 === 0 && i) portal(lamps, i * 1.94, 6.61, 0.33, 1.32, 0.052, 0.12)
    }
    for (let i = 0; i < 3; i++) {
      portal(solid, 9 + i * 0.48, 10.39, -0.31, 0.057, 3.7 - i * 0.82, 0.056, dark)
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 12.4
    portal(solid, x, 1.05, 0, 1.4, 2.25, 1.5, steel)
    for (const dx of [-0.45, 0.45]) portal(solid, x + dx, 4.4, 0, 0.21, 8.8, 0.9, dark)
    for (let j = 0; j < 5; j++) {
      portal(solid, x, 2.5 + j, 0, 0.16, 1.36, 0.42, pale, 0, 0, j % 2 ? 0.73 : -0.73)
    }
    portal(header, 0, 7.98, side * 0.53, 25.94, 2.39, 1, 0xffffff, side > 0 ? 0 : pi)
  }
  portal(solid, 0, 7.98, 0, 26, 2.52, 1, dark)
  portal(solid, 0, 6.19, 0, 3.83, 1.08, 0.71, 0x0c121b)
  // Individual lamp hoods with recessed, unlit red lenses.
  const lens = batch(
    'Start lenses',
    new T.CircleGeometry(0.5, 24),
    new T.MeshStandardMaterial({ roughness: 0.29, metalness: 0.33 })
  )
  for (const x of [-1.9, 1.9]) portal(solid, x, 6.19, 0.07, 0.065, 1.19, 0.82, steel)
  for (let i = -2; i <= 2; i++) {
    for (const y of [5.96, 6.4]) {
      portal(solid, i * 0.68, y, 0.365, 0.52, 0.43, 0.18, 0x10131b)
      portal(solid, i * 0.68, y + 0.182, 0.51, 0.51, 0.048, 0.27, 0x131922)
      portal(lens, i * 0.68, y - 0.017, 0.46, 0.358, 0.358, 1, 0x03050a)
      portal(lens, i * 0.68, y - 0.017, 0.468, 0.287, 0.287, 1, 0x7e101b)
    }
  }
  const grid = batch(
    'Grid paint',
    plane,
    new T.MeshStandardMaterial({
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      roughness: 0.96,
    })
  )
  for (let i = 0; i < 12; i++) {
    const slot = site(127 - i * 8, i === 3 ? 0 : i % 2 ? -2.75 : 2.75)
    slot(grid, 0, 0.006, 0, 2.86, 0.14, 1, pale, 0, -quarter)
    for (const x of [-1.37, 1.37]) slot(grid, x, 0.006, 0.68, 0.12, 1.32, 1, pale, 0, -quarter)
  }
  for (const metres of [150, 100, 50]) {
    const sign = panel(
      'Braking reference',
      stamp(384, 256, (g) => {
        g.fillStyle = '#fffeed'
        g.fillRect(0, 0, 384, 256)
        g.fillStyle = '#121823'
        g.font = 'bold 196px "Arial Black",Arial'
        g.textAlign = 'center'
        g.fillText(String(metres), 192, 195, 346)
        g.fillStyle = accent
        g.fillRect(0, 220, 384, 36)
      })
    )
    for (const entry of v.entries) {
      const s = entry - metres,
        c = course(s)
      const side = Math.sign(course(entry + 28).bendRadius)
      const edge = side > 0 ? c.rightWall : c.leftWall
      const post = site(s, side * (edge + 0.68))
      post(solid, 0, 2.07, 0, 0.16, 4.19, 0.16, steel)
      post(solid, -side * 1.3, 3.37, 0, 2.81, 1.68, 0.2, dark)
      post(sign, -side * 1.3, 3.37, 0.112, 2.42, 1.56, 1)
    }
  }

  // A common garage kit, with the silhouette and trim rebuilt for each site.
  const pits = site(180)
  const glazing = suiteGlass()
  const glass = panel('Hospitality glazing', glazing)
  const shops = panel('Pit garages', workshops())
  const garages = { park: 5, forest: 4, alpine: 8, stadium: 4, airfield: 6, dry: 8 }[landscape]
  const galleries = pine || landscape === 'park' ? 1 : 2
  const eaves = 6.9 + galleries * 3.78
  const pitLength = garages * 32,
    pitMid = pitLength / 2 - 128
  const fans = v === venues.monza
    ? batch('Spectator rows', plane, new T.MeshLambertMaterial({
        map: spectatorRow(), alphaTest: 0.37, side: T.DoubleSide,
      }))
    : undefined
  pits(solid, 28, eaves / 2 - 0.08, pitMid, 16, eaves + 0.12, pitLength, dark)
  pits(solid, 26.5, -0.04, pitMid, 22, 0.06, pitLength + 2, steel)
  pits(glass, 28, eaves - 2.95, pitLength - 127.94, 15.8, 4.7, 1)
  for (let i = 0; i < garages; i++) {
    const z = i * 32 - 112
    if (v === venues.monza) {
      // The low view down pit lane exposes the underside of each overhang.
      pits(fans!, 16.53, 12.22, z, 30.5, 2.46, 1, 0xffebdc, i % 2 ? quarter : -quarter)
      pits(solid, 17.65, 10.32, z, 5.22, 0.18, 32, dark)
      for (const height of [10.94, 11.36, 11.82]) pits(solid, 15.38, height, z, 0.057, 0.057, 32, steel)
      for (let k = -16; k < 16; k += 4) {
        pits(solid, 15.38, 11.3, z + k, 0.062, 1.12, 0.062, steel)
        pits(solid, 17.48, 10.17, z + k, 4.78, 0.18, 0.13, steel)
        pits(solid, 17.92, 9.58, z + k, 3.94, 0.13, 0.16, pale, 0, 0, -0.36)
        pits(solid, 17.35, 4.65, z + k, 0.12, 0.19, 0.25, 0x161a20)
      }
      for (const k of [-12, 12]) {
        const h = 1.5 + (i % 3) * 0.72
        pits(solid, 18.72, 11 + h / 2, z + k, 0.09, h, 0.09, dark)
        pits(solid, 18.72, 11 + h, z + k, 0.06, 0.06, 1.4, steel)
      }
    }
    pits(shops, 19.96, 2.32, z, 32, 4.76, 1, 0xffffff, -quarter)
    pits(solid, 19.2, 5.33, z, 3.85, 1.21, 32, i % 2 ? base : accent)
    pits(solid, 19, 6.01, z, 4.53, 0.23, 32, pale)
    for (let j = 0; j < galleries; j++) {
      pits(glass, 19.88, 7.85 + j * 3.78, z, 32, 3.48, 1, 0xffffff, -quarter)
      pits(solid, 19.63, 9.56 + j * 3.78, z, 1.12, 0.36, 32, pale)
    }
    for (let k = -16; k < 16; k += 8) {
      pits(solid, 19.72, 2.3, z + k, 0.65, 4.75, 0.44, steel)
      pits(solid, 19.33, 6.3 + (eaves - 6.3) / 2, z + k, 0.5, eaves - 6.3, 0.27, pale)
      pits(solid, 17.03, 4.54, z + k + 4, 0.5, 0.12, 4, 0xfbf3de)
    }
    const pitch = landscape === 'airfield' ? (i % 2 ? 0.43 : -0.43) : pine ? (i % 2 ? -0.1 : 0.1) : 0
    const lift = 16 * Math.abs(Math.tan(pitch))
    const wing = landscape === 'airfield'
    const span = 32.1 / Math.cos(pitch),
      overhang = wing ? 32 : 22
    const trim = 26 - overhang / 2
    pits(solid, 26, eaves + lift, z, overhang, 0.56, span, pale, 0, pitch)
    pits(solid, trim, eaves + lift, z, 0.42, 0.86, span, accent, 0, pitch)
    if (lift) {
      // Vertical ribs follow the pitched eaves. Leaving the upper volume
      // open makes the Silverstone wing legible from the starting box.
      for (let k = -15; k < 16; k += 2) {
        const h = lift - k * Math.tan(pitch)
        pits(solid, 20, eaves + h / 2 - 0.1, z + k, 0.34, h + 0.35, 0.19, pale)
        pits(solid, 35, eaves + h / 2 - 0.1, z + k, 1.2, h + 0.35, 2, base)
      }
    }
    if (wing) {
      pits(solid, trim, eaves + 0.1, z, 0.85, 0.64, 32, base)
      pits(solid, trim, eaves + lift, z, 0.43, 0.46, span, pale, 0, -pitch)
      pits(solid, trim - 0.8, eaves + lift, z, 1.69, 0.3, span, pale, 0, pitch)
      for (const k of [-12, -4, 4, 12]) {
        pits(solid, 15, eaves - 1.1, z + k, 10.48, 0.31, 0.32, steel, 0, 0, -0.25)
      }
    }
  }
  if (v === venues.monza) {
    // One atlas and one mesh for the projecting pair-of-garages signs.
    // Their faces sit above the catch fence, in front of the garage fascia.
    const teams = [0xd22c32, 0x168569, 0xe99719, 0x2764ad, 0x98263d]
    const vertices: number[] = [], uv: number[] = [], index: number[] = []
    const boards = stamp(960, 288, (g) => {
      g.textAlign = 'center'
      for (let i = 0; i < 10; i++) {
        const col = i % 5, row = Math.floor(i / 5)
        const z = 24 - i * 16, tint = teams[Math.floor(i / 2)]
        g.save()
        g.translate(col * 192, row * 144)
        g.fillStyle = '#0e1924'
        g.fillRect(0, 0, 192, 144)
        g.fillStyle = '#' + tint.toString(16).padStart(6, '0')
        g.fillRect(0, 0, 192, 31)
        g.fillRect(0, 134, 192, 10)
        g.fillStyle = '#fff7e3'
        g.font = 'bold 21px Arial'
        g.fillText('GARAGE', 96, 24)
        g.font = 'italic 900 112px Arial'
        g.fillText(String(i * 2 + 1).padStart(2, '0'), 96, 122)
        g.restore()
        pits(solid, 15.9, 5.33, z, 3.11, 0.22, 0.2, steel)
        pits(solid, 14.2, 5.14, z, 2.55, 1.98, 0.18, dark)
        pits(solid, 14.2, 6.16, z, 2.63, 0.11, 0.42, tint)
        vertices.push(12.98, 4.22, z + 0.1, 15.42, 4.22, z + 0.1, 15.42, 6.06, z + 0.1, 12.98, 6.06, z + 0.1)
        const u = col / 5, v = 1 - row / 2
        uv.push(u, v - 0.5, u + 0.2, v - 0.5, u + 0.2, v, u, v)
        const j = i * 4
        index.push(j, j + 1, j + 2, j, j + 2, j + 3)
      }
    })
    const signs = new T.BufferGeometry()
    signs.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    signs.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    signs.setIndex(index)
    pits(batch('Garage signs', signs, new T.MeshBasicMaterial({ map: boards })), 0, 0, 0, 1, 1, 1)
  }
  // The control tower doubles as a landmark on the approach to the final turn.
  const round = batch('Timing tower', new T.CylinderGeometry(0.5, 0.5, 1, 32), structure)
  if (v === venues.austin) {
    // A curving red canopy over an open steel observation tower.
    const deck = site(328, 30)
    deck(solid, 0, 29, 0, 3.2, 58, 3.2, steel)
    for (const sign of [-1, 1]) {
      for (const z of [-3.2, 3.2]) deck(solid, sign * 3.4, 29, z, 0.62, 58, 0.62, pale)
      for (let i = 0; i < 9; i++) {
        const angle = i % 2 ? 0.8 : -0.8
        deck(solid, sign * 3.4, 3.2 + 6.4 * i, 0, 0.39, 9.2, 0.39, pale, 0, angle)
        deck(solid, 0, 3.2 + 6.4 * i, sign * 3.2, 0.39, 9.4, 0.39, pale, 0, 0, angle)
      }
    }
    deck(solid, -1, 58, 0, 14, 1.35, 11, pale)
    deck(solid, -1, 60, 0, 12, 3.12, 9, 0x365063)
    for (let j = -4; j <= 4; j++) {
      const z = j * 1.12
      deck(solid, 5.6, 27.5, z, 0.65, 55.1, 0.67, accent)
      for (let i = 0; i <= 10; i++) {
        const a = (i * pi) / 20
        deck(solid, -4 + 9.6 * Math.cos(a), 55 + 9.6 * Math.sin(a), z, 0.65, 1.72, 0.67, accent, 0, 0, a)
      }
      deck(solid, -7, 64.6, z, 6.2, 0.65, 0.67, accent)
    }
  } else {
    const pagoda = v === venues.ims,
      desert = v === venues.sakhir
    const tower = !pagoda && (landscape === 'stadium' || landscape === 'park' || desert) ? round : solid
    const height = pagoda ? 45 : desert ? 46 : landscape === 'stadium' ? 33 : dry ? 27 : 22
    pits(tower, 28, height / 2, -143, 9, height, 10, steel)
    for (let i = 0; i < (pagoda || desert ? 10 : dry ? 4 : 2); i++) {
      const y = height - 3.6 * i
      const span = pagoda ? 10 + 1.42 * i : desert ? 20 : 15.8
      const overhang = pagoda ? 4.4 : desert ? 3.8 : 1.6
      pits(tower, 28, y, -143, span, 3.4, span, 0x354858)
      pits(tower, 28, y + 1.6, -143, span + overhang, 0.58, span + overhang, pagoda || i % 2 ? pale : accent)
      if (pagoda) {
        pits(glass, 28, y, -142.95 + span / 2, span, 2.8, 1)
        pits(glass, 27.95 - span / 2, y, -143, span, 2.8, 1, 0xffffff, -quarter)
      }
    }
    if (desert) {
      for (let i = 0; i < 24; i++) {
        const a = (i * pi) / 12
        pits(solid, 28 + 10.19 * Math.sin(a), 27, -143 + 10.19 * Math.cos(a), 0.28, 41, 0.28, pale)
      }
      pits(round, 28, 48.8, -143, 27, 0.73, 27, pale)
    }
    pits(solid, 28, height + 5, -143, 0.18, 10, 0.18, dark)
    pits(solid, 28, height + 9, -141.4, 0.1, 1.66, 3.12, accent)
    pits(solid, 28, height + 8.61, -141.4, 0.11, 0.81, 3.12, base)
  }

  const crowd = fans ?? panel(
    'Spectators',
    stamp(1536, 512, (g) => {
      const coats = [accent, base, '#edd6bf', '#c04432', '#d79839', '#283448', '#484752', '#859495']
      const rows = landscape === 'stadium' ? ['#467fb1', '#d2ac39', '#e18039', '#bd443a'] : [base, accent]
      for (let j = 0; j < 22; j++) {
        const y = j * 24
        g.fillStyle = rows[Math.floor((j * rows.length) / 22)]
        g.fillRect(0, y, 1536, 24)
        g.fillStyle = '#25293177'
        g.fillRect(0, y + 17, 1536, 7)
        for (let k = 0; k < 96; k++) {
          const x = k * 16
          if (k % 32 < 2) {
            g.fillStyle = '#b2a997'
            g.fillRect(x, y, 16, 20)
            continue
          }
          if (random() < 0.21) continue
          const top = y + random() * 6 - 1
          g.fillStyle = coats[Math.floor(random() * coats.length)]
          g.beginPath()
          g.roundRect(x + 1, top + 7, 14, 16, 4)
          g.fill()
          g.fillStyle = random() < 0.6 ? '#b28a6d' : '#8a6655'
          g.fillRect(x + 4, top, 8, 8)
          g.fillStyle = random() < 0.77 ? '#262634' : '#e4d8c3'
          g.fillRect(x + 3, top - 1, 10, 4)
        }
      }
      const shade = g.createLinearGradient(0, 0, 0, 512)
      shade.addColorStop(0, '#08121ddd')
      shade.addColorStop(0.72, '#161a3259')
      shade.addColorStop(1, '#0d142428')
      g.fillStyle = shade
      g.fillRect(0, 0, 1536, 512)
    })
  )
  // Reserve oriented footprints in the track frame. A stand or tree placed
  // clear of its own bend can still block another section of the lap.
  function footprint(s: number, d: number, w: number, depth: number, offset = 0) {
    const p = point(s, d),
      c = course(s)
    const cos = Math.cos(c.heading),
      sin = Math.sin(c.heading)
    return (q: T.Vector3, radius: number) => {
      const x = q.x - p.x,
        z = q.z - p.z
      return Math.abs(x * cos - z * sin) < w / 2 + radius && Math.abs(x * sin + z * cos - offset) < depth / 2 + radius
    }
  }
  const occupied = [footprint(194 - pitMid, 28, 29, pitLength + 32)]
  function stand(s: number, side: number, bays: number, tiers: number, roof: boolean, offset = 0) {
    const depth = 15 * tiers,
      rise = 9 * tiers
    const front = bays > 1 ? 17 : 27
    const area = footprint(s, side * (front + depth / 2), depth + 6, bays * 64 + 3, -side * offset)
    if (bays === 1 && route.some((p) => area(p, 16))) return
    occupied.push(area)
    const place = site(s, side * front, side > 0)
    for (let i = 0; i < bays; i++) {
      const z = offset + (i + 0.5 - bays / 2) * 64
      place(solid, -depth / 2, 1, z, depth, 2.22, 64, steel)
      place(solid, -depth, 1 + rise / 2, z, 0.42, rise + 2.1, 64, base)
      for (let tier = 0; tier < tiers; tier++) {
        if (fans) {
          const incline = Math.atan2(9, 15)
          place(solid, -7.5, 6.36, z, Math.hypot(15, 9), 0.55, 64, 0x48525b, 0, 0, -incline)
          for (let row = 0; row < 18; row++) {
            const x = -(row + 0.5) * 15 / 18
            const y = 2.2 + (row + 0.5) / 2
            const light = (roof ? 0.94 - row * 0.024 : 1) - (row % 3) * 0.035
            for (const side of [-1, 1]) {
              const yaw = side * (row % 2 ? -quarter : quarter)
              place(fans, x, y + 1.23, z + 16 * side + 0.23 * Math.sin(row * 3.7), 30.4, 2.46, 1,
                new T.Color(light, light, light), yaw)
            }
            for (const aisle of [-31, 0, 31]) {
              place(solid, x, y - 0.09, z + aisle, 0.84, 0.25, 1.14, steel)
              if (row % 4 === 0) place(solid, x, y + 0.48, z + aisle, 0.063, 1.02, 0.063, pale)
            }
          }
          for (const aisle of [-31, 0, 31]) {
            place(solid, -7.5, 7.7, z + aisle, Math.hypot(15, 9), 0.075, 0.075, pale, 0, 0, -incline)
          }
          for (let j = 0; j < 3; j++) {
            place(solid, 0.24, 2.53, z + 5 * (j - 1), 0.06, 0.96, 5, [base, pale, accent][j])
          }
        } else place(
          crowd,
          -7.5 - 15 * tier,
          6.62 + tier * 9,
          z,
          64,
          Math.hypot(15, 9),
          1,
          0xffffff,
          quarter,
          -Math.atan2(15, 9)
        )
        place(solid, -15 * tier, 2.47 + 9 * tier, z, 0.37, 1.08, 64, base)
        place(solid, -15 * tier, 3.05 + 9 * tier, z, 0.49, 0.26, 64, accent)
      }
      for (const end of [-31.82, 31.82]) {
        place(
          solid,
          -depth / 2,
          1.95 + rise / 2,
          z + end,
          Math.hypot(depth, rise),
          0.75,
          0.33,
          steel,
          0,
          0,
          -0.54
        )
      }
      if (!roof) continue
      const h = rise + (pine ? 7.4 : 6.2)
      const slope = dry ? 0 : 0.06
      if (dry) {
        // A sequence of folded sunshades and the striped end plates.
        for (let k = 0; k < 8; k++) {
          const fold = k % 2 ? 0.58 : -0.58
          place(
            solid,
            -depth / 2,
            h + 2.2,
            z - 28 + 8 * k,
            depth + 5.2,
            0.42,
            9.65,
            k % 2 ? pale : accent,
            0,
            fold
          )
          place(solid, 2.52, h + 2.2, z - 28 + 8 * k, 0.64, 0.98, 9.65, base, 0, fold)
        }
      } else {
        const extension = tiers === 3 ? 7 : 0
        place(solid, (extension - depth) / 2, h, z, depth + 5.2 + extension, 0.51, 64, pale, 0, 0, slope)
        place(solid, 2.45 + extension, h + slope * (depth / 2 + 2.5), z, 0.43, 0.93, 64, accent)
        if (extension) {
          place(solid, 9.45, h - 1.7, z, 0.61, 0.54, 64, base)
          for (let k = 0; k < 16; k++) {
            place(solid, 9.45, h, z - 30 + k * 4, 0.32, 0.34, 5.29, pale, 0, k % 2 ? 0.7 : -0.7)
          }
        }
      }
      for (let j = -32; j < 32; j += 16) {
        place(solid, -depth - 1, h / 2 - 0.24, z + j, 0.68, h - 0.42, 0.72, steel)
        place(solid, -depth / 2, h - 1.7, z + j, depth + 2, 0.3, 0.38, dark, 0, 0, slope + 2.3 / depth)
        place(solid, 1.97, h - 0.5 + slope * (depth / 2 + 1.9), z + j, 0.6, 0.58, 4, dark)
      }
    }
  }
  // Distinct approaches to the grid: a shaded park, the open airfield, a
  // forest cutting, an amphitheatre, a mountain valley and a stadium bowl.
  if (landscape === 'park') {
    stand(253, -1, 2, 1, true)
    if (v === venues.monza) {
      stand(914, -1, 2, 1, false)
      // Use the transverse part of the chicane for the end stand's heading.
      // Shift along its long axis to keep it clear of the second apex.
      stand(1079, -1, 1, 1, true, 36)
      occupied.push(footprint(1079, -16, 20, 64, 36))
      const bank = site(1079, -27)
      bank(solid, 2.78, 15.72, 36, 0.31, 2.51, 26.17, dark)
      bank(header, 2.97, 15.72, 36, 25.94, 2.39, 1, 0xffffff, quarter)
    }
    occupied.push(footprint(150, -23, 20, 22))
    const pavilion = site(150, -23)
    pavilion(round, 0, 11, 0, 7.3, 22.2, 7.3, pale)
    const drum = batch(
      'Monza timing office',
      new T.CylinderGeometry(0.5, 0.5, 1, 48, 1, true),
      new T.MeshStandardMaterial({ map: glazing, metalness: 0.45, roughness: 0.27 })
    )
    const railing = batch('Balcony rails', new T.CylinderGeometry(0.5, 0.5, 1, 48, 1, true), structure)
    for (let j = 0; j < 12; j++) {
      const a = (j * pi) / 6
      pavilion(solid, 3.67 * Math.sin(a), 3.47, 3.67 * Math.cos(a), 0.095, 6.94, 0.095, steel, a)
    }
    for (let i = 0; i < 4; i++) {
      const y = 9.5 + i * 4.3
      pavilion(drum, 0, y, 0, 13.9, 4.27, 13.9)
      pavilion(round, 0, y - 2.27, 0, 17.4, 0.29, 17.4, dark)
      pavilion(round, 0, y - 2, 0, 17.9, 0.57, 17.9, pale)
      pavilion(round, 0, y - 1.46, 0, 16.77, 0.6, 16.77, i % 2 ? base : accent)
      for (const lift of [0.29, 0.65]) pavilion(railing, 0, y - 1.23 + lift, 0, 16.8, 0.06, 16.8, steel)
      for (let j = 0; j < 24; j++) {
        const a = (j * pi) / 12
        pavilion(solid, 7.01 * Math.sin(a), y, 7.01 * Math.cos(a), 0.14, 4.3, 0.13, pale)
        pavilion(solid, 8.34 * Math.sin(a), y - 1.2, 8.34 * Math.cos(a), 0.068, 1.25, 0.068, steel, a)
        pavilion(solid, 7.85 * Math.sin(a), y - 2.43, 7.85 * Math.cos(a), 0.15, 0.23, 2.04, steel, a)
      }
    }
    pavilion(round, 0, 24.6, 0, 19.1, 0.8, 19.1, pale)
    pavilion(solid, 0, 29.1, 0, 0.15, 9.6, 0.15, dark)
    for (const [i, color] of [accent, pale, base].entries()) {
      pavilion(solid, -(i + 0.5) * 1.6, 32.3, 0, 1.61, 2.96, 0.09, color)
    }
    const gallery = site(178)
    for (const side of [-1, 1]) {
      gallery(solid, 15 * side, 4, 0, 1.13, 8.1, 5.85, pale)
      occupied.push(footprint(178, side * 15, 4, 7))
    }
    gallery(solid, 0, 9.35, 0, 32, 3.44, 5.27, dark)
    gallery(glass, 0, 9.6, 2.66, 31.92, 2.86, 1)
    gallery(solid, 0, 11.21, 0, 33.88, 0.39, 6.75, pale)
    gallery(solid, 0, 10.98, 0, 33.84, 0.11, 6.75, dark)
    for (let i = -8; i <= 8; i++) {
      gallery(solid, 2 * i, 9.6, 2.74, 0.084, 2.78, 0.17, steel)
      gallery(solid, 2 * i, 7.29, 0, 0.17, 0.26, 5.84, dark)
      gallery(solid, 2 * i, 11.99, 2.84, 0.055, 1.23, 0.055, steel)
    }
    for (const height of [11.98, 12.55]) gallery(solid, 0, height, 2.84, 32, 0.06, 0.06, steel)
    for (const [i, color] of [base, pale, accent].entries()) {
      gallery(solid, (i - 1) * 10.8, 7.82, 0, 10.81, 0.85, 6.09, color)
    }
  } else if (landscape === 'forest') {
    stand(259, -1, 1, 1, false)
    occupied.push(footprint(153, 24, 19, 22))
    const lodge = site(153, 24)
    lodge(solid, 0, 4.1, 0, 12, 8.4, 16, 0xa14e35)
    lodge(glass, 0, 5.93, 8.07, 11.9, 2.48, 1)
    lodge(glass, -6.07, 5.93, 0, 15.98, 2.48, 1, 0xffffff, -quarter)
    for (let i = -11; i <= 11; i++) {
      const h = 3.62 - 0.3 * Math.abs(i)
      lodge(solid, i * 0.5, 8.03 + h / 2, 0, 0.51, h, 15.93, 0x5b3526)
    }
    lodge(solid, 3.86, 10.65, -3, 1.32, 5.02, 1.72, 0x9e5639)
    lodge(solid, 3.86, 13.2, -3, 1.61, 0.32, 1.97, steel)
    for (const side of [-1, 1]) {
      lodge(solid, side * 3.92, 9.23, 0, 9.22, 0.49, 19.88, 0x3a4548, 0, 0, -side * 0.54)
      lodge(solid, side * 3.92, 9.23, 9.95, 9.22, 0.68, 0.18, pale, 0, 0, -side * 0.54)
      lodge(solid, side * 5.73, 4.05, 8.36, 0.5, 8.15, 0.52, pale)
    }
    lodge(solid, 0, 9.9, 8.14, 0.39, 3.64, 0.51, pale)
    lodge(solid, 0, 8.18, 8.08, 12.3, 0.52, 0.52, pale)
  } else if (landscape === 'airfield') {
    stand(239, -1, 2, 1, false)
    const control = site(150, -26)
    occupied.push(footprint(150, -26, 21, 24))
    control(solid, 0, 8, 0, 9, 16.13, 9, pale)
    control(round, 0, 15.9, 0, 14, 1.1, 14, base)
    control(round, 0, 19, 0, 13.4, 5.11, 13.4, 0x375063)
    control(round, 0, 21.2, 0, 16, 0.63, 16, pale)
    for (let j = 0; j < 20; j++) {
      const a = (j * pi) / 10
      control(solid, 6.71 * Math.sin(a), 18.7, 6.71 * Math.cos(a), 0.12, 4.57, 0.16, pale)
    }
    for (const y of [6.5, 10.5, 14.5]) {
      control(glass, 0, y, 4.55, 8.87, 1.87, 1)
      control(glass, 4.55, y, 0, 8.87, 1.87, 1, 0xffffff, quarter)
      control(solid, 0, y - 1, 0, 9.51, 0.33, 9.51, base)
    }
    for (const x of [-3, 0, 3]) {
      control(solid, x, 24, 0, 0.23, x ? 7 : 13, 0.23, dark)
      control(solid, x, x ? 27.5 : 30.5, 0, 0.36, 0.52, 0.36, accent)
    }
    for (let j = 0; j < 6; j++) {
      control(solid, -6 - 0.43 * j, 27.5 - 0.096 * j, 0, 0.46, 1.21 - j * 0.09, 0.55, j % 2 ? accent : pale)
    }
    control(solid, -6, 23.9, 0, 0.12, 8.19, 0.12, steel)
  } else if (landscape === 'stadium') {
    stand(180, -1, 4, 3, true)
    stand(109, 1, 2, 2, true)
  } else if (landscape === 'alpine') {
    stand(246, -1, 2, 1, false)
    const arch = site(158, -30)
    occupied.push(footprint(158, -30, 34, 22))
    const ring = batch('Alpine viewing ring', new T.TorusGeometry(0.47, 0.032, 12, 56), structure)
    arch(ring, 0, 15.8, 0, 26, 26, 26, 0xd62520, 0.55)
    for (const side of [-1, 1]) {
      arch(solid, side * 5.12, 3.14, -side * 3.14, 1.13, 6.48, 2.8, steel, 0.55, 0, -side * 0.39)
    }
    arch(solid, 0, 1.3, 0, 19, 2.79, 9, dark)
    arch(solid, 0, 2.94, 0, 19.7, 0.59, 9.72, pale)
  } else {
    stand(180, -1, 4, 2, true)
    for (let i = 0; i < 12; i++) {
      const z = 42 - i * 14
      pits(solid, 17.5, eaves + 3.2, z, 0.12, 7.61, 0.12, steel)
      for (let k = 0; k < 5; k++) {
        pits(solid, 16, eaves + 6.7 - k * 0.37, z, 3, 0.38, 0.08, k % 2 ? base : accent)
      }
    }
  }
  for (const entry of v.entries) {
    if (entry < 460) continue
    stand(entry - 26, Math.sign(course(entry + 28).bendRadius), 1, 1, landscape !== 'park' && !pine)
  }
  const clear = (p: T.Vector3, r: number) => {
    const safe = (16 + r) ** 2
    return occupied.every((area) => !area(p, r)) && route.every((q) => p.distanceToSquared(q) > safe)
  }
  // Repeated marshal posts and floodlight masts give scale on long straights.
  for (let s = 376; s < lap - 75; s += 156) {
    const d = Math.sign(course(s).bendRadius) * 22
    if (!clear(point(s, d), 4.5)) continue
    occupied.push(footprint(s, d, 6, 7))
    const post = site(s, d)
    post(solid, 0, 1, 0, 3.41, 2.12, 5.3, steel)
    post(solid, 0, 3.05, 0, 3.38, 2.22, 5.25, 0x405564)
    post(solid, 0, 4.21, 0, 4.11, 0.34, 6, accent)
    post(solid, 0, 4.47, 0, 4.53, 0.21, 6.37, pale)
    for (const z of [-2.61, 0, 2.61]) post(solid, 0, 3.05, z, 3.45, 2.11, 0.13, pale)
    if (random() > 0.58) {
      post(solid, 0, 9.5, -3.92, 0.22, 19.16, 0.22, steel)
      post(solid, 0, 18.77, -3.92, 3.5, 1, 0.15, dark, 0, -0.27)
      for (let j = -2; j <= 2; j++) post(solid, j * 0.68, 18.77, -3.77, 0.55, 0.73, 0.14, pale, 0, -0.27)
    }
  }

  // Two crossed, alpha-tested planes per tree. Each species has a different
  // branching pattern, so the conifers read differently even in silhouette.
  const park = crown && landscape === 'park'
  const foliage = stamp(park ? 768 : 384, park ? 1024 : 512, (g) => {
    if (park) {
      // Keep the trunk centered on both intersecting planes. Layer two
      // different crown heights so light can still break through at the edges.
      g.filter = 'saturate(50%) brightness(58%)'
      g.drawImage(crown, -128, 16, 795, 1044)
      g.translate(768, 0)
      g.scale(-1, 1)
      g.filter = 'saturate(54%) brightness(78%)'
      g.drawImage(crown, -152, 0, 824, 1056)
      return
    }
    const palette = pine
      ? ['#132922', '#20352b', '#274031', '#3d563c', '#586e47', '#728354']
      : ['#252b22', '#363c22', '#46542d', '#616d37', '#81864a', '#a49e59']
    const twig = (x: number, y: number, tx: number, ty: number, width: number) => {
      g.strokeStyle = '#40352c'
      g.lineCap = 'round'
      g.lineWidth = width
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(tx, ty)
      g.stroke()
    }
    // Build the skeleton first. Tapered forks are visible through gaps, not
    // painted over the canopy. Separate RNG keeps all tree positions stable.
    let state = v.entries[0] + 91
    const jitter = () => (state = (state * 16807) % 2147483647) / 2147483647
    const crowns = []
    twig(192, 512, 187, 360, pine ? 11 : 15)
    twig(187, 360, 193, pine ? 23 : 133, pine ? 6 : 8)
    for (let i = 0; i < 24; i++) {
      const f = (i + jitter()) / 24
      const spread = pine ? 146 * f : 121 * Math.sqrt(1 - (f * 2 - 1) ** 2)
      const x = 192 + (i % 2 ? 1 : -1) * spread * (0.45 + 0.55 * jitter())
      const y = pine ? 36 + f * 398 : 64 + f * (dry ? 169 : 271)
      const origin = pine ? y - 4 : 315 + 78 * jitter()
      const fork = (x + 192) / 2,
        bend = (origin + y) / 2 + jitter() * 21
      twig(189, origin, fork, bend, pine ? 3 : 5)
      for (let k = 0; k < 6; k++) {
        const cx = x + (jitter() - 0.5) * 66,
          cy = y + (jitter() - 0.5) * 54
        twig(fork, bend, cx, cy, 2)
        crowns.push({
          x: cx,
          y: cy,
          radius: pine ? 10 + 16 * f : 22 + 19 * jitter(),
          tone: 1.2 + 2.4 * jitter() - f,
        })
      }
    }
    for (const { x, y, radius, tone } of crowns.sort((a, b) => b.y - a.y)) {
      for (let k = 0; k < 95; k++) {
        const angle = jitter() * 2 * pi,
          r = Math.sqrt(jitter())
        const u = r * Math.cos(angle),
          w = r * Math.sin(angle)
        const shade = Math.floor(tone + 1.7 * jitter() - u - w)
        g.fillStyle = palette[Math.min(5, Math.max(0, shade))]
        const d = 1 + 5 * jitter()
        g.fillRect(x + u * radius, y + w * radius, d * 1.48, d)
      }
    }
  })
  const trees = batch(
    'Tree lines',
    plane,
    new T.MeshBasicMaterial({
      map: foliage,
      alphaTest: 0.42,
      side: T.DoubleSide,
    }),
    520
  )
  const world = site(100)
  if (v === venues.monza) {
    // The mature tree rows leave a wide open band at eye level. Add clusters
    // of hedges behind the fence, excluding neighbouring turns and buildings.
    for (let s = 0; s < lap; s += 5.1) {
      for (const side of [-1, 1]) {
        const noise = Math.sin(s * 0.049 + side * 4) + Math.cos(s * 0.017)
        if (noise < -0.71) continue
        const p = point(s, side * (20.4 + noise * 1.54))
        if (!clear(p, 2.6)) continue
        const heading = course(s).heading
        const h = 4.6 + 1.86 * noise + 1.04 * Math.sin(s * 0.63)
        for (const yaw of [heading + 1.06, heading + 1.94])
          world(trees, p.x, h * 0.19, p.z, 6 + noise, h, 1, noise > 0.7 ? 0x9ea68d : 0xc7b980, yaw)
      }
    }
  }
  for (let s = 0; s < lap; s += v.spacing * (0.8 + 0.4 * random())) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < (pine ? 3 : 2); row++) {
        const grove = s < 274 && (landscape === 'forest' || landscape === 'park')
        if (!grove && row === 0 && Math.sin(s / 137 + side) < (pine ? -0.84 : -0.35)) continue
        const d = grove ? 24 + row * 17 + 8 * random() : 28 + row * 38 + 23 * random() + 7 * Math.sin(s / 104)
        const p = point(s + random() * 7, side * d)
        const height = (pine ? 14 : dry ? 7 : 9) + 9 * random() + 3.5 * row
        const width =
          height * (pine ? 0.47 : dry ? 1.05 : landscape === 'park' && random() < 0.4 ? 0.4 : 0.83)
        if (!clear(p, width / 2)) continue
        const tint = random() < 0.55 ? 0xd8dfec : 0xf8efcf
        const yaw = random() * pi
        for (const angle of [yaw, yaw + quarter]) {
          world(trees, p.x, height / 2 - 0.15, p.z, width, height, 1, tint, angle)
        }
      }
    }
  }
  flush.forEach((add) => add())
}
