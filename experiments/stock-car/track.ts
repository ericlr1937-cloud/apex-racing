import * as T from 'three'
import { course, width, lap, half, straight, finish, isRoadCourse, trackId } from './race'
import { shanghai, type ParkImages } from './shanghai'
import { quays } from './quays'
import { harbourAsphalt } from './quays-paving'
import { shanghaiKerb } from './shanghai-profile'
import { apex } from './replay-path'
import { buildVenue, venues, type Venue } from './venues'
import { scenery } from './scenery'
import { indianapolis } from './ims-venue'
import { quality } from './quality'
import { wet, fenceShade } from './weather'
import { reflectedLight } from './reflections'
import { detail, type Surfaces } from './surfaces'

const trackMaps = new Set<T.CanvasTexture>()
let buildingTrack = false
const largeMaps = new Set<WeakRef<T.CanvasTexture>>()
const originals = new WeakMap<T.CanvasTexture, HTMLCanvasElement>()
function resizeMap(tex: T.CanvasTexture, canvas: HTMLCanvasElement) {
  const reduced = quality.level === 'standard'
  if ((tex.image !== canvas) === reduced) return
  let next = canvas
  if (reduced) {
    next = document.createElement('canvas')
    next.width = canvas.width / 2
    next.height = canvas.height / 2
    const g = next.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(canvas, 0, 0, next.width, next.height)
  }
  tex.dispose()
  tex.image = next
  tex.needsUpdate = true
}
export function refreshMaps() {
  for (const ref of largeMaps) {
    const tex = ref.deref()
    if (tex) resizeMap(tex, originals.get(tex)!)
    else largeMaps.delete(ref)
  }
}
// Dispose the circuit's generated maps (including the onBeforeCompile wear
// uniform) without disturbing the shared asphalt set, car, HUD or garage.
export function clearTrackMaps() {
  for (const ref of largeMaps) {
    const tex = ref.deref()
    if (!tex || trackMaps.has(tex)) largeMaps.delete(ref)
  }
  for (const tex of trackMaps) {
    originals.delete(tex)
    tex.dispose()
  }
  trackMaps.clear()
}

export function point(s: number, d: number, h = 0) {
  return roadPoint(course(s), d, h)
}
function roadPoint(c: ReturnType<typeof course>, d: number, h: number) {
  const dx = d * Math.cos(c.bank) - h * Math.sin(c.bank)
  return new T.Vector3(
    c.x + dx * Math.cos(c.heading),
    c.height + d * Math.sin(c.bank) + h * Math.cos(c.bank),
    c.z - dx * Math.sin(c.heading)
  )
}

// Only the final-turn insert resolves the corners between surveyed chords.
// Smooth in plan view, leaving elevation, camber and vehicle physics alone.
function bendSurvey(s: number, centre: number) {
  const c = course(s)
  const blend = 1 - T.MathUtils.smoothstep(Math.abs(s - centre), 49, 65)
  if (!blend) return c
  let x = 0, z = 0, left = 0, right = 0, angle = 0, weight = 0
  for (let j = Math.floor(s) - 8; j <= Math.floor(s) + 8; j++) {
    const sample = course(j)
    const w = Math.exp(-((j - s) ** 2) / 8)
    const yaw = sample.heading - c.heading
    x += w * (sample.x - c.x)
    z += w * (sample.z - c.z)
    angle += w * Math.atan2(Math.sin(yaw), Math.cos(yaw))
    left += w * (sample.left - c.left)
    right += w * (sample.right - c.right)
    weight += w
  }
  const scale = blend / weight
  c.x += scale * x
  c.z += scale * z
  c.heading += scale * angle
  c.left += scale * left
  c.right += scale * right
  return c
}
export function stamp(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const tex = new T.CanvasTexture(canvas)
  if (buildingTrack) trackMaps.add(tex)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  // Only static atlases use stamp(). Retain the source for lossless return
  // to high/cinema, and release old GPU storage before a size change.
  if (w * h >= 1024 * 1024) {
    originals.set(tex, canvas)
    largeMaps.add(new WeakRef(tex))
    resizeMap(tex, canvas)
  }
  return tex
}
function repeat(tex: T.Texture) {
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  return tex
}

// Linear control texture. G stores the roadbed, R-G is the paint coverage,
// B-G the white paint coverage. Channel differences survive mipmap filtering.
function wear(paving?: HTMLCanvasElement) {
  const w = 1536,
    h = 4096
  // The asphalt itself has its own 1K PBR texture set. This secondary map
  // only modulates long-scale wear and paint coverage.
  const map = stamp(w / 2, h / 2, (g) => {
    g.scale(0.5, 0.5)
    if (trackId === 'quays') return harbourAsphalt(g,w,h,paving)
    let seed = 507
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const x = (d: number) => w * (0.5 + d / (2 * width))
    const slab = (a: number, b: number, color: string) => {
      g.fillStyle = color
      g.fillRect(x(a), 0, x(b) - x(a), h)
    }
    slab(-width, width, '#acacac')
    slab(-width, -7.41, '#cbcbcb')
    slab(7.83, width, '#bababa')
    slab(-3.26, 2.28, '#b8b8b8')
    // The 30 m aerial survey spans half a wear tile, independently of the
    // fine 2 m aggregate. Apply it before the lane/paint masks are encoded.
    detail(g, paving, w, h, h / 2, 0.95)
    // Paving joins, sealant, weathered edges and successive surface repairs.
    for (const d of [-7.41, -3.26, 2.28, 7.83]) {
      slab(d, d + 0.028, '#606060')
      slab(d - 0.12, d + 0.12, '#18171818')
    }
    for (let i = 0; i < 410; i++) {
      const u = rand() * w,
        v = rand() * h,
        r = 8 + 98 * rand()
      const patch = g.createRadialGradient(u, v, 0, u, v, r)
      patch.addColorStop(0, rand() < 0.6 ? '#1d191a25' : '#fffefe27')
      patch.addColorStop(1, '#0000')
      g.fillStyle = patch
      g.fillRect(u - r, v - r, 2 * r, 2 * r)
    }
    g.lineCap = 'round'
    for (let i = 0; i < 60; i++) {
      let u = w * rand(),
        v = h * rand()
      const drift = rand() * 11 - 5
      g.beginPath()
      g.moveTo(u, v)
      for (let j = 0; j < 23; j++) {
        u += drift + rand() * 9 - 4.5
        v += rand() * 10 - 1.5
        g.lineTo(u, v)
      }
      g.strokeStyle = '#17151546'
      g.lineWidth = 0.7 + 1.6 * rand()
      g.stroke()
    }
    // Layer faint, overlapping wheel paths instead of parallel ribbons for the whole lap.
    for (let i = 0; i < 190; i++) {
      const u = x((rand() - 0.5) * 11.8),
        v = rand() * h
      const bend = rand() * 74 - 37,
        length = 90 + 1300 * rand()
      const ink = g.createLinearGradient(0, v, 0, v + length)
      ink.addColorStop(0, '#1a1a1a00')
      ink.addColorStop(0.46, i % 6 ? '#1a1a1a25' : '#16161458')
      ink.addColorStop(1, '#1a1a1a00')
      g.strokeStyle = ink
      for (const track of [-66, 66]) {
        for (let rib = -2; rib <= 2; rib++) {
          const start = u + track + rib * 4.7
          g.beginPath()
          g.moveTo(start, v)
          g.quadraticCurveTo(start + bend, v + length / 2, start + bend * 0.73, v + length)
          g.lineWidth = 2.7 + rand() * 2.5
          g.stroke()
        }
      }
    }
    // An open shoulder, two continuous safety lines, and short lane guides.
    for (const side of [-1, 1]) {
      if (isRoadCourse) continue
      const paint = side === 1 ? '#ff00ff' : '#ff0000'
      const d = side * 7.48
      slab(d - 0.08, d + 0.08, paint)
      if (side < 0) slab(d - 0.35, d - 0.25, paint)
      for (let i = 0; i < 8; i++) {
        g.fillStyle = '#ce00ce'
        g.fillRect(x(side * 2.55) - 4, (i * h) / 8, 8, 121)
      }
      const occlusion = g.createLinearGradient(x(side * width), 0, x(side * (width - 0.9)), 0)
      occlusion.addColorStop(0, '#181612cc')
      occlusion.addColorStop(0.28, '#18161244')
      occlusion.addColorStop(1, '#18161200')
      g.fillStyle = occlusion
      g.fillRect(x(side * width), 0, -side * 80, h)
    }
    for (let i = 0; i < 21000; i++) {
      const d = i % 3 ? (rand() < 0.5 ? -1 : 1) * (6 + 3.4 * rand()) : 18 * rand() - 9
      g.fillStyle = rand() < 0.85 ? '#14141688' : '#f8f8f744'
      g.fillRect(x(d), rand() * h, rand() * 3.4, 1 + 5 * rand())
    }
  })
  map.colorSpace = T.NoColorSpace
  return repeat(map)
}

export function track(
  scene: T.Scene,
  diffuse: T.Texture,
  normal: T.Texture,
  arm: T.Texture,
  photos: Surfaces = {},
  data?: Uint8Array,
  crown?: HTMLImageElement,
  pitKit?: T.BufferGeometry,
  park?: ParkImages,
) {
  buildingTrack = true
  try {
    return buildTrack(scene, diffuse, normal, arm, photos, data, crown, pitKit, park)
  } finally {
    buildingTrack = false
  }
}

function buildTrack(
  scene: T.Scene,
  diffuse: T.Texture,
  normal: T.Texture,
  arm: T.Texture,
  photos: Surfaces,
  data?: Uint8Array,
  crown?: HTMLImageElement,
  pitKit?: T.BufferGeometry,
  park?: ParkImages,
) {
  const venue = venues[trackId]
  const harbour = trackId === 'quays'
  // Blend the distant panorama into the same haze as the geometry near the
  // horizon. This shell never affects reflections, cockpit lighting or the yard.
  if (photos.paving && trackId !== 'monza' && !harbour) {
    const horizon = new T.Mesh(
      new T.SphereGeometry(1, 24, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: { mist: { value: new T.Color(venue === venues.sakhir ? 0xe7b282 : 0xc7b8ac) } },
        vertexShader: `
        varying float elevation;
        void main(){
          elevation=position.y;
          vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position=p.xyww;
        }`,
        fragmentShader: `
        uniform vec3 mist;
        varying float elevation;
        void main(){
          gl_FragColor=vec4(mist,.49*exp(-max(0.,elevation)*9.5));
          #include <colorspace_fragment>
        }`,
      })
    )
    horizon.frustumCulled = false
    horizon.renderOrder = -10
    scene.add(horizon)
  }
  const tiles = (count: number) => (venue || harbour ? Math.round((count * lap) / 5442) : count)
  diffuse.colorSpace = T.SRGBColorSpace
  const road = new T.MeshStandardMaterial({
    map: repeat(diffuse),
    normalMap: repeat(normal),
    normalScale: new T.Vector2(0.88, 0.88),
    roughnessMap: repeat(arm),
    roughness: 0.98,
    aoMap: arm,
    aoMapIntensity: 0.82,
    color: photos.paving ? new T.Color().setRGB(2.03, 2.72, 2.92) : new T.Color().setRGB(1.55, 2.0, 2.09),
  })
  const surface = wear(photos.paving)
  const sic = trackId === 'shanghai'
  road.customProgramCacheKey = () => harbour ? 'harbour-asphalt' : sic ? 'shanghai-groove' : 'circuit'
  if (harbour) {
    road.normalScale.set(1.73,1.73)
    road.color.setRGB(2.83,3.84,4.35)
  }
  // Paint, polished rubber and exposed stone share the same
  // normals, camera shadows and banked mesh; there are no floating decal edges.
  road.onBeforeCompile = (shader) => {
    if (sic) {
      shader.vertexShader = 'attribute float lineOffset; varying float vLine;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLine=lineOffset;')
      shader.fragmentShader = 'varying float vLine;\n' + shader.fragmentShader
    }
    shader.uniforms.trackSurface = { value: surface }
    shader.uniforms.rainLevel = wet
    shader.fragmentShader =
      'uniform sampler2D trackSurface;uniform float rainLevel;\n' +
      shader.fragmentShader
        .replace('#include <envmap_physical_pars_fragment>', reflectedLight(shader.uniforms, undefined, true))
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec3 roadLayer = texture2D(trackSurface, vMapUv / vec2(6., 24.)).rgb;
        float paint = saturate(roadLayer.r - roadLayer.g);
        float white = clamp(roadLayer.b - roadLayer.g, 0.0, paint);
        float base = roadLayer.g + 0.65 * paint;
        float polish = smoothstep(0.0, 0.7, base);
        diffuseColor.rgb *= pow(base * 1.5, 1.65);
        ${harbour ? `
        // The lane paint and repairs share the same geometry as the road.
        // Distinct frequencies keep the scan from reading as 2.5 m squares.
        float metres = (vMapUv.x-3.)*2.5;
        float chippings = texture2D(map,mat2(.8,-.6,.6,.8)*vMapUv*.49).g;
        float rolled = smoothstep(.002,.031,chippings);
        float breaks = texture2D(map,vMapUv*vec2(.14,.077)).g;
        float exposed = smoothstep(.005,.024,breaks);
        float joints = 1.-smoothstep(.36,.57,base);
        float tyrePath = abs(abs(metres)-1.875);
        tyrePath = min(tyrePath,abs(abs(metres)-5.625));
        float rut = 1.-smoothstep(.09,.62,abs(tyrePath-.81)+.1*(exposed-.5));
        float wearMask = (.75+.4*rolled)*(.79+.39*exposed);
        paint *= .66+.38*rolled;
        white = min(white,paint);
        diffuseColor.rgb *= (1.-.09*rut) * wearMask;
        polish = clamp(.61+.46*rolled+.24*exposed-.39*rut-.25*joints,0.,1.);
        ` : ''}
        vec3 pigment = white * vec3(1., 0.96, 0.86) + (paint - white) * vec3(1., 0.54, 0.03);
        diffuseColor.rgb += (0.42 + 4.8 * diffuseColor.g) * pigment;
        float puddle = texture2D(map,vMapUv * vec2(.23,.16)).g;
        ${sic ? `
        float lateral = abs(vLine) + .29*(base - .6);
        float groove = (1. - smoothstep(.8,2.7,lateral))*.63 +
          .37*(1. - smoothstep(.09,.61,abs(lateral-.83)));
        diffuseColor.rgb *= 1.12 - groove*.28;
        polish *= 1. - groove*.6;
        ` : ''}
        float moisture=rainLevel*(.6+.4*smoothstep(.012,.053,puddle));
        ${harbour ? `
        float basin = smoothstep(.01,.021,breaks+.004*rut+.004*joints-.004*rolled);
        moisture=rainLevel*(.34+.66*basin);
        ` : ''}
        diffuseColor.rgb *= 1.-.52*moisture;
      `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor *= mix(0.81, 1.035, polish) - 0.12 * paint;
        ${harbour ? 'roughnessFactor *= .86+.12*rolled-.086*rut+.085*exposed;' : ''}
        roughnessFactor = mix(roughnessFactor, .11+.09*polish,moisture);
      `
        )
        // Break up horizontal bands in the scan at grazing incidence. Rotate
        // both the sample coordinates and the resulting tangent-space slope.
        .replace(
          '#include <normal_fragment_maps>',
          `
          mat2 first=mat2(.8,.6,-.6,.8);
          mat2 second=mat2(.6,-.8,.8,.6);
          vec2 grain=(texture2D(normalMap,first*vNormalMapUv).rg*2.-1.)*first;
          vec2 grit=(texture2D(normalMap,second*vNormalMapUv*1.64+.37).rg*2.-1.)*second;
          vec2 slope=(grain*.52+grit*.48)*normalScale;
          ${harbour ? 'slope *= 1.44-.44*rut-.36*paint-.30*joints;' : ''}
          normal=normalize(tbn*vec3(slope*(1.-moisture*.83),1.));
        `
        )
  }
  // Every full-length flat strip has identical topology. One shared
  // dynamic index buffer selects sectors in each view without splitting the
  // track into hundreds of meshes. All of these strips only receive shadows.
  const ribbons: T.BufferGeometry[] = []
  const carriageway: T.BufferGeometry[] = []
  const lanes = 6
  const closeBend = sic && scene.userData.impulseBend === true
  const bendCentre = lap + finish - 268
  const strip = (
    material: T.Material,
    a: number,
    b: number,
    h: number,
    h2 = h,
    repeats = 1,
    tiles = 1,
    start = 0,
    len = lap,
    wall = 0
  ) => {
    const baseSteps = Math.ceil(len / 1.35)
    const stations: number[] = []
    if (closeBend) {
      // Keep every original station outside the insert. All layers, including
      // short braking decals, share the same sampling rule and UV distances.
      for (let i = 0; i < baseSteps; i++) {
        const n = Math.abs(start + (i + .5) * len / baseSteps - bendCentre) < 67 ? 8 : 1
        for (let k = 0; k < n; k++) stations.push((i + k/n) / baseSteps)
      }
      stations.push(1)
    }
    const steps = closeBend ? stations.length - 1 : baseSteps
    // The road twists while the banking changes. Interpolating a single triangle
    // across all 18.8 m would put its centre several cm off the tyre contact plane.
    // Narrow longitudinal strips limit UV shear on the inside of a turn.
    // The boulevard surface keeps a separate index from the two-vertex kerbs.
    const across = !isRoadCourse && a === -width && b === width ? 8 :
      closeBend && a === -width && b === width || harbour && material === road ? lanes : 1
    const stride = across + 1
    const groove = sic && material === road
    const border = sic && (material.name === 'Kerbing' || material.name === 'Verge')
    const runoff = sic && material.name === 'Runoff'
    const attributes: number[] = []
    const xyz: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    for (let i = 0; i <= steps; i++) {
      const t = closeBend ? stations[i] : i / steps,
        s = start + t * len,
        v = repeats * t
      // On the road circuit offset both endpoints from the surveyed road edges.
      const c = closeBend ? bendSurvey(s, bendCentre) : course(s)
      const station = (s - finish + lap) % lap
      const side = a < 0 ? -1 : 1
      const kerb = border ? shanghaiKerb(station, side) : undefined
      const path = groove ? apex(station) : 0
      const distance = (d: number) => {
        if (!isRoadCourse) return d
        const sign = d < 0 ? -1 : 1
        const edge = sign < 0 ? c.left : c.right
        const wall = sign < 0 ? c.leftWall : c.rightWall
        const offset = Math.abs(d) - width
        if (kerb && Math.abs(offset - .86) < .001)
          return sign * (edge + Math.max(.001, kerb.width) * Math.min(1, (wall - edge) / 4))
        if (sic && wall - edge > 4 && offset >= 0 && offset < 2)
          return sign * (edge + offset)
        return sign * (edge + (offset < 0 ? offset : (offset * (wall - edge)) / 4))
      }
      const from = distance(a),
        to = distance(b)
      for (let k = 0; k <= across; k++) {
        const u = k / across,
          j = i * stride + k
        const lateral = from + u * (to - from)
        let lift = h + u * (h2 - h)
        if (kerb && lift === .045) lift = .005 + .04 * Math.min(1, kerb.width)
        xyz.push(...roadPoint(c, lateral, lift).toArray())
        if (groove) attributes.push(lateral - path)
        if (kerb) attributes.push(side > 0 ? u : 1-u, kerb.combo, kerb.blue, kerb.width)
        if (runoff) {
          const gap = side < 0 ? c.leftWall - c.left : c.rightWall - c.right
          const x = (side < 0 ? 1-u : u) * Math.abs(to-from)
          attributes.push(x, gap, side < 0 && station > 3240 && station < 3640 ? 1 : 0)
        }
        if (wall) uv.push(-wall * v, u)
        else if (runoff) uv.push(Math.abs(to-from) * u / 3, v)
        else uv.push(tiles * u, v)
        if (i < steps && k < across) idx.push(j, j + 1, j + stride, j + 1, j + stride + 1, j + stride)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    if (groove) geo.setAttribute('lineOffset', new T.Float32BufferAttribute(attributes, 1))
    if (border) geo.setAttribute('border', new T.Float32BufferAttribute(attributes, 4))
    if (runoff) geo.setAttribute('runoff', new T.Float32BufferAttribute(attributes, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    if (isRoadCourse && len === lap && start === 0 && across === 1) ribbons.push(geo)
    if ((harbour || closeBend) && material === road) carriageway.push(geo)
    const mesh = new T.Mesh(geo, material)
    mesh.receiveShadow = material !== net
    scene.add(mesh)
  }
  const meshMap = repeat(
    stamp(256, 256, (g) => {
      g.strokeStyle = '#25282aa1'
      g.lineWidth = 1.64
      g.beginPath()
      for (let n = -256; n <= 512; n += 16) {
        g.moveTo(n, 0)
        g.lineTo(n + 256, 256)
        g.moveTo(n, 0)
        g.lineTo(n - 256, 256)
      }
      g.stroke()
      g.fillStyle = '#171c20cd'
      for (let i = 0; i < 4; i++) g.fillRect(0, i * 64, 256, 2.1)
    })
  )
  const net = new T.MeshBasicMaterial({
    map: meshMap,
    transparent: true,
    opacity: 0.63,
    side: T.DoubleSide,
    depthWrite: false,
  })
  net.forceSinglePass = true
  strip(road, -width, width, 0, 0, isRoadCourse ? 24 * tiles(94) : 384, 6)
  const paint = (map: T.Texture) =>
    new T.MeshStandardMaterial({
      map,
      transparent: true,
      opacity: 0.79,
      roughness: 0.83,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  if (isRoadCourse) {
    if (harbour) {
      const crossing = paint(stamp(1024, 512, g => {
        g.fillStyle = '#ebe7d1ac'
        for (let x = 29; x < 1000; x += 62) g.fillRect(x, 152, 36, 190)
        g.fillRect(20, 420, 482, 15)
        g.fillRect(522, 76, 482, 15)
        g.globalCompositeOperation = 'destination-out'
        let seed = 547
        const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
        for (let i=0;i<14500;i++) {
          g.fillStyle = i%5 ? '#0005' : '#000a'
          g.fillRect(random()*1024,random()*512,1+random()*4,1+random()*7)
        }
      }))
      for (let s = finish + 78; s < finish + lap - 210; s += 350)
        strip(crossing, -width, width, .006, .006, 1, 1, s - 23, 11)
    }
    // A milled kerb has ribbed faces and scuffed edges, outside the timing line.
    const kerb = repeat(
      stamp(256, 1024, (g) => {
        let seed = 501
        const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
        for (let i = 0; i < 24; i++) {
          const y = (i * 1024) / 24
          g.fillStyle = i < 12 ? (venue?.kerb ?? '#b61f1e') : (venue?.stripe ?? '#e0dfd5')
          g.fillRect(0, y, 256, 44)
          g.fillStyle = '#2510085c'
          g.fillRect(0, y, 256, 6)
          g.fillStyle = '#ffffff48'
          g.fillRect(0, y + 6, 256, 5)
        }
        detail(g, photos.concrete, 256, 1024, 512, 0.86)
        for (let i = 0; i < 3200; i++) {
          g.fillStyle = rand() > 0.5 ? '#05060653' : '#ffefed33'
          g.fillRect(256 * rand(), 1024 * rand(), rand() * 5, rand() * 11)
        }
      })
    )
    const curb = new T.MeshStandardMaterial({ map: kerb, roughness: 0.85 })
    const line = new T.MeshStandardMaterial({ color: 0xece9db })
    const steel = new T.MeshStandardMaterial({ color: 0x565c60, side: T.DoubleSide })
    const green = new T.MeshStandardMaterial({
      color: venue?.runoff ?? 0x247c6b,
      map: diffuse,
      roughness: 0.92,
    })
    green.color.multiplyScalar(5)
    const apron = new T.MeshStandardMaterial({ map: diffuse, color: 0xaeb5bb, roughness: 0.95 })
    if (harbour) {
      apron.color.setRGB(2.07,2.83,3.18)
      apron.normalMap = normal
      apron.normalScale.set(1.42,1.42)
      apron.onBeforeCompile = shader => {
        shader.uniforms.rainLevel = wet
        shader.fragmentShader = 'uniform float rainLevel;\n' + shader.fragmentShader
          .replace('#include <map_fragment>',`
            #include <map_fragment>
            float margin=abs(vMapUv.x-.5)*2.;
            float stain=texture2D(map,vMapUv*vec2(1.4,.27)).r;
            diffuseColor.rgb*=(.73+clamp(stain*14.,.0,.69))*(1.-.46*rainLevel);
            diffuseColor.rgb*=1.-.52*smoothstep(.73,1.,margin);
          `)
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            roughnessFactor=mix(roughnessFactor,.26+.15*margin,rainLevel);
          `)
      }
    }
    if (sic) {
      curb.name = 'Kerbing'
      green.name = 'Verge'
      apron.name = 'Runoff'
      // Keep these layers on the existing culled ribbons. The blue edge
      // and raised insert occupy part of the kerb rather than extra decals.
      const aggregate = repeat(stamp(512,512,g => {
        let seed = 1580
        const next = () => (seed = (seed*16807)%2147483647) / 2147483647
        const bitmap = g.createImageData(512,512)
        for (let i=0; i<bitmap.data.length; i+=4) {
          const x = (i/4)%512, y = Math.floor(i/2048)
          const rake = .4*Math.cos(x*Math.PI/8) + .23*Math.sin(x*Math.PI/32)
          const shade = Math.sin((y*.05+x*.02)*Math.PI) * 8
          bitmap.data[i] = 158 + 158*(next()-.5) + 23*rake
          bitmap.data[i+1] = 126 + 102*(next()-.5) + shade
          bitmap.data[i+2] = 126 + 78*(next()-.5) + 24*Math.sin(x*Math.PI/32)
          bitmap.data[i+3] = 255
        }
        g.putImageData(bitmap,0,0)
      }))
      aggregate.colorSpace = T.NoColorSpace
      for (const m of [curb, green, apron]) {
        m.customProgramCacheKey = () => m.name
        m.onBeforeCompile = shader => {
          if (m === apron) shader.uniforms.aggregate = { value: aggregate }
          const attr = m === apron ? 'runoff' : 'border'
          const varying = 'varying ' + (m === apron ? 'vec3' : 'vec4') + ' vZone;\n'
          shader.vertexShader = varying + 'attribute ' + (m === apron ? 'vec3 ' : 'vec4 ') + attr + ';\n' +
            shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone='+attr+';')
          const coat = m === curb ? `
            float x = vZone.x;
            float insert = vZone.y * smoothstep(.68,.705,x);
            float ribs = smoothstep(.15,.67,fract(vMapUv.y*12.));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.67,.65,.58)*(.64+.32*ribs), insert);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012,.17,.56),vZone.z*smoothstep(.80,.84,x));
          ` : m === green ? `
            float edge = smoothstep(.03,.24,vZone.w);
            diffuseColor.rgb = mix(vec3(.076,.081,.079)*(1.+diffuseColor.g),
              vec3(.014,.17,.119)*(.75+diffuseColor.g*5.),edge);
          ` : `
            float dist = vZone.x;
            float gravel = smoothstep(9.,16.,vZone.y) * smoothstep(mix(8.,.0,vZone.z),mix(8.5,.3,vZone.z),dist);
            vec2 metres = vec2(dist, vMapUv.y*3.);
            vec3 grain = texture2D(aggregate, metres/9.).rgb;
            vec3 coarse = texture2D(aggregate,metres/38.).rgb;
            float rows = .055 * cos(dist * 9.5 + coarse.r * 1.3);
            vec3 stone = vec3(.405,.327,.224)*max(.24,1. + (grain.r-.62)*2.7 +
              (coarse.g-.5)*.93 + (coarse.b-.5)*.52 + rows);
            vec3 tarmac = diffuseColor.rgb*vec3(4.1,4.7,5.)*(.71+.56*coarse.g);
            float edge = 1. - smoothstep(.08,.16,abs(dist-7.32));
            tarmac = mix(tarmac,vec3(.69,.71,.65),edge*.73*smoothstep(12.,16.,vZone.y));
            float shoulder = (1.-smoothstep(1.27,1.39,dist))*smoothstep(8.,13.,vZone.y);
            tarmac = mix(tarmac,vec3(.018,.16,.121)*(.62+grain.g*.76),shoulder);
            float foot = smoothstep(-.2,1.5,vZone.y-1.81-dist);
            diffuseColor.rgb = mix(tarmac,stone,gravel)*mix(.53,1.,foot);
          `
          shader.fragmentShader = (m === apron ? 'uniform sampler2D aggregate;\n' : '') +
            varying + shader.fragmentShader.replace(
            '#include <map_fragment>', '#include <map_fragment>\n' + coat)
        }
      }
    }
    const count = harbour ? 0 : Math.round(lap / 5.2)
    const postGeometry = new T.BoxGeometry(0.082, 3.45, 0.085)
    // Keep both sides of a sector together for frustum culling.
    const posts = Array.from(
      { length: Math.ceil(count / 120) },
      (_, i) => new T.InstancedMesh(postGeometry, steel, 2 * Math.min(120, count - i * 120))
    )
    // Project the concrete edge and fence posts onto the flat GP surface
    // along the sun vector, extending beyond the vehicle's local shadow map.
    const stripe = repeat(
      stamp(512, 256, (g) => {
        const occlusion = g.createLinearGradient(0, 0, 0, 256)
        occlusion.addColorStop(0, '#07142500')
        occlusion.addColorStop(0.02, '#07142530')
        occlusion.addColorStop(0.72, '#07142530')
        occlusion.addColorStop(0.756, '#07142573')
        occlusion.addColorStop(1, '#07142591')
        g.fillStyle = occlusion
        g.fillRect(0, 0, 512, 256)
        g.filter = 'blur(2px)'
        g.fillStyle = '#14202f75'
        g.fillRect(28, 2, 9, 194)
        g.fillRect(0, 4, 512, 3)
      })
    )
    const shade = new T.MeshBasicMaterial({
      map: stripe,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    })
    // The baked silhouettes are only valid for the clear sky's solar azimuth.
    shade.onBeforeCompile = (shader) => {
      shader.uniforms.fenceShade = fenceShade
      shader.fragmentShader =
        'uniform float fenceShade;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          'diffuseColor.a*=fenceShade;\n#include <opaque_fragment>'
        )
    }
    for (const side of [-1, 1]) {
      const edge = side * width
      const band = (m: T.Material, a: number, b: number, y: number, h: number, repeats = 1) => {
        const x = edge + a * side,
          z = edge + b * side
        if (side > 0) strip(m, x, z, y, h, repeats)
        else strip(m, z, x, h, y, repeats)
      }
      if (!harbour) band(line, -0.17, 0, 0.004, 0.005)
      if (harbour) {
        band(apron, 0, 3.63, 0.003, 0, tiles(1815))
        band(steel, 3.63, 4.05, 0, 0.06)
      } else {
        band(curb, 0, 0.86, 0.005, 0.045, tiles(1280))
        band(green, 0.86, 1.81, 0.045, 0.001, tiles(1740))
        band(apron, 1.81, 4.05, 0.001, 0, tiles(1815))
      }
      const wall = edge + side * 4
      const concrete = new T.MeshStandardMaterial({
        map: wallMap(side, photos.concrete, venue),
        side: T.DoubleSide,
      })
      if (closeBend) {
        // Both strips run bottom to top. The printed face looks onto the track.
        const exterior = side > 0 ? '!gl_FrontFacing' : 'gl_FrontFacing'
        concrete.customProgramCacheKey = () => 'apex-barrier-' + side
        concrete.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
            '#include <map_fragment>\nif (' + exterior + ') diffuseColor.rgb = texture2D(map, vec2(.188 + .06 * fract(vMapUv.x * 16.), vMapUv.y)).rgb * .77;')
        }
      }
      strip(concrete, wall, wall, -0.025, harbour ? .89 : 1.1, tiles(91), 1, 0, lap, side)
      if (harbour) {
        band(steel, 4, 4.35, .89, .89)
        continue
      }
      if (sic && side < 0) {
        // The outer gravel trap is backed by bolted absorber modules. Keep
        // surface joints, grime and straps in a single tile on this ribbon.
        const pads = repeat(stamp(1024, 128, g => {
          const band = g.createLinearGradient(0, 0, 0, 128)
          for (const [v, color] of [[0,'#86bb98'],[.085,'#208270'],[.51,'#186653'],
            [.85,'#145344'],[1,'#142b29']] as const) band.addColorStop(v,color)
          g.fillStyle = band
          g.fillRect(0,0,1024,128)
          detail(g, photos.concrete, 1024, 128, 128, .45)
          for (let x = 0; x < 1024; x += 128) {
            g.fillStyle = x % 512 ? '#082d2e99' : '#141d1d'
            g.fillRect(x,0,x % 512 ? 4 : 9,128)
            g.fillStyle = '#bde5b670'
            g.fillRect(x+9,3,2,116)
            for (const y of [19,108]) g.fillRect(x+16,y,4,4)
          }
          g.fillStyle = '#10191a99'
          g.fillRect(0,94,1024,6)
        }))
        const face = new T.MeshStandardMaterial({map: pads, side: T.DoubleSide, roughness: .73})
        const start = finish + 484
        strip(face, wall + .101, wall + .101, -.04, 1.13, 31, 1, start, 325, -1)
        strip(steel, wall, wall + .101, 1.13, 1.13, 1, 1, start, 325)
      }
      if (sic) strip(steel, wall, wall, -8, -.022)
      band(steel, 4, 4.35, 1.1, 1.1)
      const shadow: T.Vector3[] = []
      const uvs: number[] = [],
        indices: number[] = []
      for (let i = 0; i <= count; i++) {
        const s = (i * lap) / count,
          c = course(s)
        const p = point(s, side > 0 ? c.rightWall : -c.leftWall, 0.009)
        const projected = p.clone().add(new T.Vector3(9, 0, (-4.5 * 0.88) / 0.23))
        if (trackId === 'ims' || sic) {
          const closest = course(s - 9 * Math.sin(c.heading) + 17.22 * Math.cos(c.heading))
          const offset =
            (projected.x - closest.x) * Math.cos(closest.heading) -
            (projected.z - closest.z) * Math.sin(closest.heading)
          projected.y = closest.height + offset * Math.tan(closest.bank) + 0.009
        }
        shadow.push(p, projected)
        uvs.push(i, 0, i, 1)
        const j = i * 2
        if (i < count) {
          if (side < 0) indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2)
          else indices.push(j, j + 2, j + 1, j + 1, j + 2, j + 3)
        }
      }
      const shadowGeo = new T.BufferGeometry().setFromPoints(shadow)
      shadowGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
      shadowGeo.setIndex(indices)
      if (trackId !== 'monza') scene.add(new T.Mesh(shadowGeo, shade))
      const rail = wall + side * 0.18
      strip(net, rail, rail, 1.1, 4.5, tiles(1580), 1, 0, lap, side)
      strip(steel, rail, rail, 4.45, 4.5)
      for (let i = 0; i < count; i++) {
        const s = (i * lap) / count,
          c = course(s)
        const d =
          side > 0
            ? c.rightWall + 0.045 * (c.rightWall - c.right)
            : -c.leftWall - 0.045 * (c.leftWall - c.left)
        posts[Math.floor(i / 120)].setMatrixAt(
          2 * (i % 120) + Number(side > 0),
          new T.Matrix4().makeRotationY(c.heading).setPosition(point(s, d, 2.79))
        )
      }
    }
    if (posts.length) scene.add(...posts)
    if (trackId === 'ims' && data) indianapolis(scene, data)
    else if (harbour) quays(scene, photos, crown, park?.gardens)
    else if (venue) buildVenue(scene, venue, photos, crown)
    else shanghai(scene, photos.grass, crown, pitKit, photos.concrete, park)
  } else {
    const grid = stamp(1024, 1024, (g) => {
      g.fillStyle = '#ebe8dc'
      for (const u of [107, 896]) {
        g.fillRect(u, 48, 21, 160)
        g.fillRect(u, 777, 21, 160)
      }
      g.fillRect(107, 48, 810, 18)
      g.fillStyle = '#ffb52e'
      g.fillRect(107, 923, 810, 12)
      g.fillStyle = '#f6f4ea'
      g.font = 'italic 900 99px Arial'
      g.fillText('01', 710, 172)
    })
    strip(paint(grid), -2.14, 2.14, 0.003, 0.003, 1, 1, 96.9, 6.6)
  }
  const checker = repeat(
    stamp(128, 128, (g) => {
      g.fillStyle = '#eee9e0'
      g.fillRect(0, 0, 128, 128)
      g.fillStyle = '#16191c'
      g.fillRect(0, 0, 64, 64)
      g.fillRect(64, 64, 64, 64)
    })
  )
  const end = isRoadCourse ? width - 0.17 : 7.5
  if (trackId === 'ims') {
    const bricks = repeat(
      stamp(256, 256, (g) => {
        g.fillStyle = '#473630'
        g.fillRect(0, 0, 256, 256)
        for (let i = 0; i < 8; i++)
          for (let j = -1; j < 4; j++) {
            g.fillStyle = ['#98533b', '#b67352', '#9e614b', '#a35d3d'][(i * 11 + j * j + 13) % 4]
            g.fillRect(i * 32 + 1, j * 64 + 32 * (i % 2) + 2, 30, 60)
          }
      })
    )
    strip(paint(bricks), -end, end, 0.004, 0.004, 1, 16, finish - 0.457, 0.914)
    strip(paint(checker), -end, end, 0.005, 0.005, 1, 39, finish + 0.457, 0.36)
  } else if (harbour) {
    strip(paint(checker), -end, end, .006, .006, 1, 34, finish - .225, .45)
  } else strip(paint(checker), -end, end, 0.004, 0.004, 2, 24, finish - 0.625, 1.25)

  // Short lock-ups before the two high-load entries. Vary steering, onset and fade.
  let seed = 318
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const braking = stamp(512, 1024, (g) => {
    g.scale(0.5, 0.5)
    for (let i = 0; i < 38; i++) {
      const u = 155 + rand() * 742,
        v = 500 + rand() * 1510
      const drift = rand() * 106 - 85,
        len = 124 + rand() * Math.min(830, v - 154)
      const ink = g.createLinearGradient(0, v, 0, v - len)
      ink.addColorStop(0, '#09090800')
      ink.addColorStop(0.28, i % 7 ? '#0808073e' : '#0808078b')
      ink.addColorStop(0.85, '#12110f4c')
      ink.addColorStop(1, '#14131000')
      g.strokeStyle = ink
      for (const wheel of [-44, 44]) {
        for (let rib = -2; rib <= 2; rib++) {
          const start = u + wheel + 3 * rib
          g.lineWidth = 1.6 + rand() * 1.6
          g.beginPath()
          g.moveTo(start, v)
          g.quadraticCurveTo(start - drift * 0.24, v - len * 0.5, start + drift, v - len)
          g.stroke()
        }
      }
    }
  })
  const lockup = paint(braking)
  const brakingZones =
    harbour ? [556, 925, 1370, 1850, 2440] :
      venue?.entries ?? (isRoadCourse ? [635, 1660, 3200, 4890, 5280] : [straight, half + straight])
  for (const s of brakingZones) strip(lockup, -width, width, 0.006, 0.006, 1, 1, s - 83, 130)

  if (isRoadCourse) {
    const show = roadSectors(ribbons)
    if (!carriageway.length) return show
    const showAsphalt = roadSectors(carriageway, lanes)
    return (camera: T.PerspectiveCamera) => { show(camera); showAsphalt(camera) }
  }
  const steel = new T.MeshStandardMaterial({ color: 0x44484b, side: T.DoubleSide })
  for (const side of [1, -1]) {
    const e = side * width
    const barrier = new T.MeshStandardMaterial({
      map: wallMap(side, photos.concrete),
      roughness: 0.88,
      side: T.DoubleSide,
    })
    strip(barrier, e, e, -0.015, 1.1, 19, 1, 0, lap, side)
    const cap = new T.MeshStandardMaterial({
      color: side > 0 ? 0xb62b12 : 0xc2bcb3,
      side: T.DoubleSide,
    })
    strip(cap, e, e + side * 0.4, 1.1)
    strip(steel, e + side * 0.4, e + side * 0.4, 1.1, -2.9)
    if (side > 0) {
      strip(net, e + 0.22, e + 0.22, 1.1, 4.33, 382, 1, 0, lap, 1)
      strip(net, e + 0.22, e - 0.41, 4.33, 5.19, 994, 1, 0, lap, 1)
      strip(steel, e + 0.22, e + 0.22, 4.3, 4.36)
      strip(steel, e - 0.41, e - 0.41, 5.14, 5.2)
    }
  }
  scenery(scene, point, stamp, photos.grass)
  return () => {}
}

function roadSectors(ribbons: T.BufferGeometry[], across = 1) {
  const source = ribbons[0].getIndex()!.array
  const steps = source.length / (6 * across)
  const indices = new T.Uint16BufferAttribute(source.length, 1).setUsage(T.DynamicDrawUsage)
  for (const ribbon of ribbons) ribbon.setIndex(indices)
  const sectors: Array<{ bounds: T.Box3; chunk: typeof source; visible: boolean }> = []
  const vertex = new T.Vector3()
  for (let first = 0; first < steps; first += 64) {
    const end = Math.min(first + 64, steps)
    const bounds = new T.Box3()
    // Include both ends of each strip, even the last (short) sector and
    // the outside of guardrails where the surveyed track widens.
    for (const ribbon of ribbons) {
      const pos = ribbon.getAttribute('position')
      for (let i = (across+1)*first; i < (across+1)*(end+1); i++) bounds.expandByPoint(vertex.fromBufferAttribute(pos, i))
    }
    sectors.push({ bounds, chunk: source.subarray(6 * across * first, 6 * across * end), visible: false })
  }
  const frustum = new T.Frustum(),
    clip = new T.Matrix4()
  let initial = true
  return (camera: T.PerspectiveCamera) => {
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let changed = initial
    for (const sector of sectors) {
      const visible = frustum.intersectsBox(sector.bounds)
      if (visible !== sector.visible) changed = true
      sector.visible = visible
    }
    if (!changed) return
    initial = false
    let count = 0
    for (const sector of sectors) {
      if (!sector.visible) continue
      indices.array.set(sector.chunk, count)
      count += sector.chunk.length
    }
    indices.needsUpdate = true
    for (const geo of ribbons) geo.setDrawRange(0, count)
  }
}

function wallMap(side: number, mask?: HTMLCanvasElement, venue?: Venue) {
  return repeat(
    stamp(4096, 96, (g) => {
      let seed = side + 108
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      const base = g.createLinearGradient(0, 0, 0, 96)
      base.addColorStop(0, '#d5d2c9')
      base.addColorStop(0.07, '#f3f1e9')
      base.addColorStop(0.81, '#cacac6')
      base.addColorStop(1, '#565450')
      g.fillStyle = base
      g.fillRect(0, 0, 4096, 96)
      if (trackId === 'quays') {
        // Recessed base, alternating quay colours and the iron lifting slots
        // of the temporary concrete barriers. Keep the top free for reflectors.
        g.fillStyle='#373d3d'
        g.fillRect(0,79,4096,17)
        g.fillStyle=side>0?'#473f3a':'#18454c'
        g.fillRect(0,72,4096,9)
        for (let x=0;x<4096;x+=256) {
          g.fillStyle='#101718'
          for(const k of [51,166]) g.fillRect(x+k,83,39,13)
          g.fillStyle='#383d3f'
          g.fillRect(x,0,4,96)
          g.fillStyle='#f0ebe2'
          g.fillRect(x+4,0,2,82)
          if(x%1024===0) for(let j=0;j<4;j++){
            g.save()
            g.translate(x+81+j*34,44)
            g.transform(1,0,-.38,1,0,0)
            g.fillStyle=side>0?'#a64530':'#246168'
            g.fillRect(0,-38,21,75)
            g.restore()
          }
        }
        for (let x = 60; x < 4096; x += 512) {
          g.fillStyle = '#4e514f'
          g.fillRect(x, 13, 39, 17)
          g.fillStyle = side > 0 ? '#f2bf5b' : '#f3efe0'
          g.fillRect(x+3, 16, 33, 11)
        }
      }
      const labels = trackId === 'quays' ? [] :
        side > 0 ? ['APEX', 'OVAL SERIES', 'FORGE', 'RACING'] : ['OVAL SERIES', 'FORGE', 'APEX']
      g.textAlign = 'center'
      labels.forEach((text, i) => {
        const x = 376 + i * 1024
        const dark = (i + side + 1) % 2 === 0
        g.fillStyle = dark ? (venue?.base ?? '#24292c') : '#dedbd4'
        g.fillRect(x - 344, 4, 688, 80)
        g.fillStyle = dark ? '#efeee8' : '#393d40'
        g.font = 'italic 900 57px "Arial Black",Arial'
        g.fillText(isRoadCourse && text === 'OVAL SERIES' ? (venue?.title ?? 'SHANGHAI') : text, x, 64, 624)
        g.fillStyle = venue?.accent ?? '#ee4817'
        g.fillRect(x - 344, 4, 27, 80)
      })
      detail(g, mask, 4096, 96, 128, 0.95)
      for (let u = 0; u < 4096; u += 256) {
        const water = g.createLinearGradient(u, 0, u, 70 * rand() + 20)
        water.addColorStop(0, '#32281968')
        water.addColorStop(1, '#32281900')
        g.fillStyle = water
        for (let k = 0; k < 7; k++) g.fillRect(u + rand() * 17 - 8, 0, 1 + rand() * 3, 96)
        g.fillStyle = '#76746c99'
        g.fillRect(u, 0, 1.9, 96)
        g.fillStyle = '#ffffff66'
        g.fillRect(u + 2, 0, 1.5, 96)
        for (const dx of [8, 248])
          for (const y of [12, 77]) {
            g.fillStyle = '#32353687'
            g.fillRect(u + dx, y, 3, 3)
          }
      }
      for (let i = 0; i < 28000; i++) {
        const y = 96 * rand()
        g.fillStyle = rand() < 0.3 ? '#f5eedd25' : '#17141420'
        g.fillRect(rand() * 4096, y, 0.5 + rand() * 3, 1 + rand() * 3)
      }
      for (let i = 0; i < 180; i++) {
        const u = rand() * 4096,
          v = 40 + rand() * 50
        g.strokeStyle = '#12100f28'
        g.lineWidth = rand() * 3
        g.beginPath()
        g.moveTo(u, v)
        g.lineTo(u + 6 + 140 * rand(), v + rand() * 5 - 2)
        g.stroke()
      }
    })
  )
}
