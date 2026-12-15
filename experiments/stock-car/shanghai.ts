import * as T from 'three'
import { course, finish, lap } from './race'
import { point, stamp } from './track'
import { quality } from './quality'
import { detail } from './surfaces'
import { garageNumbers, soffit, suiteGlass, workshops } from './shanghai-details'
import { terraces, treeMap } from './shanghai-public'
import { crowdMaterial, crowdSection } from './shanghai-crowd'
import { lightRoof, towerGlass } from './shanghai-roofs'
import { bridgeFace, signalBank } from './shanghai-signals'
import { gardens } from './shanghai-park'

export type ParkImages = Partial<Record<'gardens' | 'facade' | 'zinc', HTMLImageElement>>
let displayGrid: ((columns: number) => void) | undefined
export function illuminateGrid(columns: number) {
  displayGrid?.(columns)
}

// Walls, silhouettes, glazing, seating and track furniture remain in every
// tier. Only small fittings and the solid version of the crowd have a cut.
const fittings: T.InstancedMesh[] = []
const spectators: { centre: T.Vector3; group: T.Mesh; show: (near: boolean) => void }[] = []
export function clearShanghai() {
  displayGrid = undefined
  fittings.length = 0
  spectators.length = 0
}
const detailRange = { standard: 96, high: 164, cinema: 260 }
const crowdRange = { standard: 46, high: 86, cinema: 144 }
export function updateShanghai(position: T.Vector3) {
  const limit = detailRange[quality.level]
  for (const mesh of fittings) {
    const distance = mesh.boundingBox!.distanceToPoint(position)
    mesh.visible = distance < limit + (mesh.visible ? 15 : 0)
  }
  const metres = crowdRange[quality.level]
  for (const sector of spectators) {
    const radius = metres + (sector.group.visible ? 6 : 0)
    sector.show(sector.centre.distanceToSquared(position) < radius * radius)
  }
}

// Original architectural sketches in metres. Only the racing surface follows
// TUMFTM plan data. Long buildings keep one rigid local frame along a straight.
export function shanghai(
  scene: T.Scene, grass?: HTMLCanvasElement, crown?: HTMLImageElement,
  pitKit?: T.BufferGeometry, weathering?: HTMLCanvasElement, park: ParkImages = {},
): void {
  clearShanghai()
  let seed = 31415
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const steel = 0x737d85,
    dark = 0x2c3843,
    pale = 0xd9d9cf,
    red = 0xc52625
  const halfPi = Math.PI / 2
  const flush: (() => void)[] = []
  function batch(name: string, geometry: T.BufferGeometry, material: T.Material, cell = 0, detail = false) {
    // One whole-lap instance buffer defeats frustum culling. Keep the
    // lightweight tree billboards batched, and split the heavier solid parts.
    const groups = new Map<string, { matrix: T.Matrix4; color: number }[]>()
    flush.push(() => {
      for (const items of groups.values()) {
        const mesh = new T.InstancedMesh(geometry, material, items.length)
        mesh.name = name
        items.forEach(({ matrix, color }, i) => {
          mesh.setMatrixAt(i, matrix)
          mesh.setColorAt(i, new T.Color(color))
        })
        mesh.computeBoundingSphere()
        if (detail) {
          mesh.computeBoundingBox()
          fittings.push(mesh)
        }
        scene.add(mesh)
      }
    })
    return (matrix: T.Matrix4, color: number) => {
      const e = matrix.elements
      const key = cell ? Math.round(e[12] / cell) + ':' + Math.round(e[14] / cell) : ''
      let group = groups.get(key)
      if (!group) groups.set(key, (group = []))
      group.push({ matrix, color })
    }
  }
  type Batch = ReturnType<typeof batch>
  const metal = new T.MeshStandardMaterial({ roughness: 0.64, metalness: 0.14 })
  const cube = new T.BoxGeometry()
  const block = batch('Structure', cube, metal, 410)
  const trim = batch('Grandstand and pit fittings', cube, metal, 96, true)
  const disk = batch('Elliptical galleries', new T.CylinderGeometry(0.5, 0.5, 1, 96), metal)
  const plane = new T.PlaneGeometry()
  const print = (name: string, map: T.Texture, alphaTest = 0) =>
    batch(name, plane, new T.MeshBasicMaterial({ map, side: T.DoubleSide, alphaTest }))
  const repeat = (tex: T.Texture, x: number, y = 1) => {
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.repeat.set(x, y)
    return tex
  }
  const occupied: T.Vector3[] = []
  function site(s: number, d = 0, solid = block) {
    const frame = new T.Matrix4().makeRotationY(course(s).heading).setPosition(point(s, d))
    function put(
      model: Batch,
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      depth: number,
      color = 0xffffff,
      yaw = 0,
      pitch = 0,
      roll = 0,
    ) {
      const local = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'))
      local.scale(new T.Vector3(width, height, depth)).setPosition(x, y, z)
      model(local.premultiply(frame), color)
    }
    const box = (x: number, y: number, z: number, w: number, h: number, l: number, color: number, roll = 0) =>
      put(solid, x, y, z, w, h, l, color, 0, 0, roll)
    const panel = (model: Batch, x: number, y: number, z: number, w: number, h: number, yaw = 0, pitch = 0) =>
      put(model, x, y, z, w, h, 1, 0xffffff, yaw, pitch)
    function rod(
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      thickness: number,
      color: number,
    ) {
      const v = new T.Vector3(bx - ax, by - ay, bz - az)
      const scale = new T.Vector3(thickness, v.length(), thickness)
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())
      const p = new T.Vector3(ax + bx, ay + by, az + bz).multiplyScalar(0.5)
      solid(new T.Matrix4().compose(p, q, scale).premultiply(frame), color)
    }
    function reserve(x: number, length: number) {
      for (let z = -length / 2; z <= length / 2; z += 14)
        occupied.push(new T.Vector3(x, 0, z).applyMatrix4(frame))
    }
    return { put, box, rod, panel, reserve }
  }

  const turf = stamp(512, 512, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#79824b' : '#747d46'
      g.fillRect(64 * i, 0, 64, 512)
    }
    detail(g, grass, 512, 512, 256, 0.86)
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#747d4b70' : '#65704370'
      g.fillRect(64*i, 0, 64, 512)
    }
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = random() > 0.5 ? '#f0d57647' : '#28382044'
      g.fillRect(random() * 512, random() * 512, 1 + random() * 3, random() * 6)
    }
  })
  // One ground mesh. Blend elevations into the park and bound every cell
  // touching the race surface below the lowest nearby strip. T2 and T3 are
  // especially close in plan but on different grades.
  const nx = 146, nz = 122, spacing = 12
  const landscape = new T.PlaneGeometry(nx * spacing, nz * spacing, nx, nz)
  const ground = landscape.getAttribute('position')
  const floor = new Float32Array(ground.count).fill(-.07)
  const ceiling = new Float32Array(ground.count).fill(10)
  for (let s = 0; s < lap; s += 5) {
    const road = course(s)
    const col = nx / 2 + (road.x - 290) / spacing, row = nz / 2 + (road.z + 90) / spacing
    const safe = Math.max(road.leftWall, road.rightWall) + spacing * 1.6
    for (let j = Math.floor(row) - 9; j <= row + 9; j++) {
      for (let i = Math.floor(col) - 9; i <= col + 9; i++) {
        const k = j * (nx + 1) + i
        const d = spacing * Math.sqrt((col - i)**2 + (row - j)**2)
        const h = road.height - .07
        if (d < safe) ceiling[k] = Math.min(ceiling[k], h)
        floor[k] = Math.max(floor[k], h * (1 - T.MathUtils.smoothstep(d, 14, 106)) - .07)
      }
    }
  }
  const level = (i: number) => Math.min(floor[i], ceiling[i])
  const tone = new T.BufferAttribute(new Float32Array(ground.count * 3), 3)
  landscape.setAttribute('color', tone)
  for (let i = 0; i < ground.count; i++) {
    const x = i % (nx + 1), z = Math.floor(i / (nx + 1))
    // Extend the outer ring to the skyline, keeping the same texture scale.
    if (x === 0 || x === nx) ground.setX(i, x === 0 ? -1800 : 1800)
    if (z === 0 || z === nz) ground.setY(i, z === 0 ? 1800 : -1800)
    ground.setZ(i, level(i))
    // Large damp and dry patches break the short repeat in aerial shots.
    const wet = .5 + .24 * Math.sin(x * .47 + .9 * Math.cos(z)) + .18 * Math.sin(z * .73 + x * .39)
    tone.setXYZ(i, .81 - .35 * wet, .98 - .29 * wet, .74 - .11 * wet)
    landscape.attributes.uv.setXY(i, .5 + ground.getX(i) / 3600, .5 + ground.getY(i) / 3600)
  }
  landscape.computeVertexNormals()
  function terrain(x: number, z: number) {
    const a = nx / 2 + (x - 290) / spacing, b = nz / 2 + (z + 90) / spacing
    if (a < 0 || a >= nx || b < 0 || b >= nz) return -.07
    const k = Math.floor(b) * (nx + 1) + Math.floor(a)
    const u = a % 1, v = b % 1
    return u + v <= 1 ? (1-u-v)*level(k) + u*level(k+1) + v*level(k+nx+1)
      : (u+v-1)*level(k+nx+2) + (1-v)*level(k+1) + (1-u)*level(k+nx+1)
  }
  // Soft baked footprints survive the high, wide shots where the car's
  // shadow map can't cover a whole stand. World coordinates, metres.
  function shadeGround(x: number, z: number, reach: number, density: number) {
    const i = nx/2 + (x-290)/spacing, j = nz/2 + (z+90)/spacing
    const radius = reach / spacing
    for (let r = Math.ceil(j-radius); r <= j+radius; r++) for (let c = Math.ceil(i-radius); c <= i+radius; c++) {
      if (r < 0 || c < 0 || r > nz || c > nx) continue
      const v = r * (nx + 1) + c
      const f = 1 - density * (1 - T.MathUtils.smoothstep(Math.hypot(c-i,r-j), 0, radius))
      tone.setXYZ(v, Math.min(tone.getX(v), f * .79), Math.min(tone.getY(v), f), Math.min(tone.getZ(v), f*.91))
    }
  }
  const field = new T.Mesh(
    landscape,
    new T.MeshStandardMaterial({ map: repeat(turf, 86, 86), roughness: 1, vertexColors: true }),
  )
  field.rotation.x = -halfPi
  field.position.set(290, 0, -90)
  field.name = 'Infield'
  scene.add(field)

  // Paint the lettering into the terrain material. Its grain and the slopes
  // beneath it remain visible, even from a low camera across the infield.
  const grassMark = stamp(1024, 256, g => {
    g.textAlign = 'center'
    g.fillStyle = '#f4f3de'
    g.font = 'italic 900 161px "Arial Black",Arial'
    g.fillText('SHANGHAI', 512, 155, 968)
    g.font = 'italic 900 64px "Arial Black",Arial'
    g.fillText('L E T ’ S   M E E T', 512, 232)
  })
  field.material.onBeforeCompile = shader => {
    shader.uniforms.inscription = { value: grassMark }
    shader.vertexShader = 'varying vec2 turfUV;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nturfUV = (position.xy + vec2(211.,-503.)) / vec2(64.,17.) + .5;')
    shader.fragmentShader = 'uniform sampler2D inscription; varying vec2 turfUV;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec4 paint = texture2D(inscription, turfUV);
        diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb * (.34 + diffuseColor.g * 1.5), .89 * paint.a);`)
  }

  const seating = terraces()
  function stand(s: number, d: number, bays: number, depth: number, rise: number, base = 2.2) {
    const { box, reserve } = site(s, d)
    const length = bays * 64
    reserve(-depth / 2, length)
    const section = seating(length, depth, rise, base < 10)
    section.position.copy(point(s, d, base))
    section.rotation.y = course(s).heading
    scene.add(section)
    for (const sector of section.front)
      spectators.push({ ...sector, centre: sector.group.localToWorld(new T.Vector3(-1, 2, 0)) })
    const rows = Math.round(depth / 0.86)
    for (let r = 0; r < rows; r++) {
      const top = base + rise * (r + 1) / rows
      box(-depth * (r + 0.5) / rows, (base + top) / 2, 0, depth / rows, top - base, length, 0x414754)
    }
    box(-depth, (base + rise) / 2, 0, 0.6, base + rise, length, steel)
    const footing = course(s).height + .45
    box(-depth / 2, (base - footing) / 2, 0, depth, base + footing, length, 0x858583)
    box(0, base + 0.17, 0, 0.42, 1.05, length, dark)
    box(0, base + 0.74, 0, 0.46, 0.12, length, red)
    box(0, base + 1.34, 0, 0.09, 0.08, length, pale)
    for (let z = -length / 2; z <= length / 2; z += 8) box(0, base + 0.95, z, 0.1, 0.83, 0.1, pale)
    for (const z of [-length / 2, length / 2])
      box(
        -depth / 2,
        base + rise / 2 - 0.45,
        z,
        Math.hypot(depth, rise),
        0.9,
        0.38,
        pale,
        -Math.atan2(rise, depth),
      )
  }
  const glazing = suiteGlass(park.facade)
  const windows = batch(
    'Viewing suites',
    plane,
    new T.MeshStandardMaterial({ map: glazing, roughness: 0.35, metalness: 0.29, envMapIntensity: .72 }),
  )
  const canopy = print('Lanterns', repeat(soffit(), 8))
  const roof = (pit: boolean) => batch(pit ? 'Pit deck' : 'Stand roof', plane,
    new T.MeshStandardMaterial({
      map: repeat(lightRoof(pit, weathering), 1, 10), roughness: 0.51, metalness: 0.24,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    }))
  const plant = pitKit && batch('Pit roof ventilation', pitKit,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.49, metalness: 0.28 }), 96, true)
  const centre = finish + 34
  const fine = site(centre, 0, trim)
  const concrete = 0x999994
  const shadow = 0x18212a
  // The rear edge of the lower rake meets the front of the suites. A deeper
  // bank here would disappear inside the podium of the second tier.
  stand(centre, -16, 5, 9, 7.48)
  stand(centre, -25, 5, 20, 11.6, 13.6)
  {
    const { box, panel, rod } = site(centre)
    box(-33.5, 30.7, 0, 45, 1.05, 326, pale)
    panel(roof(false), -33.5, 31.24, 0, 45, 326, 0, -halfPi)
    for (const x of [-54, -34, -13]) box(x, 31.33, 0, 0.22, 0.23, 325, pale)
    box(-10.91, 30.5, 0, 0.41, 1.4, 326, steel)
    box(-10.67, 31.08, 0, 0.15, 0.19, 326, pale)
    box(-10.67, 29.92, 0, 0.18, 0.26, 326, dark)
    panel(canopy, -33.5, 30.15, 0, 325, 45, halfPi, halfPi)
    for (const x of [-13, -21, -33, -45]) box(x, 29.98, 0, 0.28, 0.37, 325, steel)
    for (let z = -160; z <= 160; z += 16) {
      // Tapering Warren trusses with darker diagonals, chords and bolted shoes.
      box(-46, 15, z, 1.2, 30, 0.82, concrete)
      rod(-46, 26.3, z, -12, 29.84, z, 0.46, steel)
      rod(-46, 26.03, z, -12, 29.57, z, 0.13, pale)
      rod(-46, 26.3, z, -54, 30.1, z, 0.44, pale)
      for (let j = 0; j < 7; j++) {
        const x = -46 + 4.6 * j
        fine.rod(x, 26.35 + j * 0.48, z, x + 2.3, 30.12, z, 0.17, steel)
        fine.rod(x + 2.3, 30.12, z, x + 4.6, 26.83 + j * 0.48, z, 0.17, steel)
      }
      fine.box(-12, 29.8, z, 0.7, 0.35, 0.92, dark)
      if (z === 160) continue
      // Paired banks of angled floodlights at the leading edge.
      fine.box(-11.85, 29.45, z + 8, 0.24, 1.12, 0.3, dark)
      fine.box(-11.74, 28.88, z + 8, 0.58, 0.94, 3.4, shadow, -0.67)
      for (let i = -2; i <= 2; i++)
        fine.box(-11.49, 28.68, z + 8 + i * 0.63, 0.095, 0.67, 0.53, 0xbfc7c9, -0.67)
    }
    for (let z = -128; z <= 128; z += 64) panel(windows, -24.74, 11.57, z, 64, 3.34, halfPi)
    box(-24.78, 9.74, 0, 1.24, 0.33, 321, concrete)
    box(-24.5, 13.39, 0, 1.86, 0.38, 321, pale)
    box(-24.35, 13.12, 0, 1.61, 0.16, 321, dark)
    box(-24.69, 14.0, 0, 0.37, 0.72, 320, 0x303942)
    for (let z = -160; z <= 160; z += 8) {
      box(-24.56, 11.55, z, 0.52, 3.42, 0.31, steel)
      fine.box(-24.26, 11.55, z, 0.12, 3.13, 0.21, pale)
    }
    // Concourse openings with projecting concrete brows and paired aisle rails.
    for (let z = -152; z <= 152; z += 16) {
      const at = -20.1
      for (const side of [-1, 1]) {
        const edge = z + side * 1.27
        fine.rod(-16.3, 3.45, edge, at, 6.6, edge, 0.075, pale)
        fine.rod(-21.98, 8.12, edge, -24.72, 10.41, edge, 0.075, steel)
        fine.box(at, 6.56, edge, 0.16, 2.17, 0.18, concrete)
      }
      box(at, 6.49, z, 0.28, 2.06, 2.54, shadow)
      box(-21.17, 7.58, z, 2.62, 0.23, 2.94, concrete)
      fine.box(-19.78, 7.56, z, 0.14, 0.3, 2.91, pale)
      fine.box(-19.94, 7.21, z, 0.1, 0.18, 0.45, 0x399482)
      fine.rod(-25.33, 14.79, z, -44.92, 26.14, z, 0.11, steel)
    }
  }

  // The glazed pit building sits across a separate service apron.
  {
    const { box, panel, reserve, rod, put } = site(centre)
    reserve(25, 342)
    reserve(44, 342)
    box(22, -0.12, 0, 23, 0.2, 365, 0x575960)
    box(19, -0.015, 0, 0.18, 0.02, 354, pale)
    box(42, 6.2, 0, 23, 12.65, 321, steel)
    const teams = [0xb73f29, 0x97a6ab, 0x284e79, 0xd19f37, 0x287d83, 0xa32530]
    // One indexed draw for the start officials, pit wall and garage staff.
    // Face local -X towards the road. Keep their hands down at their posts.
    const crew = crowdSection(81127)
    function staff(x: number, y: number, z: number, shirt: number, standing = true) {
      crew.seat({
        offset: 0, shirt: '#' + shirt.toString(16).padStart(6,'0'),
        skin: z % 3 ? '#c18f68' : '#a36b47', hair: '#211e22', cap: true,
        standing, cheer: .37, height: 1, trim: .51,
      }, -x, y, -z)
    }
    staff(12.64, 4.97, 36.14, 0xdf5b23)
    staff(12.83, 4.97, 38.84, 0xdcdaca)
    const garages = print('Workshop bays', repeat(workshops(), 10))
    const fascia = garageNumbers(teams)
    const numbers = batch('Pit bay fascia', fascia.geometry, new T.MeshBasicMaterial({ map: fascia.map }))
    panel(garages, 30.35, 2.05, 0, 320, 4.12, -halfPi)
    panel(numbers, 25.09, 4.58, 0, 320, 0.93, -halfPi)
    box(26.28, 4.35, 0, 2.16, 0.51, 320, dark)
    for (let i = 0; i < 40; i++) {
      const z = 156 - i * 8
      const accent = teams[Math.floor(i / 3) % teams.length]
      box(29.11, 4.14, z, 3.1, 0.36, 7.93, accent)
      box(29.97, 2.0, z - 3.9, 0.76, 4.05, 0.35, concrete)
      box(25, -0.02, z - 3.9, 10.8, 0.029, 0.12, pale)
      fine.box(28.24, 3.91, z, 0.36, 0.16, 5.94, 0xd2dbde)
      if (i % 4 !== 1) {
        staff(26.85, 0, z - 2.16, accent)
        if (i % 3 === 0) staff(27.34, 0, z - 1.33, 0x343c4a)
        fine.box(28.1, 0.62, z - 2.84, 1.37, 1.27, 1.08, dark)
        fine.box(28.1, 1.27, z - 2.84, 1.44, 0.12, 1.16, accent)
        fine.box(27.35, 0.71, z - 2.84, 0.17, 0.82, 0.64, steel)
      }
      // Open-sided pit wall stations. Keep a gap for personnel and kit.
      if (i % 3 !== 1 || Math.abs(z-39)<9) continue
      box(14.45, 0.64, z, 2.78, 1.31, 7.7, dark)
      box(14.56, 2.85, z, 3.5, 0.24, 8.3, accent, 0.056)
      box(14.56, 2.67, z, 3.36, 0.11, 8.22, shadow, 0.056)
      fine.box(14.56, 2.979, z, 3.18, 0.043, 7.99, 0x40464c, .056)
      for (const k of [-2.72, 0, 2.72]) fine.box(14.56, 3.01, z + k, 3.23, .05, .078, steel, .056)
      fine.box(15.1, 3.06, z - 3.4, .24, .17, .32, dark)
      fine.box(15.1, 3.53, z - 3.4, .035, .92, .035, dark)
      for (const side of [-3.74, 3.74]) {
        box(13.3, 1.97, z + side, 0.12, 1.64, 0.13, steel)
        fine.rod(15.68, 1.24, z + side, 14.7, 2.76, z + side, 0.095, pale)
      }
      fine.box(13.91, 1.34, z, 1.73, 0.14, 7.5, steel)
      for (let j = -3; j <= 3; j++) {
        if ((i + j) % 4 !== 0) staff(14.35, .94, z + j, j % 3 ? accent : 0x454c56, false)
        fine.box(13.44, 1.83, z + j, 0.22, 0.58, 0.92, shadow, 0.12)
        fine.box(13.29, 1.83, z + j, 0.06, 0.43, 0.81, j % 2 ? 0x395165 : 0x233441, 0.12)
        fine.box(14.68, 1.64, z + j, 0.45, 0.71, 0.61, 0x30353b, -0.18)
      }
    }
    const personnel = crew.build(crowdMaterial())
    personnel.name = 'Pit wall and start officials'
    personnel.position.copy(point(centre, 0))
    personnel.rotation.y = course(centre).heading + Math.PI
    personnel.visible = true
    scene.add(personnel)
    for (const y of [4.85, 8.96, 13.07]) {
      box(39.5, y, 0, 28.5, 0.49, 324, pale)
      box(25.19, y + 0.28, 0, 0.25, 0.16, 324, dark)
      box(25.22, y + 1.26, 0, 0.075, 0.079, 324, pale)
      box(25.22, y + 0.56, 0, 0.09, 0.26, 324, steel)
      if (y > 6) box(26.62, y - 0.35, 0, 2.5, 0.18, 323, dark)
      for (let z = -160; z <= 160; z += 4)
        fine.box(25.23, y + 0.82, z, 0.076, 0.91, 0.075, steel)
      if (y > 10) continue
      for (let z = -128; z <= 128; z += 64) panel(windows, 28, y + 2.05, z, 64, 3.68, -halfPi)
      for (let z = -160; z <= 160; z += 8) {
        fine.box(27.89, y + 2.04, z, 0.32, 3.68, 0.19, steel)
        fine.box(26.61, y + 3.67, z, 2.36, 0.27, 0.24, steel)
      }
      for (let z = -152; z <= 152; z += 16) {
        // Forks spring from a shared column instead of crossing in front of
        // each window. The dark transom above the forks gives a deep reveal.
        box(26.28, y + 1.02, z, 0.46, 1.86, 0.56, concrete)
        for (const side of [-1, 1]) {
          rod(26.28, y + 1.62, z, 25.84, y + 3.84, z + side * 2.76, 0.44, 0xb8b9b4)
          fine.box(25.91, y + 3.64, z + side * 2.76, 0.72, 0.33, 0.69, steel)
        }
        if ((z + 152) % 48 === 0) box(26.41, y + 2.01, z - 6, 2.94, 3.67, 0.3, concrete)
      }
    }
    box(38.55, 14.31, 0, 26.8, 0.42, 325, steel)
    panel(roof(true), 38.55, 14.56, 0, 26.8, 320, 0, -halfPi)
    for (const x of [25.17, 51.9]) {
      box(x, 14.71, 0, 0.34, 0.52, 325, steel)
      box(x, 15, 0, 0.44, 0.1, 325, pale)
      for (const y of [15.38, 15.81]) box(x, y, 0, 0.066, 0.067, 324, steel)
      for (let z = -162; z <= 162; z += 4) fine.box(x, 15.42, z, 0.074, 0.91, 0.074, steel)
    }
    for (const x of [41.1, 41.59, 42.08])
      box(x, 14.99, 0, 0.29, 0.28, 320, x === 42.08 ? 0x955340 : 0xaab2b2)
    // Mechanical bays share one kit. Low-profile curbs, rooflights and cable
    // trays remain when the high-detail fan grilles leave the visible range.
    for (let z = -144; z <= 144; z += 32) {
      box(37.4, 14.67, z, 5.35, 0.33, 6.42, dark)
      box(37.4, 14.85, z, 5.09, 0.13, 6.16, steel)
      if (plant) put(plant, 36.01, 14.92, z, 1.38, 1.34, 1.38, 0xffffff, halfPi)
      else box(36.01, 15.71, z, 2.24, 1.59, 4.9, 0xb2b7b7)
      fine.box(40.25, 15.21, z, 1.32, 0.6, 1.07, 0x818a8e)
      box(28.94, 14.78, z, 3.08, 0.53, 25.16, steel)
      box(28.94, 15.09, z, 2.82, 0.14, 24.88, 0x384c58)
      box(28.94, 15.2, z, 0.13, 0.12, 25, 0xb8c3c4)
      for (let j = -12; j <= 12; j += 2) fine.box(28.94, 15.19, z + j, 2.98, 0.12, 0.113, pale)
      for (let j = -12; j <= 12; j += 4) fine.box(41.6, 14.75, z + j, 1.83, 0.34, 0.19, dark)
      for (const j of [-8, 8]) {
        fine.box(43.46, 14.75, z + j + 0.44, 3.35, 0.42, 0.72, steel)
        fine.box(45.12, 14.94, z + j + 0.44, 1.1, 0.75, 1.1, dark)
        fine.box(45.12, 15.35, z + j + 0.44, 1.21, 0.15, 1.24, pale)
      }
    }
    for (const z of [-109, -40, 36, 96]) {
      fine.box(32.14, 14.98, z, 1.08, 0.86, 1.12, steel)
      fine.box(32.14, 16.78, z, 0.13, 3.62, 0.13, pale)
      fine.box(32.14, 18.44, z, 0.2, 0.34, 0.2, red)
      for (const dz of [-1.6, 1.6]) fine.rod(32.14, 17, z, 32.14, 14.57, z + dz, 0.055, dark)
    }
    // A recessed media gallery and two louvred stair cores interrupt the
    // repeated garage units. Balconies cast a baked gradient on the glazing.
    for (const z of [-94, 39]) {
      box(25.34,9.86,z,3.11,9.62,6.02,0x464f56)
      box(25.34,14.81,z,3.57,.34,6.45,concrete)
      box(24.3,5.14,z,1.43,.33,6.42,red)
      for (let i=-5;i<=5;i++) {
        box(23.63,9.88,z+i*.55,.37,9.18,.125,i%2 ? steel : 0xa0a39e)
        fine.box(23.411,9.88,z+i*.55,.071,9.14,.119,pale)
      }
      for (let k=0;k<4;k++) fine.box(23.74,6.54+k*2.05,z,.17,.117,6.04,shadow)
    }
    const press = site(centre-3)
    press.box(28.95,16.74,0,8.08,4.41,41.9,0x455567)
    press.box(28.17,15.21,0,10.6,.58,43.58,dark)
    press.box(28.17,18.96,0,11.05,.48,44.44,0x7b8181)
    press.box(28.12,19.23,0,11.27,.115,44.68,pale)
    press.panel(windows,24.85,17.08,0,41.93,3.12,-halfPi)
    for(const dz of [-21,21]) press.panel(windows,28.94,17.08,dz,8.17,3.08,dz<0? Math.PI:0)
    for(let i=-7;i<=7;i++) {
      press.box(24.49,17.1,2.98*i,.67,3.38,.089,steel,-.14)
      press.box(24.26,16.01,i*2.98,1.48,.14,.116,i%3===0 ? 0xadb4b5:0x69747c)
    }
    // Shield the camera tower and feed lines with the same zinc roof kit.
    for (const dz of [-109,-40,36,96]) {
      for (let k=0;k<3;k++) {
        const z = dz+1.39*k-1.8
        box(46.77,15.24,z,2.74,1.26,1.14,0x797f7f)
        fine.box(46.77,15.89,z,2.89,.127,1.26,pale)
        for (let j=-2;j<=2;j++) fine.box(45.366,15.24+j*.185,z,.15,.088,.94,shadow)
      }
    }
    const pitShade = stamp(128,1024,g => {
      const s = g.createLinearGradient(0,0,128,0)
      s.addColorStop(0,'#10192854')
      s.addColorStop(.12,'#11162793')
      s.addColorStop(.21,'#1016274e')
      s.addColorStop(.29,'#141b2b1b')
      s.addColorStop(.5,'#17243a00')
      s.addColorStop(.63,'#121d302a')
      s.addColorStop(1,'#111627c0')
      g.fillStyle=s
      g.fillRect(0,0,128,1024)
      // Contact shadows follow each pit stand, including the access break
      // beside the start box. Positive local Z is down the canvas.
      g.save()
      g.filter = 'blur(4px)'
      g.fillStyle = '#0b111ed6'
      for (let z=148; z>=-156; z-=24) {
        if (Math.abs(z-39)<9) continue
        g.fillRect(8,(156+z)*3.2,24,31)
      }
      g.fillRect(1,(160+34)*3.2,20,34)
      g.restore()
      for (let i=0;i<280;i++) {
        g.fillStyle= i%3 ? '#22253419':'#7c7a792b'
        g.fillRect(70+10*Math.sin(2.41*i),i*3.67,1.42,12)
      }
    })
    const contact = batch('Pit apron shade', plane, new T.MeshBasicMaterial({
      map: pitShade, depthWrite:false, transparent:true, polygonOffset:true,
      polygonOffsetFactor:-2, polygonOffsetUnits:-1,
    }))
    panel(contact,21,-.006,0,19.05,320,0,-halfPi)
  }

  // Project the wing footprint down the same low sunlight vector as main.ts.
  // A static decal keeps the distant shadow outside the car's small shadow map.
  const shade = stamp(1024, 512, (g) => {
    g.fillStyle = '#131e2b'
    g.filter = 'blur(3px)'
    g.scale(1024 / 154, 512 / 82)
    for (let y = 19.55; y <= 28.8; y += 0.35) {
      const radius = y < 27.5 ? 63 : 67
      g.beginPath()
      g.ellipse(29 + (y * 0.46) / 0.23, 135 - (y * 0.88) / 0.23, radius, radius * 0.29, 0, 0, 2 * Math.PI)
      g.fill()
    }
  })
  const projected = batch(
    'Skybridge shadows',
    plane,
    new T.MeshBasicMaterial({
      map: shade,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -1,
    }),
  )
  // Two enclosed elliptical bridges, each cradled on raking concrete piers.
  const glazedRing = batch(
    'Skybridge glazing',
    new T.CylinderGeometry(0.5, 0.5, 1, 128, 1, true),
    new T.MeshStandardMaterial({ map: repeat(glazing.clone(), 6), roughness: 0.26, metalness: 0.22 }),
  )
  for (const s of [centre - 132, centre + 132]) {
    const { box, put, rod, panel } = site(s)
    const ribs = site(s, 0, trim)
    panel(projected, 54, 0.009, -94, 154, 82, 0, -halfPi)
    // Recessed bridge undercroft with service conduits and inspection lights.
    for (const z of [-12, -6, 0, 6, 12]) {
      const length = 122 * Math.sqrt(1 - (z / 17) ** 2)
      ribs.box(6, 19.52, z, length, 0.16, 0.26, 0x505761)
      ribs.box(6, 19.44, z + 0.28, length, 0.09, 0.1, steel)
      if (Math.abs(z) === 6) {
        for (let x = -27; x <= 39; x += 6) {
          ribs.box(x, 19.41, z, 2.72, 0.18, 0.61, dark)
          ribs.box(x, 19.29, z, 2.42, 0.08, 0.35, 0xd4d4c5)
        }
      }
    }
    for (const x of [-40, 49]) {
      box(x, 10.6, 0, 5.6, 21.5, 8, steel)
      for (const z of [-6, 6]) {
        rod(x, 8, z / 2, x - 9, 20.1, z, 1.65, pale)
        rod(x, 8, z / 2, x + 9, 20.1, z, 1.65, pale)
      }
    }
    put(disk, 6, 20.25, 0, 123, 1.4, 34, steel)
    put(disk, 6, 21.12, 0, 129, 0.69, 36.65, pale)
    put(glazedRing, 6, 24.45, 0, 126, 6, 35.2)
    put(disk, 6, 24.63, 0, 126.6, 0.31, 35.56, dark)
    put(disk, 6, 27.48, 0, 130, 0.47, 37.4, pale)
    put(disk, 6, 28.1, 0, 134, 0.86, 39.5, steel)
    put(disk, 6, 28.65, 0, 134.3, 0.26, 39.71, pale)
    for (let i = 0; i < 96; i++) {
      const a = (i * Math.PI) / 48
      box(6 + 63.16 * Math.sin(a), 24.4, 17.71 * Math.cos(a), 0.22, 6.15, 0.22, pale)
    }
    for (let i = -8; i <= 8; i++) {
      const z = 16.9 * Math.sqrt(1 - ((6 * i) / 61) ** 2)
      box(6 * i + 6, 19.58, 0, 0.39, 0.31, z * 2, dark)
    }
  }

  const header = print('Timing bridge', bridgeFace(park.zinc))
  {
    const { box, panel, rod } = site(finish)
    const close = site(finish, 0, trim)
    const graphite = 0x25292e
    const edge = 0x87949e
    // The bridge is an open-lattice service deck. Keep daylight between
    // structural members and the backs of the separate signal pods.
    for (const x of [-11.92, 11.92]) {
      box(x, 1.21, 0, 1.48, 2.58, 1.85, concrete)
      box(x, 2.55, 0, 1.51, .12, 1.98, dark)
      for (const dx of [-.55, .55]) for (const dz of [-.71,.71]) {
        box(x+dx, 5.85, dz, .16, 6.71, .18, steel)
        box(x+dx, 2.7, dz, .29, .26, .31, dark)
      }
      for (let i = 0; i < 5; i++) {
        const dx = i % 2 ? .55 : -.55
        for (const z of [-.69,.69]) rod(x+dx,2.7+i, z,x-dx,3.7+i,z,.092,edge)
        for (const side of [-.55,.55]) rod(x+side,2.7+i,-dx*1.26,x+side,3.7+i,dx*1.26,.08,edge)
      }
      for (let i=0;i<22;i++) close.box(x,2.72+i*.296,-.85,.52,.04,.05,steel)
      for (const dx of [-.245,.245]) close.box(x+dx,5.88,-.87,.05,6.65,.05,pale)
    }
    const deck = 7.64
    for (const z of [-.83,.83]) {
      box(0,deck,z,25.31,.19,.17,edge)
      box(0,9.25,z,25.31,.128,.16,steel)
      box(0,9.34,z,25.38,.065,.22,pale)
      box(0,8.45,z,25.26,1.57,.085,graphite)
      panel(header,0,8.45,z*1.065,25.21,1.55,z>0 ? 0 : Math.PI)
      for (const y of [9.8,10.27]) box(0,y,z,25.25,.043,.045,steel)
      for (let j=-8;j<=8;j++) box(j*1.566,9.8,z,.05,1.01,.054,edge)
    }
    box(0,7.75,0,25.29,.11,1.67,graphite)
    for (let i=-12;i<=12;i++) {
      box(i,7.627,0,.082,.14,1.56,steel)
      close.rod(i,7.553,-.73,i+(i%2 ? -1:1),7.553,.73,.061,steel)
    }
    // Paired cabinets, conduit and bolt plates on either side of the bank.
    for (const y of [5.626,6.47,7.348]) {
      box(0,y,.077,3.68,.084,.18,graphite)
      close.box(0,y+.037,.17,3.68,.013,.024,edge)
    }
    for (let col=-2;col<=2;col++) {
      const x = .661 * col
      box(x,6.496,.274,.544,1.73,.204,graphite)
      box(x,6.48,.133,.414,1.48,.17,0x434b53)
      for (const dx of [-.263,.263]) close.box(x+dx,6.495,.358,.019,1.748,.064,steel)
      for (const y of [5.665,7.316]) close.box(x,y,.382,.54,.034,.021,steel)
      for (const dz of [-.01,.34]) close.box(x,7.433,dz,.128,.246,.091,steel)
      // Strain relief and the service loop behind each module.
      for (let k=0; k<8; k++) {
        const a = k*Math.PI/8, b = (k+1)*Math.PI/8
        close.rod(x+.127*Math.cos(a),5.86-.36*Math.sin(a),-.042,
          x+.127*Math.cos(b),5.86-.36*Math.sin(b),-.042,.028,0x181818)
      }
    }
    for (const side of [-1,1]) {
      for (const z of [-.37,.19]) {
        box(side*1.761,6.56,z,.077,2.06,.088,steel)
        close.box(side*1.761,7.468,z,.156,.208,.17,edge)
        close.rod(side*1.765,6.63,z,side*2.59,7.568,z,.065,steel)
      }
      box(side*1.797,6.5,-.117,.16,1.78,.61,graphite)
      for (const k of [-1,1]) {
        close.box(side*1.8,6.5+k*.658,.22,.151,.142,.04,edge)
        close.box(side*1.8,6.5+k*.658,.249,.076,.078,.027,dark)
      }
      for (let j=0; j<9; j++) close.box(side*1.89,6.16+j*.076,-.13,.043,.038,.43,dark)
      // Track condition panels above the shoulders, with individual sun hoods.
      const x = side*8.91
      box(x,6.854,-.07,1.45,1.31,.49,graphite)
      box(x,6.854,.19,1.345,1.198,.08,0x090e12)
      box(x,7.467,.283,1.45,.052,.36,steel)
      for(let k=0;k<7;k++) close.box(x,6.39+k*.154,.238,1.31,.012,.032,0x24282b)
    }
    // Marshal's rostrum over the pit wall with a slatted deck and a light
    // polycarbonate shelter. Clear the road, the access stairs and the fence.
    const x=12.82, z=3.62
    box(x,4.85,z,3.14,.24,4.73,graphite)
    box(x,4.92,z,3.25,.085,4.82,pale)
    box(x,5.41,z,3.12,.85,4.71,0x384653)
    box(x,5.815,z,3.19,.086,4.82,0xb0342c)
    for(const dz of [-2.11,0,2.11]) {
      box(x+.98,2.41,z+dz,.161,4.72,.18,steel)
      rod(x+.94,2.81,z+dz,x-1.41,4.73,z+dz,.17,steel)
      for(const dx of [-1.41,1.41]) box(x+dx,6.423,z+dz,.091,1.81,.083,edge)
    }
    box(x,7.23,z,3.64,.144,5.16,pale,-.043)
    box(x,7.146,z,3.53,.056,5.06,graphite,-.043)
    for (const dz of [-1.5,-.5,.5,1.5]) {
      close.box(x-.69,6.11,z+dz,.19,.49,.79,0x151c27,-.17)
      close.box(x-.33,5.88,z+dz,.82,.07,.94,steel)
    }
    for (let j=0;j<14;j++) close.box(x+.88,4.68-j*.336,z+2.55+j*.31,.87,.094,.36,steel)
    for(const dx of [.42,1.34]) for(const h of [4.53,5.54])
      rod(x+dx,h,z+2.45,x+dx,h-4.45,z+6.67,.068,edge)
    displayGrid = signalBank(scene,park.zinc)
  }
  const paint = batch(
    'Grid slots',
    plane,
    new T.MeshStandardMaterial({
      color: 0xe1e1d8,
      roughness: 0.97,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  for (let i = 0; i < 24; i++) {
    const { panel } = site(finish - 5 - i * 8, i % 2 === 0 ? -3.25 : 3.25)
    panel(paint, 0, 0.006, 0, 2.68, 0.13, 0, -halfPi)
    for (const x of [-1.28, 1.28]) panel(paint, x, 0.006, 0.62, 0.12, 1.12, 0, -halfPi)
  }
  // Braking references measured back from the five major corner entries.
  for (const metres of [200, 150, 100, 50]) {
    const sign = print(
      'Distance ' + metres,
      stamp(384, 256, (g) => {
        g.fillStyle = '#222529'
        g.fillRect(0, 0, 384, 256)
        g.fillStyle = '#fffef1'
        g.fillRect(8, 8, 368, 240)
        g.fillStyle = '#191b1e'
        g.font = 'bold 208px "Arial Black", Arial, sans-serif'
        g.textAlign = 'center'
        g.fillText(String(metres), 192, 202, 340)
      }),
    )
    for (const [entry, side] of [
      [635, -1],
      [1695, -1],
      [3251, 1],
      [4927, -1],
      [5304, 1],
    ]) {
      const s = entry - metres,
        c = course(s)
      const offset = side * (.4 + (side < 0 ? c.leftWall : c.rightWall))
      const { panel, box } = site(s, offset)
      box(0, 1.88, 0, 0.13, 3.85, 0.13, dark)
      box(-side, 3.15, 0, 2.04, 1.35, 0.16, steel)
      panel(sign, -side, 3.15, 0.095, 2.04, 1.35)
    }
  }

  // Two ranks of thirteen 32 x 28 m lotus-leaf membranes flank the hairpin.
  // The alternating heights let neighbouring canopies overlap without clipping.
  const leaf = batch(
    'Cantilever membranes',
    new T.LatheGeometry(
      [
        new T.Vector2(0, -0.65),
        new T.Vector2(0.12, -0.33),
        new T.Vector2(0.3, 0.02),
        new T.Vector2(0.5, 0.35),
      ],
      32,
    ),
    new T.MeshStandardMaterial({ color: 0xe2e1d5, side: T.DoubleSide, roughness: 0.87 }),
  )
  for (const s of [4740, 5143]) {
    stand(s, -17, 4, 24, 13)
    const { box, rod, put } = site(s, -29)
    for (let i = -6; i <= 6; i++) {
      const z = 22 * i,
        y = 21.6 + 2.5 * Math.abs(i % 2)
      put(leaf, 0, y, z, 32, 1.9, 28)
      box(-12.6, y / 2, z, 1.16, y, 1.17, pale)
      rod(-12.6, 12, z, 0, y - 1.27, z, 0.61, steel)
      rod(-12.6, y - 2.3, z, 0, y - 1.29, z, 0.48, pale)
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8
        rod(0, y - 1.25, z, 15.88 * Math.cos(a), y + 0.58, z + 13.89 * Math.sin(a), 0.12, steel)
      }
    }
  }
  for (const [s, bays] of [
    [517, 3],
    [1647, 2],
    [3150, 2],
  ]) {
    stand(s, -19, bays, 18.5, 10)
    const { box, rod } = site(s)
    box(-29, 16.3, 0, 23, 0.39, bays * 64 + 3, pale, 0.072)
    box(-17.56, 17.03, 0, 0.25, 0.61, bays * 64 + 3, steel)
    for (let z = -32 * bays; z <= 32 * bays; z += 16) {
      box(-38, 7.75, z, 0.42, 15.56, 0.42, steel)
      rod(-38, 13.05, z, -17.6, 16.85, z, 0.26, dark)
    }
  }

  // Two straight spectator terraces tangent to the *outside* of the spiral.
  // A stepped skyline, a spine of tent peaks and a pole truss at each end.
  const peak = batch('Hospitality marquees', new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1, false, Math.PI/4), metal)
  for (const station of [587, 640]) {
    const at = finish + station
    stand(at, -47, 1, 17, 9, 1.65)
    const { box, rod, put, reserve, panel } = site(at, -47)
    const frame = new T.Matrix4().makeRotationY(course(at).heading).setPosition(point(at, -47))
    for (let i = -32; i <= 32; i += 6) {
      const front = new T.Vector3(0,0,i).applyMatrix4(frame)
      const back = new T.Vector3(-21,0,i).applyMatrix4(frame)
      shadeGround(front.x, front.z, 23, .87)
      shadeGround(back.x, back.z, 26, .92)
    }
    reserve(-22, 64)
    box(-19.5, 3.4, 0, 7.5, 14.1, 64, 0x586267)
    box(-19.5, 10.55, 0, 7.8, .34, 64.4, pale)
    panel(windows, -15.93, 12.02, 0, 63.9, 2.55, halfPi)
    for (let z = -28; z <= 28; z += 8) {
      box(-19.45, 11.83, z, 6.96, 2.83, 7.94, 0x4c5455)
      box(-19.45, 13.33, z, 8.53, .36, 8, pale)
      put(peak, -19.45, 15.14, z, 8.53, 3.34, 7.99, 0xf8f6ed)
      box(-15.8, 11.93, z - 4, .22, 2.66, .19, pale)
    }
    for (const z of [-31.7, 31.7]) {
      for (const x of [-1.2, -.46]) box(x, 7.9, z, .135, 16, .135, steel)
      for (let k = 0; k < 12; k++) {
        const x = k % 2 ? -1.2 : -.46
        rod(x, 1.2 + k*1.2, z, -1.66 - x, 2.4 + k*1.2, z, .084, steel)
      }
      box(-.81, 15.54, z, .58, 1.75, 4.14, dark)
      for (let j = -1.6; j <= 1.61; j += .8) box(-.45, 15.54, z+j, .24, 1.42, .69, 0xe7dfbf, -.19)
    }
    // A sunken service road runs between the grandstand and the barriers.
    box(5.3, -2.3, 0, 8, 4.6, 65, 0x53565b)
    box(1.43, .14, 0, .27, .44, 65, pale)
    for (let i = -30; i < 32; i += 5) box(7.5, .025, i, .14, .023, 2, 0xbebbaa)
  }
  const access = site(finish + 613, -50)
  access.box(-8,-2.24,0,36,4.45,21,0x545858)
  access.box(-10,1.64,0,11.5,3.66,7,0x62686e)
  access.box(-10,3.55,0,12,.29,7.5,pale)
  access.panel(windows,-4.2,2.42,0,7,1.65,halfPi)
  access.box(-4.07,1.23,0,.27,.33,7,red)
  access.reserve(-10,20)
  // Reject potential sites against the whole lap, including the opposing
  // straights and the loops of the two tightening-radius corners.
  const route = Array.from({ length: Math.ceil(lap / 4) }, (_, i) => {
    const c = course(i * 4)
    const radius = Math.max(c.leftWall, c.rightWall) + 7
    return { x: c.x, z: c.z, exclusion: radius * radius }
  })
  function clear(p: T.Vector3, radius: number) {
    return (
      route.every((q) => (p.x-q.x)**2 + (p.z-q.z)**2 > Math.max(radius * radius, q.exclusion)) &&
      occupied.every((q) => p.distanceToSquared(q) > 26 * 26)
    )
  }
  for (let s = 408; s < lap - 65; s += 125) {
    const c = course(s)
    const d = c.bendRadius < 0 ? -Math.max(16, c.leftWall + 6) : Math.max(16, c.rightWall + 6)
    const p = point(s, d)
    if (!clear(p, 14)) continue
    occupied.push(p)
    const { box, rod } = site(s, d)
    const foundation = Math.max(0, p.y - terrain(p.x, p.z)) + .3
    box(0, 0.71 - foundation/2, 0, 3.52, 1.52 + foundation, 4.81, steel)
    box(0, 2.46, 0, 3.48, 2.06, 4.73, 0x33404c)
    box(0, 3.59, 0, 4.08, 0.23, 5.26, pale)
    box(0, 3.37, 0, 3.82, 0.19, 5.08, 0xe96b2b)
    box(0, 5.9, 2, 0.08, 5.8, 0.08, dark)
    for (const z of [-2.32, 0, 2.32]) box(0, 2.42, z, 3.62, 1.97, 0.13, pale)
    if (random() < 0.6) {
      box(0, 8.8, -3.17, 0.23, 17.74, 0.23, steel)
      rod(0, 15.77, -3.17, -Math.sign(d) * 1.7, 17.64, -3.17, 0.15, steel)
      box(0, 17.6, -3.17, 3.58, 0.15, 0.17, dark)
      box(-Math.sign(d) * 1.7, 17.89, -3.17, 0.49, 0.32, 0.85, pale)
    }
  }
  // Low service sheds and a few groups of apartment blocks beyond the circuit.
  const world = site(100)
  const buildings = [6, 11, 17].map(floors => batch('Residential glazing', cube,
    new T.MeshStandardMaterial({ map: towerGlass(floors, park.facade), metalness: 0.13, roughness: 0.56 })))
  for (const [x, z] of [
    [-236, -280],
    [54, -846],
    [749, -827],
    [1068, -87],
    [376, 416],
    [-483, 520],
    [-530, 119],
  ]) {
    for (let j = 0; j < 10; j++) {
      const px = x + 34 * ((j % 5) - 2)
      const pz = z + 57 * Math.floor(j / 5) + random() * 17
      const p = new T.Vector3(px, 0, pz)
      if (!clear(p, 80)) continue
      occupied.push(p)
      const height = 15 + 3 * Math.floor((x < 0 ? 12 : 16) * random()),
        w = 14 + 12 * random()
      const tint = random() < 0.52 ? 0xc6d1d5 : 0xf5e2cc
      const facade = buildings[height < 28 ? 0 : height < 45 ? 1 : 2]
      world.put(facade, px, height / 2, pz, w, height + 0.2, 19, tint)
      world.box(px, height, pz, w + 0.74, 0.87, 19.83, steel)
      world.box(px, height + 1.4, pz, w * 0.52, 3.1, 9, 0x898d8d)
      const offset = (j % 2 ? 1 : -1) * w * 0.28
      world.box(px + offset, height * 0.52, pz - 8, w * 0.21, height * 1.05, 5.3, 0x949da1)
      world.box(px - offset, height * 0.52, pz + 8, w * 0.18, height * 1.05, 5.3, 0x9c9e9e)
      if (j % 3 === 0) {
        world.box(px, height + 4.26, pz, w * 0.33, 2.94, 6, dark)
        world.box(px, height + 8.48, pz, 0.37, 9.9, 0.37, steel)
      }
    }
  }
  // Stagger the lower roofs behind the two ends of the stand. Keep these
  // landmarks away from the hairpins and reuse the residential glazing.
  for (const [x, z, w, height] of [
    [-224, -578, 34, 29], [-194, -615, 23, 39], [-161, -617, 23, 31],
    [144, -787, 39, 34], [184, -769, 32, 49], [216, -740, 18, 43],
    [243, -714, 29, 62], [274, -721, 24, 56], [315, -774, 31, 39],
    [366, -705, 48, 27], [395, -759, 34, 45],
  ]) {
    const p = new T.Vector3(x, 0, z)
    if (!clear(p, 73)) continue
    occupied.push(p)
    world.put(buildings[height < 38 ? 1 : 2], x, height / 2, z, w, height + 0.3, 22, 0xd8d7cb)
    world.box(x, height, z, w + 1.2, 1.25, 23, steel)
    world.box(x - w / 6, height + 1.5, z, w / 2, 4, 12, 0x929898)
  }
  // Hospitality and service buildings between the pit lane and the infield
  // loop. Leave a tree-lined gap between blocks instead of closing the view.
  for (const [x, z, floors] of [[133, -308, 5], [157, -221, 4], [173, -141, 3], [108, -107, 3]]) {
    const p = new T.Vector3(x, 0, z)
    if (!clear(p, 58)) continue
    for (let dz = -30; dz <= 30; dz += 15) occupied.push(new T.Vector3(x, 0, z + dz))
    const h = 4 * floors
    world.box(x, h / 2, z, 24, h + 0.15, 63.9, concrete)
    world.box(x - 1, h + 0.17, z, 29, 0.66, 66, pale)
    world.box(x + 4, h + 1.2, z, 6, 2.1, 21, steel)
    world.box(x + 4, h + 2.28, z, 6.5, 0.2, 21.5, pale)
    for (let i = 0; i < floors; i++) {
      world.panel(windows, x - 12.08, i * 4 + 2, z, 64, 3.64, -halfPi)
      world.box(x - 12.4, i * 4 + 3.8, z, 3.5, 0.32, 65, i === floors - 1 ? red : pale)
    }
    for (let j = -32; j <= 32; j += 8)
      world.box(x - 13.32, h / 2, z + j, 0.48, h, 0.56, pale)
    world.put(buildings[0], x, h / 2, z + 32, 22.85, h - 0.2, 0.5)
  }
  for (const [s, d] of [
    [1250, 72],
    [1932, -78],
    [2250, 104],
    [2484, -83],
    [2975, -74],
    [3745, -77],
    [4370, -69],
    [5010, -118],
  ]) {
    const p = point(s, d)
    if (!clear(p, 58)) continue
    const { box, reserve, panel } = site(s, d)
    reserve(0, 65)
    const base = Math.max(0, p.y) + .25
    box(0, 4.5-base/2, 0, 23, 9.2+base, 64, 0x9b9e9d)
    box(0, 9.13, 0, 24.8, 0.42, 66, 0xd4d2c7)
    for (const side of [-1, 1]) {
      panel(windows, side * 11.56, 7.25, 0, 64, 2.45, side * halfPi)
      for (let j = -28; j <= 28; j += 8) box(side * 11.53, 2.25, j, 0.1, 4.6, 7.4, 0x465062)
    }
  }

  const grove = park.gardens && gardens(park.gardens)
  const trees = grove
    ? grove.trees.map(geo => batch('Tree line', geo, grove.material))
    : [0, 1, 2].map((shape) => print('Tree line', treeMap(shape, crown), 0.36))
  const hedge = grove ? batch('Low planting',grove.hedge,grove.material) : trees[2]
  function plantTree(shape: number, x: number, y: number, z: number, w: number, h: number, tint: number, yaw: number) {
    if (grove) world.put(trees[shape], x, y + h/2 - .21, z, w, h, w*.93, tint, yaw)
    else for (const angle of [yaw, yaw + halfPi])
      world.put(trees[shape], x, y + h/2 - .17, z, w, h, 1, tint, angle)
  }
  const shadeMap = stamp(64, 64, (g) => {
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, '#192029d4')
    gradient.addColorStop(0.33, '#16202b82')
    gradient.addColorStop(1, '#16202b00')
    g.fillStyle = gradient
    g.fillRect(0, 0, 64, 64)
  })
  const roots = batch('Under the trees', plane, new T.MeshBasicMaterial({
    map: shadeMap, transparent: true, depthWrite: false, opacity: 0.74,
  }))
  const tints = [0xf4f1da, 0xebf6ee, 0xf9da9f, 0xe7ebcb, 0xc9ddc7]
  for (let s = 0; s < lap; s += 7 + random() * 4) {
    for (const side of [-1, 1]) {
      const grove = Math.sin(s / 84 + side * 0.8)
      for (let row = 0; row < 2; row++) {
        if (grove < -0.48 && row === 0) continue
        const d = side * (32 + row * 47 + random() * 27 + 17 * Math.sin(s / 146))
        const p = point(s + 5 * random(), d)
        if (Math.abs(p.x - 79) < 53 && Math.abs(p.z + 593) < 29) continue
        if (!clear(p, 24)) continue
        const y = terrain(p.x, p.z)
        const shape = Math.floor(3 * random())
        const height = (shape === 0 ? 12 : 7.8) + 8 * random() + 3 * row
        const width = height * ([0.56, 0.95, 1.18][shape] + 0.18 * random())
        const tint = tints[Math.floor(tints.length * random())]
        const yaw = Math.PI * random()
        plantTree(shape,p.x,y,p.z,width,height,tint,yaw)
        world.put(roots, p.x, y + 0.025, p.z, width * 1.3, width * 1.07, 1, 0xffffff, yaw, -halfPi)
        if (!row && random() < 0.73) {
          const shrubs = 2 + Math.floor(random() * 3)
          for (let j = 0; j < shrubs; j++) {
            const x = p.x + 6 * (random() - 0.5)
            const z = p.z + 8 * (random() - 0.5)
            const h = 1.2 + 1.7 * random()
            world.put(hedge, x, terrain(x,z) + h*.38, z, 6 + 5 * random(), h, 1, 0xe2dea9, yaw + j * 1.24)
          }
        }
      }
    }
  }
  // Overlap varied crowns in uneven belts. Reuse all three tree batches.
  // Darken the ground below each canopy once, without extra shadow casters.
  const belt = (a: number, b: number, x: number, z: number, rows: number) => {
    const length = Math.hypot(x-a, z-b), ux = (x-a)/length, uz = (z-b)/length
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < length; k += 4 + random() * 5) {
        const offset = row * 8 + 8 * random() + 6 * Math.sin(k / 33)
        const px = a + ux*k - uz*offset, pz = b + uz*k + ux*offset
        if (!clear(new T.Vector3(px, 0, pz), 21)) continue
        const y = terrain(px,pz)
        const shape = Math.floor(3 * random())
        const h = 11.6 + 3.9 * Math.sin(k/26 + row) + 8 * random() + 1.8 * row
        const w = h * (shape === 0 ? .61 : .94 + .27 * random())
        const tint = [0x94b295, 0xd4cf90, 0x879e82, 0xbcce93, 0xb3c097][Math.floor(5*random())]
        const yaw = random() * Math.PI
        plantTree(shape,px,y,pz,w,h,tint,yaw)
        const verge = 1.75 + 1.87*random()
        world.put(hedge, px+1, y+.4*verge, pz+2, 13, verge, 1, 0xc5ca98, yaw + .31)
        shadeGround(px, pz, 20, .82)
      }
    }
  }
  belt(-82,-250,-82,-624,3)
  belt(-117,-622,4,-721,4)
  belt(-39,-740,289,-746,3)
  belt(152,-671,227,-590,3)
  belt(285,-575,487,-664,2)
  belt(18,-381,206,-402,2)
  belt(210,-395,293,-478,2)
  if (grove) {
    // Breaks in the planted strip line up with the terrace access gates.
    const apron = site(centre)
    for (let z=-154;z<160;z+=8) {
      if (Math.abs(z-34)<6 || (z+154)%32===0) continue
      for (const side of [-1,1]) {
        const h = .63 + .27 * random()
        apron.put(hedge,-13.76+side*.32,h*.43,z,7.94,h,1,0xe0e3ba,halfPi+side*.065)
      }
    }
  }
  flush.forEach((add) => add())
  updateShanghai(point(100, 0))
}
