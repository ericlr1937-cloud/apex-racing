import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { soft } from './unit.js'
import { tabbyHead, tabbyEye, cheekX } from './feline.js'

// Metres. The origin stays on the support surface. Keep external blocking and
// shot transforms on the root, and all local performance on the bones inside.
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const { PI, sin, cos, abs, pow } = Math
const tau = 2 * PI
const { lerp, smoothstep, clamp } = T.MathUtils
const both = [-1, 1]
const ink = 0x12151c, night = 0x252d37, pearl = 0xf5efe3, red = 0xd62e1e
const amber = 0xffb510, skin = 0xc6815f, black = 0x090a0c
const paint = (color, roughness = .77, metalness = 0, options = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...options })
const steel = paint(0xa7b4bd, .29, .78)
const rubber = paint(0x19191d, .88)
const glass = paint(0x153449, .08, .41)
const dyed = paint(0xffffff, .84, 0, { vertexColors: true })
const colors = new Map()

function node(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
function mesh(g, geo, c, x = 0, y = 0, z = 0) {
  if (!c.isMaterial) {
    if (!colors.has(c)) colors.set(c, paint(c))
    c = colors.get(c)
  }
  const m = new T.Mesh(geo, c)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  g.add(m)
  return m
}
function oval(g, c, x, y, z, a, b, d, angle = 0) {
  const geo = new T.SphereGeometry(1, 24, 14).scale(a, b, d)
  const m = mesh(g, geo, c, x, y, z)
  m.rotation.z = angle
  return m
}
function box(g, c, x, y, z, w, h, d, r = 0) {
  return mesh(g, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), c, x, y, z)
}
function aim(g, a, b) {
  const v = V(...b).sub(V(...a))
  g.position.set(...a)
  g.scale.y = v.length()
  g.quaternion.setFromUnitVectors(V(0, 1), v.normalize())
  return g
}
function rod(g, c, a, b, r, end = r, n = 14) {
  return aim(mesh(g, new T.CylinderGeometry(end, r, 1, n).translate(0, .5, 0), c), a, b)
}
function arc(g, c, r, path, n = 16) {
  const p = new T.CatmullRomCurve3(path.map(a => V(...a)))
  return mesh(g, new T.TubeGeometry(p, n, r, 7), c)
}
function ring(g, c, x, y, z, r, wire, n = 48) {
  return mesh(g, new T.TorusGeometry(r, wire, 10, n), c, x, y, z)
}

// A cross section is [height, front radius, side radius, front offset, side
// offset]. Cubic interpolation keeps shoulders, brows and beaks continuous.
function form(g, c, rows, { n = 32, steps = 4, tint, fold = 0 } = {}) {
  const p = [], indices = [], rgb = []
  const curves = [1, 3].map(i => new T.CatmullRomCurve3(
    rows.map(r => V(r[0], r[i] ?? 0, r[i + 1] ?? 0)), false, 'catmullrom', .35))
  const count = steps * (rows.length - 1)
  for (let j = 0; j <= count; j++) {
    const { x: y, y: rx, z: rz } = curves[0].getPoint(j / count)
    const { y: ox, z: oz } = curves[1].getPoint(j / count)
    for (let i = 0; i < n; i++) {
      const a = i * tau / n
      const f = 1 + fold * (sin(7 * a + y * 4) * .55 + cos(a * 4 - y * 34) * .3 + sin(y * 65 + 3 * a) * .14)
      const x = ox + Math.max(.00001, rx) * cos(a) * f
      const z = oz + Math.max(.00001, rz) * sin(a) * f
      p.push(x, y, z)
      if (tint) rgb.push(...tint(x, y, z, cos(a), sin(a)))
      if (j === count) continue
      const u = j * n + i, v = j * n + (i + 1) % n
      indices.push(u, u + n, v, v, u + n, v + n)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  if (tint) geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return mesh(g, geo, tint ? dyed : c)
}

// Fuse rigid parts by material inside each bone. Geometry stays in bone space.
function batch(g) {
  const bins = new Map()
  for (const m of g.children) {
    if (m.isGroup) { batch(m); continue }
    // Keep animated faces and all UV-mapped meshes separate. Baking them loses gaze, eyelid motion and iris texture.
    if (!m.isMesh || m.morphTargetInfluences || m.material.map || m.material.bumpMap || m.isSkinnedMesh) continue
    const set = bins.get(m.material) ?? []
    set.push(m)
    bins.set(m.material, set)
  }
  for (const [c, pieces] of bins) {
    if (pieces.length < 2) continue
    const parts = pieces.map(m => {
      m.updateMatrix()
      const geo = m.geometry
      geo.applyMatrix4(m.matrix)
      if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i))
      geo.deleteAttribute('uv')
      m.removeFromParent()
      return geo
    })
    mesh(g, mergeGeometries(parts), c)
  }
}

// Sample a deterministic coat by surface area. Guard hairs lie along the
// undercoat and fan apart near the tips. Preserve the follicle's outward
// normal on both faces, so a turning cheek doesn't sparkle black and white.

function fur(g, surface, length, count, region = 'body') {
  const { position, normal, color } = surface.geometry.attributes
  const ids = surface.geometry.index
  let seed = count + 239
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const verts = new Float32Array(count * 9), normals = new Float32Array(count * 9)
  const rgb = new Float32Array(count * 9), indices = new Uint32Array(count * 6)
  const v = V(), n = V(), p = V(), d = V(), w = V(), pigment = V()
  const areas = new Float64Array(ids.count / 3)
  let total = 0
  for (let i = 0; i < areas.length; i++) {
    p.fromBufferAttribute(position, ids.getX(3 * i))
    v.fromBufferAttribute(position, ids.getX(3 * i + 1)).sub(p)
    w.fromBufferAttribute(position, ids.getX(3 * i + 2)).sub(p)
    total += v.cross(w).length()
    areas[i] = total
  }
  for (let i = 0; i < count; i++) {
    const r = random() * total
    let lo = 0, hi = areas.length - 1
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (r < areas[m]) hi = m
      else lo = m + 1
    }
    const k = lo * 3, a = ids.getX(k), b = ids.getX(k + 1), c = ids.getX(k + 2)
    let u = random(), s = random()
    if (u + s > 1) { u = 1 - u; s = 1 - s }
    const sample = (out, attr) => out.fromBufferAttribute(attr, a).multiplyScalar(1 - u - s)
      .addScaledVector(v.fromBufferAttribute(attr, b), u).addScaledVector(v.fromBufferAttribute(attr, c), s)
    sample(p, position)
    sample(n, normal).normalize()
    sample(pigment, color)
    const { x, y, z } = p
    const swirl = .132 * sin(172 * y + 112 * x) + .05 * sin(z * 537 - y * 123)
    let gain = 1
    if (region === 'face') {
      const brow = smoothstep(y, -.004, .018)
      const aroundEye = (abs(z) - .022) / .0117
      const orbital = Math.hypot(aroundEye, (y - .0025 - .003 * aroundEye) / .008)
      // Short velvet on the muzzle. Part the longer guard hairs away from
      // the lids; the swept cheek tufts must not grow into the eye.
      gain = 1.68 - 1.16 * smoothstep(x, -.012, .044)
      if (x > .026) gain *= .08 + .92 * smoothstep(orbital, 1, 1.45)
      if (x > .06) gain *= .61
      d.set(-.82, -.38 + 1.31 * brow + swirl, .71 * Math.tanh(95 * z))
    } else if (region === 'ear') {
      gain = .52 + .61 * smoothstep(abs(z), .009, .025)
      d.set(-.49, .88, .25 + swirl)
    } else if (region === 'leg') d.set(-.12 + swirl, -1, .09)
    else if (region === 'tail') d.set(-.68, .7, -.13)
    else d.set(-.89 + swirl, -.39 + .23 * sin(x * 51 + y * 16), .25 * Math.tanh(z * 88))
    d.addScaledVector(n, .225 + .15 * random() - n.dot(d)).normalize()
    w.crossVectors(n, d).normalize()
    d.addScaledVector(w, (random() - .5) * .49 + swirl)
    const size = gain * length * (.43 + .71 * random() + .64 * random() ** 9)
    const width = Math.min(.000265, length * .044) * (.44 + .64 * random())
    const fringe = sin(x * 222 + z * 176 + .75 * sin(137 * y)) + cos(313 * y - 124 * x + 348 * z)
    const shade = .48 + .76 * random() + .072 * fringe
    pigment.multiplyScalar(shade)
    for (let j = 0; j < 3; j++) {
      const off = i * 9 + j * 3
      if (j === 2) v.copy(p).addScaledVector(d, size)
      else v.copy(p).addScaledVector(w, j ? width : -width).addScaledVector(n, -.000042)
      v.toArray(verts, off)
      n.toArray(normals, off)
      v.copy(pigment).multiplyScalar(j === 2 ? 1.38 : .78).toArray(rgb, off)
    }
    const f = i * 3
    indices.set([f, f + 1, f + 2, f, f + 2, f + 1], 6 * i)
  }
  const geo = new T.BufferGeometry()
  for (const [key, values] of [['position', verts], ['color', rgb], ['normal', normals]])
    geo.setAttribute(key, new T.BufferAttribute(values, 3))
  geo.setIndex(new T.BufferAttribute(indices, 1))
  const hair = mesh(g, geo, paint(0xffffff, 1, 0, { vertexColors: true }))
  hair.castShadow = false
  return hair
}

function stripes(x, y, z) {
  const ripple = .71 * sin(57 * x - 17 * y) + .46 * sin(117 * y + z * 83)
  const grain = .115 * sin(x * 427 + z * 141) + .085 * cos(538 * y - 379 * x)
  const warp = 172 * x - 42 * y + 1.41 * ripple + grain + 1.55 * sin(31 * x + .43 * sin(43 * y))
  const breakUp = smoothstep(sin(79 * y + 59 * x + .56 * cos(z * 63)), -.98, -.1)
  return (.92 * sin(warp) + .16 * sin(warp * .53 + 1.43 * ripple) + .09 * cos(warp * 1.82)) *
    (.36 + .64 * breakUp) + grain
}

function taper(g, c, radius, points) {
  const geom = new T.TubeGeometry(new T.CatmullRomCurve3(points.map(q => V(...q))), 20, radius, 5)
  const { position, normal, uv } = geom.attributes
  const v = V(), n = V()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).addScaledVector(n.fromBufferAttribute(normal, i), -radius * .94 * uv.getX(i))
    position.setXYZ(i, v.x, v.y, v.z)
  }
  return mesh(g, geom, c)
}

// The support paw stays at one world-space point as the director advances
// the root. During return, match the same velocity at lift-off and touchdown.
function footfall(distance, period, offset, contact, height) {
  const u = T.MathUtils.euclideanModulo(distance / period + offset, 1)
  const swing = clamp((u - contact) / (1 - contact), 0, 1)
  const travel = period * (.5 * contact - u + smoothstep(swing, 0, 1))
  return { travel, lift: height * sin(PI * swing) ** 2, swing }
}

// Each walking leg uses one uninterrupted skin over the shoulder, elbow,
// wrist or hock, and pastern. Adjacent joints share weight at the folds.
function felineLeg(g, rear, coat) {
  const group = node(g)
  const rows = rear ? [
    [-.261, .003, .003], [-.247, .012, .013], [-.217, .011, .011],
    [-.189, .013, .013], [-.173, .016, .015], [-.146, .019, .017],
    [-.12, .024, .021], [-.094, .032, .025], [-.061, .043, .029],
    [-.027, .055, .032], [.004, .052, .029], [.033, .037, .021], [.052, .001, .001]
  ] : [
    [-.225, .003, .003], [-.209, .015, .014], [-.185, .014, .013],
    [-.145, .017, .015], [-.116, .023, .019], [-.096, .024, .021],
    [-.066, .031, .023], [-.033, .036, .026], [.011, .036, .026], [.031, .028, .019],
    [.046, .006, .004]
  ]
  const surface = form(group, null, rows, { n: 40, steps: 5, tint(x, y, z) {
    return coat(stripes(y, x, z), smoothstep(-y, rear ? .191 : .154, rear ? .235 : .204))
  } })
  const strands = fur(group, surface, .006, 16400, 'leg')
  const spans = rear ? [.092, .088, .068] : [.099, .111]
  const bones = spans.map(() => new T.Bone())
  let length = 0
  bones.forEach((bone, i) => {
    bone.position.y = -length
    length += spans[i]
    group.add(bone)
  })
  group.updateMatrixWorld(true)
  const skeleton = new T.Skeleton(bones)
  for (const source of [surface, strands]) {
    const geom = source.geometry
    const pos = geom.attributes.position
    const indices = new Uint16Array(pos.count * 4), weights = new Float32Array(pos.count * 4)
    for (let i = 0; i < pos.count; i++) {
      const t = -pos.getY(i)
      const j = rear && t > .138 ? 1 : 0
      const cut = j ? .18 : spans[0]
      const f = smoothstep(t, cut - .031, cut + .031)
      weights[4 * i] = 1 - f
      weights[4 * i + 1] = f
      indices[4 * i] = j
      indices[4 * i + 1] = j + 1
    }
    geom.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
    geom.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
    const limb = new T.SkinnedMesh(geom, source.material)
    source.removeFromParent()
    group.add(limb)
    limb.bind(skeleton, new T.Matrix4())
    limb.frustumCulled = false
    limb.castShadow = source.castShadow
    limb.receiveShadow = true
  }
  return points => {
    bones.forEach((bone, j) => {
      const delta = points[j + 1].clone().sub(points[j])
      bone.position.copy(points[j])
      bone.scale.y = delta.length() / spans[j]
      bone.quaternion.setFromUnitVectors(V(0, -1, 0), delta.normalize())
    })
  }
}

function tabbyWalk(root, head, coat) {
  const falloff = soft()
  function shade(width, depth, alpha) {
    const m = new T.MeshBasicMaterial({color:0x170e09, map:falloff, transparent:true, opacity:alpha, depthWrite:false})
    const shadow = mesh(walk, new T.PlaneGeometry(width,depth).rotateX(-PI/2), m)
    shadow.castShadow=shadow.receiveShadow=false
    return shadow
  }
  const walk = node(root)
  const underbody=shade(.71,.31,.37)
  const spine = node(walk)
  const body = form(spine, null, [
    [-.185, .008, .009], [-.169, .045, .043, -.002], [-.132, .066, .056, -.006],
    [-.089, .061, .051, -.004], [-.044, .059, .049, -.003], [.033, .068, .055, .006],
    [.084, .068, .056, .009], [.122, .069, .055, .001], [.151, .057, .048, -.016],
    [.178, .049, .041, -.034], [.202, .038, .031, -.049]
  ], { n: 92, steps: 13, tint(x, y, z, front) {
    return coat(stripes(y, x, z), smoothstep(front + .155 * sin(91 * y + 11 * x), .51, .96))
  } })
  body.geometry.rotateZ(-PI / 2)
  fur(spine, body, .009, 86000)
  const tail = node(spine, -.151, .014)
  const curl = new T.CatmullRomCurve3([V(), V(-.072, .031), V(-.126, .107, .018),
    V(-.159, .202, .012), V(-.198, .263), V(-.242, .254, -.012)])
  const geo = new T.TubeGeometry(curl, 96, .014, 18)
  const rgb = []
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const u = geo.attributes.uv.getX(i)
    rgb.push(...coat(cos(tau * 7.35 * u + 1.11 * sin(17 * u)), smoothstep(u, .89, .992)))
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  const tailSurface = mesh(tail, geo, dyed)
  fur(tail, tailSurface, .007, 18000, 'tail')
  oval(tail, 0xeac9a5, -.242, .254, -.012, .014, .014, .014)
  const legs = []
  for (const s of both) for (const rear of [true, false]) {
    const foot = node(walk)
    oval(foot, 0xe7ccb3, .007, .013, 0, .021, .013, .016)
    for (let j = -1; j <= 1; j++) oval(foot, 0xf0d6bf, .021 - abs(j) * .002, .008, .009 * j, .012, .008, .006)
    legs.push({ s, rear, foot, pad:shade(.117,.092,.83), pose: felineLeg(walk, rear, coat) })
  }
  return (distance, terrain) => {
    const floor = (d,x,z)=>terrain ? terrain(d,x,z) : V(x+d-distance,0,z)
    const center=floor(distance,0,0)
    underbody.position.set(0,center.y+.002,0)
    underbody.rotation.z=Math.atan2(floor(distance,.12,0).y-floor(distance,-.12,0).y,.24)
    // Let the rear paw arrive at the previous print on the same side.
    // 285 mm stride x .78 cycle offset matches the 222 mm hip separation.
    const stride = .285
    const phase = tau * distance / stride
    spine.position.set(0, .22 + .003 * sin(phase * 2), .0039 * cos(phase))
    spine.rotation.set(.038 * cos(phase), .042 * sin(phase), .017 * sin(phase * 2 + .45))
    tail.rotation.set(.268 * sin(phase * .47), .14 * cos(phase * .47), .081 * sin(phase))
    head.position.set(.2075 + .0027 * cos(phase * 2), .27 + .0032 * sin(phase * 2 - .45), .002 * cos(phase))
    head.rotation.y *= .42
    head.rotation.z = .13 - .032 * sin(phase * 2)
    for (const { s, rear, pose, foot, pad } of legs) {
      const offset = (s > 0 ? .5 : 0) + (rear ? .22 : 0)
      const { travel, lift, swing } = footfall(distance, stride, offset, .645, .026)
      const x = rear ? -.116 : .106
      const z = s * (rear ? .024 : .022)
      const hip = V(x + travel * (rear ? .145 : .31), .003 + lift * .31, z)
        .applyQuaternion(spine.quaternion).add(spine.position)
      // Plant the paw at a fixed world point, even while the spine turns.
      const at=distance+travel, side=s*(rear?.033:.029)
      const anchor=floor(at,x,side)
      const slope=Math.atan2(floor(at,x+.025,side).y-floor(at,x-.025,side).y,.05)
      foot.position.copy(anchor)
      pad.position.copy(anchor)
      pad.position.x+=.006
      pad.position.y+=.0025
      pad.rotation.z=slope
      pad.material.opacity=.84-.6*lift/.026
      foot.position.y+=lift
      foot.rotation.z = slope - .42 * sin(2 * PI * swing) * sin(PI * swing)
      const ankle = foot.position.clone().add(V(0, .016, 0))
      const distal = rear ? ankle.clone().add(V(-.028 + .12 * travel, .065 - .38 * lift, 0)) : ankle
      const mid = hip.clone().lerp(distal, .51)
      const segment = rear ? .083 : .107
      const bend = Math.sqrt(Math.max(.00023, segment ** 2 - .25 * hip.distanceToSquared(distal)))
      const direction = distal.clone().sub(hip)
      mid.addScaledVector(V(-direction.y, direction.x).normalize(), rear ? bend : -bend)
      pose([hip, mid, distal, ankle])
    }
  }
}

function tabby(root) {
  const orange = new T.Color(0xb09174), cream = new T.Color(0xd4c9b9), rust = new T.Color(0x81573d)
  const coat = (stripe, white) => orange.clone().lerp(rust, smoothstep(stripe, .015, 1.12))
    .lerp(cream, clamp(white, 0, 1)).multiplyScalar(.95 - .084 * stripe)
  const flank = (x, y, z, front) => coat(stripes(y, x, z),
    smoothstep(front + y * .7 + .064 * sin(106 * z), .79, 1.12))
  const seat = node(root)
  const body = form(seat, null, [
    [.007, .035, .045, -.062], [.035, .103, .073, -.053], [.103, .112, .078, -.031],
    [.17, .093, .063, .002], [.232, .074, .061, .048], [.285, .052, .047, .076], [.325, .037, .041, .091]
  ], { tint: flank, n: 112, steps: 22 })
  fur(seat, body, .011, 109000)
  const head = node(root, .095, .32)
  const face = mesh(head, tabbyHead(coat), dyed)
  fur(head, face, .0053, 123000, 'face')
  const ears = [], eyes = [], rests = []
  const whisker = paint(0xa59b89, .94), lip = paint(0x4e3831)
  const pad = (y, z, s, offset = .2) => [.001 * (cheekX(y, z) + offset), .001 * y, .001 * z * s]
  for (const s of both) {
    const ear = node(head, -.011, .022, s * .033)
    ears.push(ear)
    const shell = form(ear, null, [
      [-.016, .017, .024], [.003, .016, .027, .001, .001 * s], [.019, .012, .024, .003, s * .005],
      [.036, .007, .016, -.001, s * .011], [.05, .004, .007, -.004, s * .018],
      [.055, .001, .001, -.006, s * .021]
    ], { n: 60, steps: 9, tint(x, y, z, front) {
      const pink = smoothstep(front, .27, .61) * smoothstep(y, .001, .012)
      const shadow = .42 + .58 * smoothstep(y + .15 * s * z, .007, .045)
      return coat(.24 + .15 * sin(y * 122), .12).lerp(new T.Color(0xb0786c).multiplyScalar(shadow), pink)
    } })
    const ep = shell.geometry.attributes.position
    for (let j = 0; j < ep.count; j++) {
      const x = ep.getX(j), y = ep.getY(j)
      ep.setX(j, x - .021 * smoothstep(x, .002, .015) * smoothstep(y, -.007, .014))
    }
    shell.geometry.computeVertexNormals()
    fur(ear, shell, .0041, 12200, 'ear')
    for (let j = 0; j < 32; j++) {
      const z = (-.018 + .029 * (j / 28)) * s
      const y = .003 + .007 * sin(j * 2.32)
      taper(ear, 0xd7b998, .00037, [[.012, y, z], [.013, y + .01, z + .003 * s],
        [.005, y + .016 + .007 * cos(j * 3.21), z + .008 * s]])
    }
    eyes.push(tabbyEye(head, s))
    const crease = [pad(-32.8, .2, s), pad(-32.7, 4, s), pad(-32.25, 8, s),
      pad(-31.4, 12, s), pad(-30, 16, s), pad(-28.9, 19, s)]
    taper(head, lip, .00071, crease)
    for (let i = 0; i < 13; i++) {
      const row = i % 4, col = Math.floor(i / 4)
      const y = -18.3 - row * 2.7 + col * .91 + .58 * cos(4.7 * i + s)
      const z = 10.3 + col * 3.54 + 1.13 * sin(i * 3.7 + s)
      const anchor = pad(y, z, s, .05)
      oval(head, 0x87725b, ...anchor, .00044, .00051, .00047)
      const lift = .009 - .005 * row + .003 * sin(12.8 * i * s)
      taper(head, whisker, .000153, [anchor,
        [anchor[0] + .0018 - .002 * col, .001 * y + lift * .54, (.03 + .002 * col) * s],
        [.071 - .0069 * col, .001 * y + lift, (.064 - .002 * row) * s],
        [.041 - .0094 * col + .009 * cos(i), .001 * y + lift * 1.6 - .009 + .005 * sin(i),
          (.084 + .017 * sin(i + s)) * s]])
    }
    for (let i = 0; i < 3; i++) taper(head, whisker, .000105, [pad(17 + i, 21 + i * 2, s),
      [.047, .029 + .002 * i, .031 * s], [.036 - .006 * i, .038 + .003 * i, (.042 + .006 * i) * s]])
    const haunch = form(seat, null, [[.016, .028, .022, -.018, s * .074], [.05, .076, .039, -.051, s * .069],
      [.115, .079, .046, -.049, s * .061], [.165, .042, .037, -.031, s * .061],
      [.19, .002, .002, -.025, s * .065]], { tint: flank, steps: 14 })
    fur(seat, haunch, .009, 29000)
    const foreGroup = node(seat)
    if(s<0)rests.push(foreGroup)
    const fore = form(foreGroup, null, [[.016, .017, .016, .09, .038 * s], [.045, .016, .015, .087, .038 * s],
      [.113, .022, .023, .076, .042 * s], [.184, .032, .03, .073, .041 * s],
      [.225, .02, .02, .062, .04 * s]], { tint(x, y) {
      return coat(stripes(y, x, s * .044), smoothstep(.073 - y, 0, .035))
    }, steps: 15 })
    fur(foreGroup, fore, .005, 12000, 'leg')
    for (const [x, z] of [[.099, .038], [.046, .081]]) {
      const toes = x>.09?foreGroup:seat
      oval(toes, 0xffe7cb, x, .016, z * s, .031, .016, .023)
      for (const i of [-1, 0, 1]) oval(toes, 0xffebd2, x + .021 - abs(i) * .003, .011, z * s + i * .012, .014, .011, .008)
    }
  }
  // A very shallow pad under the nostrils, with the philtrum descending
  // along the groove where the whisker beds meet.
  form(head, paint(0x966660, .58), [[-.019, .0005, .0005, .0787], [-.016, .0025, .0053, .0779],
    [-.0127, .0046, .0081, .0747], [-.0106, .0045, .0083, .072],
    [-.0091, .003, .0061, .0703], [-.0087, .001, .001, .0699]], { n: 42, steps: 6 })
  for (const s of both) {
    const nostril = oval(head, 0x462624, .078, -.0135, .0048 * s, .00094, .00103, .00218)
    nostril.rotation.set(.28 * s, -.52 * s, -.37, 'YXZ')
    taper(head, lip, .00042, [[.0785, -.0137, .0041 * s], [.0765, -.0125, .0068 * s],
      [.0743, -.0107, .0072 * s]])
  }
  taper(head, lip, .00041, Array.from({ length: 17 }, (_, i) => pad(-33 + .95 * i, 0, 1)))
  const tail = node(seat, -.126, .04, .05)
  const path = new T.CatmullRomCurve3([V(), V(-.04, -.018, .055), V(.014, -.019, .098),
    V(.136, -.02, .101), V(.224, -.02, .076), V(.272, -.019, .04)])
  const geo = new T.TubeGeometry(path, 120, .018, 18)
  const rgb = []
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const u = geo.attributes.uv.getX(i)
    rgb.push(...coat(cos(tau * 9 * u), smoothstep(u, .88, .98)))
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  fur(tail, mesh(tail, geo, dyed), .007, 18000, 'tail')
  oval(tail, 0xe6cdb2, .272, -.019, .04, .018, .018, .018)
  const lick=node(seat), paw=node(lick)
  const wrist=felineLeg(lick,false,coat)
  const toes = form(paw, null, [[-.017, .001, .001], [-.011, .019, .013], [.001, .024, .017, .004],
    [.011, .021, .016, .005], [.017, .013, .012, .003], [.019, .001, .001]], {
    steps: 6, n: 40, fold: .025, tint: (x, y) => coat(0, .85 + .12 * sin(134 * x + 20 * y))
  })
  fur(paw, toes, .0041, 9300, 'leg')
  const tongue=oval(head,0xb3585a,.066,-.033,0,.007,.01,.0065,-.4)
  root.userData.groom=(t,lift,dip,listen)=>{
    const a=lift
    lick.visible=a>0; rests[0].visible=!lick.visible
    const stroke=.5+.5*sin(16.44*t)
    head.rotation.y=lerp(head.rotation.y,.215,dip)
    head.rotation.z=lerp(head.rotation.z,-.54-.104*stroke,dip)
    head.position.y-=dip*(.014+.005*stroke)
    head.position.x+=dip*.015
    tongue.visible=dip>.91&&stroke>.41
    tongue.scale.y=.15+.81*stroke
    tongue.position.y=-.033-.006*stroke
    ears[0].rotation.y+=listen*.89
    ears[1].rotation.y-=.44*Math.exp(-(((t-279.16)/.13)**2))
    eyes.forEach(e=>e.narrow(1-dip*(.79+.18*stroke)))
    if(!lick.visible)return
    const p0=V(.062,.211,-.031)
    const p2=V(.094+.041*a+.052*sin(PI*a),.017+.194*a,-.037+.027*a)
    const elbow=V(.047+.011*a,.118+.008*a,-.047)
    wrist([p0,elbow,p2])
    paw.position.copy(p2)
    paw.rotation.z=a*.88
  }
  const walker = node(root)
  const move = tabbyWalk(walker, head, coat)
  root.userData.sniff = strength => {
    head.position.x+=.006*strength
    head.position.y+=.002*strength
    head.rotation.z+=.036*strength
    ears[1].rotation.y+=.31*strength
  }
  root.userData.walk = (distance, terrain) => {
    seat.visible = false
    walker.visible = true
    move(distance, terrain)
  }
  return (t, a) => {
    lick.visible=false;tongue.visible=false;rests[0].visible=true
    seat.visible = true
    walker.visible = false
    head.position.set(.095, .32, 0)
    head.rotation.set(.036 * sin(t * 3), 1.05 - a * 2.1, -.125 + .29 * sin(PI * a) + .02 * cos(t * 4), 'YXZ')
    tail.rotation.y = -.045 + .058 * sin(2.71 * t)
    ears.forEach((e, i) => {
      e.rotation.y = both[i] * (-.3 - .74 * pow(Math.max(0, sin(t * 4.4 - i * .77)), 12)) + .3 - .6 * a
      const blink = pow(Math.max(0, cos(t * 2.2 - 3.5)), 80)
      eyes[i].look(.93 - .92 * blink, .61 * sin(1.76 * t) + .83 * (a - .5))
    })
  }
} // tabby

function penguin(root) {
  const body = node(root, 0, .061)
  const head = node(body, .056, .671)
  const wings = []
  const down = new T.Color(0xfff9e6), slate = new T.Color(0x1c2737)
  const throat = new T.Color(0xffac39)
  form(body, null, [
    [-.057, .09, .075, -.088], [-.021, .152, .133, -.061], [.077, .185, .164, -.03],
    [.254, .183, .157, -.009], [.428, .157, .149, .01], [.519, .135, .13, .025],
    [.618, .103, .096, .036], [.697, .094, .092, .053], [.756, .04, .057, .058]
  ], { n: 100, steps: 10, tint(x, y, z, front) {
    const seam = -.31 + smoothstep(y, .41, .69) * .65 + .13 * sin(6 * y)
    const belly = smoothstep(front - seam, -.05, .035)
    return slate.clone().lerp(down.clone().lerp(throat, smoothstep(y, .45, .72)), belly)
  } })
  form(head, 0x101823, [
    [-.093, .052, .064, -.017], [-.047, .101, .095], [.022, .102, .094, .005],
    [.08, .087, .082, .013], [.114, .051, .057, .012], [.126, .003, .003, .012]
  ])
  const bill = form(head, 0x1c2125, [[0, .041, .037], [.071, .021, .027, .002],
    [.135, .016, .013, .014], [.172, .006, .003, .036], [.18, .001, .001, .047]])
  bill.position.set(.067, .019, 0)
  bill.rotation.z = -PI / 2
  for (const s of both) {
    const wing = node(body, -.015, .532, .123 * s)
    wings.push(wing)
    form(wing, 0x202c3a, [
      [-.417, .004, .003, -.159], [-.365, .039, .014, -.131],
      [-.242, .061, .02, -.078], [-.095, .071, .027, -.016], [-.005, .051, .023], [.04, .002, .002]
    ])
    arc(wing, 0xf6f1df, .006, [[-.149, -.408, 0], [-.06, -.3, 0], [.007, -.21, 0], [.051, -.115, 0]])
    const cheek = oval(head, 0xffb438, -.012, -.027, .094 * s, .049, .033, .011, -.38)
    cheek.rotation.x = -.19 * s
    oval(head, 0xffc248, .008, -.055, .089 * s, .029, .038, .011, .5)
    const eye = node(head, .068, .041, .067 * s)
    eye.rotation.y = .66 * s
    oval(eye, 0x565958, 0, 0, 0, .014, .013, .01)
    oval(eye, paint(black, .12), 0, 0, .005 * s, .011, .011, .007)
    oval(eye, pearl, .003, .004, .011 * s, .002, .002, .002)
    arc(head, 0xee6730, .006, [[.086, .004, .033 * s], [.126, -.003, .026 * s],
      [.196, -.01, .011 * s], [.224, -.018, .004 * s]])
    const foot = node(root, .032, .022, .074 * s)
    foot.rotation.y = -.26 * s
    oval(foot, night, .028, 0, 0, .082, .022, .051)
    for (const j of [-1, 0, 1]) {
      const z = .044 * j
      rod(foot, ink, [0, 0, 0], [.115, -.01, z], .021, .011)
      rod(foot, black, [.103, -.009, z], [.135, -.019, z], .01, .001)
    }
  }
  oval(body, ink, -.219, .007, 0, .143, .034, .068, .24)
  return (t, a) => {
    body.rotation.x = .039 * sin(t * 4.6)
    body.position.y = .061 + .005 * abs(cos(t * 4.6))
    head.rotation.set(.044 * cos(t * 3), .16 - 1.27 * a, -.32 + .15 * a + .04 * sin(3 * t), 'YXZ')
    wings.forEach((wing, i) => {
      wing.rotation.x = -both[i] * (.23 + .18 * sin(PI * a) + .068 * sin(4.6 * t + i * PI))
      wing.rotation.z = .06 * cos(3.8 * t)
    })
  }
} // penguin

function pigeon(root) {
  const body = node(root, 0, .107)
  const head = node(body, .081, .067)
  const wings = [], legs = []
  const dove = 0x8492a5
  oval(body, 0x717e90, -.012, -.008, 0, .113, .061, .059, .23)
  oval(body, 0xa6abba, .037, -.016, 0, .065, .048, .051, -.5)
  form(body, null, [
    [-.022, .047, .045, .05], [.012, .051, .053, .054], [.048, .04, .039, .065],
    [.08, .034, .03, .082], [.09, .02, .018, .082]
  ], { tint(x, y, z, front) {
    const i = sin(y * 91 + z * 57 + front)
    return new T.Color(0x324353).lerp(new T.Color(i > 0 ? 0x236864 : 0x654078), abs(i) * .86)
  } })
  oval(head, 0x3f4d60, .005, .018, 0, .042, .037, .033)
  rod(head, night, [.035, .015, 0], [.073, .005, 0], .011, .001)
  oval(head, pearl, .044, .021, 0, .011, .006, .008, -.35)
  for (let j = -4; j <= 4; j++) {
    const feather = oval(body, j % 2 ? 0x455166 : 0x535e72, -.132, -.018, j * .008, .084 - .002 * abs(j), .007, .013)
    feather.rotation.y = .047 * j
  }
  for (const s of both) {
    oval(head, 0xf49e47, .021, .024, s * .028, .007, .007, .004)
    oval(head, black, .022, .024, s * .031, .004, .004, .002)
    const leg = node(body, .006, -.043, .022 * s)
    legs.push(leg)
    rod(leg, 0xb45d5c, [0, 0, 0], [-.008, -.031, 0], .006)
    rod(leg, 0xd16a60, [-.008, -.031, 0], [.002, -.058, 0], .004)
    for (const j of [-1, 0, 1]) arc(leg, 0xb45d5c, .0024, [[.002, -.058, 0],
      [.018, -.058, .008 * j], [.033, -.064, .014 * j]], 6)
    const wing = node(body, .028, .023, s * .036)
    const tip = node(wing, -.009, .004, .135 * s)
    wings.push({ wing, tip })
    oval(wing, dove, -.025, 0, .07 * s, .062, .019, .102)
    for (let j = 0; j < 11; j++) {
      const u = j / 10
      const primary = oval(tip, j % 2 ? 0x4a5469 : 0x414e62,
        -.071 + .095 * u, 0, (.03 + .082 * u) * s, .018, .0045, .087 - .018 * u * u)
      primary.rotation.y = -s * (1.32 - u * 1.26)
      oval(wing, j % 2 ? 0x78869a : 0x8692a4, -.059, .002, (.018 + u * .127) * s, .064, .009, .015)
    }
    for (const x of [-.072, -.036])
      arc(wing, 0x3f4c5c, .007, [[x, .015, .04 * s], [x + .01, .018, .085 * s], [x + .016, .011, .144 * s]])
  }
  return (t, a = 1) => {
    const phase = tau * t * 4.8
    body.rotation.z = lerp(.14, -.15 + .037 * sin(phase), a)
    head.rotation.y = .21 * sin(5 * t)
    head.position.x = .081 + .009 * sin(8 * t)
    wings.forEach(({ wing, tip }, i) => {
      const s = both[i]
      wing.rotation.set(-s * a * (.28 + .78 * sin(phase)), -s * (1.39 - 1.27 * a), 1.39 * (1 - a), 'YXZ')
      tip.rotation.set(-s * .61 * a * sin(phase - .86), -s * .19 * (1 - a), 0, 'YXZ')
      tip.scale.z = .57 + .43 * a
      wing.scale.z = .75 + .25 * a
      wing.scale.x = .43 + .57 * a
      wing.position.y = .007 + .016 * a
      wing.position.z = s * (.047 - .011 * a)
      legs[i].rotation.z = -1.43 * a
    })
  }
} // pigeon

import {portrait} from './portrait.js'


// Street close-up. A continuous last gives the sole, welt and upper the same footprint.
function laceUp(foot){
  foot.clear()
  const lining=paint(0x1c191a,.78), suede=paint(0x382623,.67)
  const seam=paint(0x795c45,.69), tread=paint(0x161619,.89)
  const loop=[[.182,.006],[.158,.044],[.104,.059],[.039,.054],[-.004,.045],[-.069,.049],[-.093,.028],[-.1,0]]
  function band(col,rows){
    const shape=new T.CatmullRomCurve3([...loop,...loop.slice(1,-1).reverse().map(([x,z])=>[x,-z])].map(([x,z])=>V(x,0,z)),true)
    const verts=[],faces=[],n=72
    for(const [j,[y,scale]] of rows.entries())for(let i=0;i<n;i++){
      const p=shape.getPoint(i/n)
      verts.push(.04+(p.x-.04)*scale,y+.011*smoothstep(p.x,.1,.19),p.z*scale)
      if(j){
        const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n
        faces.push(a,a+n,b,b,a+n,b+n)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    geo.setIndex(faces);geo.computeVertexNormals()
    mesh(foot,geo,col)
  }
  band(tread,[[0,.92],[.003,1],[.012,1.015],[.019,1.005]])
  band(seam,[[.018,1.005],[.023,1.012],[.026,1],[.026,.01]])
  band(suede,[[.025,.995],[.037,.989],[.052,.941],[.065,.868],[.069,.754],[.07,.01]])
  form(foot,suede,[[.043,.085,.047,.005],[.068,.095,.051,.006],[.101,.083,.055,-.009],[.138,.069,.059,-.024],[.158,.066,.055,-.025],[.16,.024,.01,-.02]],{fold:.021})
  for(const s of both){
    arc(foot,lining,.003,[[-.09,.042,.024*s],[-.059,.061,.043*s],[-.038,.107,.052*s],[-.042,.142,.058*s]])
    arc(foot,seam,.0011,[[.142,.049,.043*s],[.115,.057,.051*s],[.093,.061,.047*s],[.064,.086,.036*s]])
    for(let j=0;j<5;j++){
      const x=.093-.011*j,y=.073+.011*j
      ring(foot,steel,x-.008,y,.026*s,.005,.001,12).rotation.y=.79
      arc(foot,lining,.0027,[[x-.01,y,-.026*s],[x+.002,y+.004,0],[x-.019,y+.011,.026*s]])
    }
  }
  for(let i=-4;i<9;i++)oval(foot,lining,.014*i,.016,.052+.005*sin(i*.62),.003,.003,.001)
}
function footwear(g, boot) {
  const base = boot ? 0x161a22 : 0x232327
  box(g, rubber, .044, .019, 0, .293, .038, .114, .018)
  box(g, boot ? pearl : 0x8e8679, .044, .035, 0, .293, .013, .113, .006)
  oval(g, base, .05, .064, 0, .145, .043, .058, -.078)
  oval(g, base, -.012, .096, 0, .08, .071, .06)
  if (boot) {
    form(g, base, [[.055, .061, .049], [.13, .081, .07], [.26, .073, .07, .023], [.26, 0, 0, .023]])
    for (const y of [.093, .157, .218]) {
      oval(g, 0x414655, .009, y, 0, .091, .016, .074)
      box(g, steel, .023, y, .074, .05, .021, .01, .005)
    }
  } else {
    for (let j = 0; j < 4; j++) {
      const x = .039 + .015 * j, y = .137 - .01 * j
      arc(g, night, .004, [[x, y - .011, -.04], [x, y, 0], [x, y - .011, .04]])
    }
  }
}

// Volumes modelled in unit-length bone space. Axis endpoints are posed in
// character space, so hand contacts remain on the lens, poles or bars.
function limb(g, c, r, lower = false, cloth = true) {
  const bone = node(g)
  form(bone, c, [[-.09, .001, .001], [-.035, .82 * r, .83 * r], [.12, r, .98 * r],
    [.36, .97 * r, .96 * r], [.65, .82 * r, .83 * r], [.79, .88 * r, .85 * r],
    [.87, .77 * r, .78 * r], [.94, .79 * r, .8 * r], [1, .71 * r, .74 * r],
    [1.055, .001, .001]], { fold: cloth ? .09 : .021, steps: 3, n: 20 })
  if (lower) rod(bone, ink, [0, .89, 0], [0, 1.018, 0], r * .83, .73 * r)
  return bone
}

function torso(g, c, jacket = false) {
  form(g, c, [
    [jacket ? -.157 : -.06, .125, .18], [0, .135, .177], [.142, .112, .154],
    [.201, .126, .163], [.367, .145, .204, .006], [.446, .13, .214],
    [.477, .114, .211], [.51, .099, .174], [.552, .077, .078], [.554, 0, 0]
  ], { fold: jacket ? .045 : .017, steps: 4, n: 38 })
  if (!jacket) rod(g, skin, [.002, .49, 0], [.028, .636, 0], .065, .058)
  else {
    form(g,skin,[[.5,.081,.079],[.56,.06,.058,.018],[.599,.05,.051,.028],[.628,.042,.043,.034],[.66,.031,.031,.034],[.67,0,0,.033]])
    const web = paint(0x202330,.95)
    form(g,web,[[.498,.101,.105],[.548,.093,.096],[.563,.094,.093],[.588,.087,.088],[.596,.084,.086],[.6,.069,.073],[.581,.06,.06],[.57,0,0]],{fold:.085,steps:5,n:64})
    for(let j=0;j<4;j++){
      const y=.56+.009*j
      arc(g,ink,.0033,Array.from({length:29},(_,i)=>[.084*cos(i*PI/14),y+.002*sin(i*.6)+.004*cos(i*PI/7),.084*sin(i*PI/14)]),60)
    }
  }
  if (!jacket) return
  form(g, ink, [[.442, .116, .129], [.51, .12, .134], [.569, .099, .11, -.014], [.572, .069, .075], [.561, 0, 0]])
  const zipMat = paint(0x333940,.37,.61)
  const seam = paint(0x373737,.64,.1)
  const zip = [[.13,-.151,0],[.143,0,0],[.122,.14,0],[.133,.204,0],[.158,.362,0],[.136,.448,0],[.128,.503,0],[.09,.56,0]]
  arc(g,night,.0078,zip,53)
  const curve = new T.CatmullRomCurve3(zip.map(a=>V(...a)))
  for(let j=0;j<114;j++){
    const p = curve.getPointAt(j/124)
    box(g,zipMat,p.x+.007,p.y,(j%2-.5)*.003,.004,.0021,.006)
  }
  const pull=curve.getPointAt(114/124)
  box(g,zipMat,pull.x+.011,pull.y,0,.009,.021,.013,.003)
  arc(g,rubber,.0026,[[pull.x+.011,pull.y,0],[.148,.476,.003],[.156,.453,.009]])
  box(g,0xb84c28,.156,.451,.009,.006,.019,.006,.002)
  for (const s of both) {
    for (const [y,z,x] of [[.477,.092,.107],[.422,.126,.11],[.379,.142,.114]]) {
      arc(g,night,.0014,[[x,y,z*s],[x+.02,y-.026,(z-.03)*s],[x+.031,y-.055,(z-.051)*s]])
    }
    arc(g,night,.0046,[[.064,.493,.145*s],[.079,.421,.179*s],[.083,.361,.187*s],[.078,.223,.146*s],[.056,.11,.147*s],[.079,-.15,.149*s]])
    arc(g,night,.005,[[.085,-.098,.141*s],[.097,-.014,.127*s],[.092,.065,.115*s]])
    arc(g,seam,.0015,[[-.085,.545,.072*s],[-.041,.514,.162*s],[0,.474,.216*s]])
    arc(g,night,.0038,[[.094,.536,.077*s],[.119,.493,.069*s],[.149,.391,.063*s],[.148,.337,.064*s]])
  }
  for(let i=0;i<3;i++){
    const tag=box(g,i===0?0xd54225:0xcbc6b8,.145,.383,.081+.009*i,.003,.011,.006,.001)
    tag.rotation.set(.33,-.49,0)
  }
}

function stillCamera(g) {
  const alloy = paint(0x34373d, .38, .54)
  const enamel = paint(black, .32, .28)
  box(g, rubber, -.02, 0, 0, .071, .106, .17, .013)
  box(g, alloy, -.018, .044, 0, .068, .019, .17, .005)
  box(g, ink, -.021, .052, 0, .074, .035, .059, .011)
  box(g, rubber, -.059, .048, 0, .024, .031, .046, .006)
  box(g, glass, -.072, .049, 0, .004, .021, .032)
  const cup = ring(g, rubber, -.073, .049, 0, .018, .006)
  cup.rotation.y=PI/2
  cup.scale.y=.81
  box(g, black, -.055, 0, -.015, .01, .073, .119, .004)
  box(g, glass, -.061, 0, -.015, .002, .064, .107)
  box(g, rubber, .011, -.004, .07, .063, .095, .047, .016)
  for (const z of [-.061, .055]) {
    rod(g, enamel, [-.024, .051, z], [-.024, .065, z], .017, .017, 32)
    rod(g, steel, [-.024, .064, z], [-.024, .067, z], .013)
  }
  for (let i = 0; i < 4; i++) {
    const y = -.037 + .018 * i
    rod(g, alloy, [-.056, y, .063], [-.061, y, .063], .005)
  }
  rod(g, enamel, [-.054, .021, .064], [-.064, .021, .064], .014)
  rod(g, steel, [.029, .037, .066], [.029, .045, .066], .009)
  const zoom = (c, x, width, r, end = r) => rod(g, c, [x, 0, 0], [x + width, 0, 0], r, end, 64)
  zoom(steel, .009, .015, .041)
  zoom(enamel, .024, .148, .04, .054)
  zoom(alloy, .053, .019, .046)
  for (const [x, width, radius] of [[.03, .021, .045], [.073, .048, .05], [.133, .023, .054]]) {
    zoom(rubber, x, width, radius)
    for (let i = 0; i < 68; i++) {
      const a = tau * i / 68
      const rib = box(g, rubber, x + width * .5, cos(a) * radius, sin(a) * radius, width, .0018, .0018)
      rib.rotation.x = a
    }
  }
  zoom(red, .159, .004, .055)
  zoom(alloy, .164, .012, .055)
  zoom(black, .176, .003, .051)
  zoom(glass, .179, .002, .047)
  oval(g, paint(0x254260, .06, .52), .181, 0, 0, .004, .042, .042)
  zoom(black, .184, .001, .018)
  for (const r of [.027, .04, .05, .054]) ring(g, alloy, .181, 0, 0, r, .0013).rotation.y = PI / 2
  arc(g, 0x598fb4, .0014, [[.185, .021, -.021], [.185, .029, 0], [.185, .024, .014]])
  g.name = 'Camera mount'
}

import {palmMesh} from './wardrobe.js'

// The red webbing bends along the moving camera strap, still showing its
// broad face when it twists as the lens is pulled up towards the eye.
function webbing(g, s) {
  const geo = new T.BufferGeometry()
  const count = 36
  const pos = new T.BufferAttribute(new Float32Array((count + 1) * 3 * 4), 3)
  const indices = [], rgb = []
  for (let j = 0; j <= count; j++) {
    const i = j * 4
    for (let k = 0; k < 4; k++) {
      rgb.push(...new T.Color(k === 1 || k === 2 ? 0xe61c10 : 0xff755a))
      if (j < count && k < 3) indices.push(i + k, i + k + 4, i + k + 1, i + k + 1, i + k + 4, i + k + 5)
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  mesh(g, geo, paint(0xffffff, .63, .02, { side: T.DoubleSide, vertexColors: true }))
  return (end, lift) => {
    const p = new T.CatmullRomCurve3([V(-.128, .512, -.007 * s), V(-.103, .522, .112 * s),
      V(.015, .518, .158 * s), V(.13, .393, s * .19), V(.163, .252, s * (.181 + .023 * lift)),
      V(.224, .202, s * .17), V(.295, .221 + lift * .047, s * .149), end])
    const width = V(0, 1, 0)
    for (let j = 0; j <= count; j++) {
      const u = j / count
      const center = p.getPoint(u), tangent = p.getTangent(u)
      width.addScaledVector(tangent, -tangent.dot(width)).normalize()
      width.lerp(V(.52, .1, .84 * s), .11 * smoothstep(u, .04, .29)).normalize()
      for (const [k, offset] of [-.017, -.015, .015, .017].entries()) {
        const pt = center.clone().addScaledVector(width, offset)
        pos.setXYZ(j * 4 + k, ...pt)
      }
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
}

function photographer(root) {
  const trunk = node(root, -.013, .975)
  torso(trunk, ink, true)
  const head = node(trunk, .046, .688)
  root.userData.look = (turn,pitch)=>{head.rotation.y = turn;head.rotation.z = pitch}
  const blink = portrait(head)
  const cam = node(trunk)
  stillCamera(cam)
  const arms = [], legs = []
  for (const s of both) {
    const x = -.031 + .108 * s
    const foot = node(root, x, 0, .164 * s)
    foot.rotation.y = -.17 * s
    footwear(foot, false)
    const knee = [.067 + .081 * s, .541, .135 * s]
    const thigh = limb(root, 0x34383f, .105), shin = limb(root, 0x34383f, .089)
    const cap = node(root)
    oval(cap, 0x34383f, 0, 0, 0, .08, .078, .082)
    legs.push({ s, foot, thigh, shin, cap, x, knee })
    const upper = limb(trunk, ink, .086), lower = limb(trunk, ink, .078, true)
    const cuff=node(trunk)
    form(cuff,ink,[[-.071,.04,.04],[-.048,.061,.056],[-.016,.068,.068],[.002,.058,.064],[.013,.066,.064],[.035,.061,.06],[.065,.045,.048],[.076,.002,.002]],{n:36,steps:5,fold:.13})
    const strap = webbing(trunk, s)
    arms.push({ s, upper, lower, strap, cuff })
  }
  const grip = node(cam)
  const shooting = palmMesh(grip,false,3.95,true)
  shooting.position.set(-.057,-.025,.107)
  rod(grip,rubber,[-.055,-.056,.105],[-.055,-.029,.105],.049,.036,32)
  shooting.rotation.set(PI/2,.031,.196,'ZYX')
  for(const s of both)rod(cam,steel,[-.046,.036,.08*s],[-.046,.036,.09*s],.005)
  const supporting = palmMesh(cam,false,2.41,true)
  supporting.position.set(.071,-.063,-.064)
  rod(cam,rubber,[.058,-.094,-.074],[.067,-.073,-.068],.046,.04,32)
  oval(cam,ink,.066,-.078,-.073,.048,.036,.038)
  supporting.rotation.set(PI,-PI/2+.31,0,'YXZ')
  const palm = node(root)
  palm.name = 'Reaching hand'
  const placeArms = (lift, release = 0) => {
    grip.visible = release === 0
    palm.visible = release > 0
    const local = v => V(...v).applyQuaternion(cam.quaternion).add(cam.position)
    const free = V(.530, .279, .170)
    arms.forEach(({ s, upper, lower, strap, cuff }) => {
      const shoulder = V(.006, .446, s * .194)
      const wrist = local(s === 1 ? [-.039, -.055, .105] : [.062, -.083, -.071])
      if (release > 0 && s > 0) {
        const origin = wrist.clone().applyQuaternion(trunk.quaternion).add(trunk.position)
        palm.position.copy(origin).lerp(free, release)
        palm.position.z += .097 * sin(PI * release)
        palm.rotation.z = -.46 * (1 - release)
        wrist.copy(palm.position).sub(trunk.position).applyQuaternion(trunk.quaternion.clone().invert())
      }
      const axis = wrist.clone().sub(shoulder)
      const length = axis.length()
      axis.normalize()
      const pole = V(.15, -1, s * (.41 + .42 * lift))
      const reach = .5 * (length + (.324 ** 2 - .298 ** 2) / length)
      const elbow = pole.addScaledVector(axis, -pole.dot(axis)).normalize()
        .multiplyScalar(Math.sqrt(Math.max(0, .324 ** 2 - reach ** 2)))
        .add(shoulder).addScaledVector(axis, reach)
      aim(upper, shoulder, elbow)
      aim(lower, elbow, wrist)
      cuff.position.copy(elbow)
      cuff.quaternion.copy(lower.quaternion).slerp(upper.quaternion,.45)
      strap(local([-.046, .036, s * .089]), lift)
    })
  }

  // Solve knees in each leg's sagittal plane. Keep the support sole fixed
  // during running and roll the trailing boot onto its toe for the crouch.
  function poseLeg(leg, x, y, z, pitch, spread, blend = 1) {
    const { foot, s, thigh, shin, cap, knee } = leg
    foot.position.set(x, y, z)
    foot.rotation.set(0, spread, pitch, 'YXZ')
    const hip = trunk.position.clone().add(V(-.001, -.034, s * .095))
    const ankle = V(0, .091).applyQuaternion(foot.quaternion).add(foot.position)
    const mid = hip.clone().lerp(ankle, .5)
    const dir = ankle.clone().sub(hip)
    const bend = Math.sqrt(Math.max(.0003, .443 ** 2 - .25 * dir.lengthSq()))
    const pole = V(1, 0, .21 * s)
    dir.normalize()
    pole.addScaledVector(dir, -pole.dot(dir)).normalize()
    mid.addScaledVector(pole, bend).lerp(V(...knee), 1 - blend)
    mid.y = Math.max(.096, mid.y)
    cap.visible = blend > 0
    cap.position.copy(mid)
    aim(thigh, hip, mid)
    aim(shin, mid, ankle)
  }
  root.userData.walk = distance => {
    const period = 2.23, phase = distance / period * tau
    trunk.position.set(-.049, .883 - .043 * cos(2 * phase - 1.76), .026 * sin(phase))
    trunk.rotation.set(.043 * cos(phase), -.174 * cos(phase), -.272 - .041 * sin(2 * phase), 'YXZ')
    head.rotation.set(-.021 * cos(phase), .161 * cos(phase), .255 + .026 * sin(2 * phase))
    cam.position.set(.331, .32 + .038 * cos(2 * phase), .025)
    cam.rotation.z = -.116 + .052 * sin(2 * phase)
    placeArms(0)
    for (const leg of legs) {
      const { s } = leg
      const { travel, lift, swing } = footfall(distance, period, s > 0 ? .5 : 0, .334, .277)
      const pitch = -1.17 * sin(PI * swing) * (1 - smoothstep(swing, .36, .83))
      const x = travel - .246 * sin(PI * swing) ** 2 * (1 - smoothstep(swing, .27, .76))
      poseLeg(leg, x, Math.max(lift, -.186 * sin(pitch)), .097 * s, pitch, -.047 * s)
    }
  }
  root.userData.kneel = amount => {
    const a = smoothstep(amount, 0, 1)
    if (!a) return
    trunk.position.set(-.013 - .143 * a, .975 - .548 * a, 0)
    trunk.rotation.set(0, .083 * a, -.85 * a, 'YXZ')
    head.rotation.z = -.36 + .315 * a
    head.rotation.y = -.18 * a
    cam.position.lerp(V(.245, .24, -.062), a)
    cam.rotation.z += .203 * a
    placeArms(0, smoothstep(amount, .31, .94))
    for (const leg of legs) {
      const { s, x } = leg
      const trailing = s > 0
      const pitch = trailing ? -1.09 * smoothstep(a, .18, .97) : 0
      const step = trailing ? smoothstep(a, 0, .59) : smoothstep(a, .58, .96)
      const sole = -.19 * sin(pitch)
      poseLeg(leg, lerp(x, trailing ? -.563 : .194, step), sole + .026 * sin(PI * step),
        (.164 + .024 * a) * s, pitch, -.17 * s, a)
    }
  }
  return (t, a) => {
    trunk.position.set(-.013, .975, 0)
    trunk.rotation.set(0, 0, 0)
    head.rotation.set(0, 0, 0)
    for (const leg of legs) poseLeg(leg, leg.x, 0, .164 * leg.s, 0, -.17 * leg.s, 0)
    const breath = sin(t * 3) * .006
    const lift = smoothstep(a, 0, 1)
    head.rotation.z = -.36 * (1 - lift) + breath
    head.position.x = .046 + .046 * lift
    blink(t, smoothstep(lift,.76,.94))
    cam.position.set(.376 - lift * .145 + .058 * sin(PI * lift), .204 + lift * .441 + breath, .03)
    cam.rotation.z = -.38 * (1 - lift) + .46 * breath
    shooting.rotation.x = PI/2 + .06 * smoothstep(a, .97, 1)
    placeArms(lift)
  }
} // photographer

function visor(head, kind) {
  const ski = kind === 'skier', moto = kind === 'moto'
  const shell = paint(ski ? pearl : red, .36, .18)
  const lens = paint(ski ? 0x287996 : 0x173344, .11, .6)
  oval(head, ink, 0, -.011, 0, .109, .13, .107)
  oval(head, shell, -.018, .047, 0, .134, .121, .126)
  oval(head, rubber, .085, .013, 0, .069, .067, .126)
  oval(head, lens, .096, .014, 0, .065, .055, .122)
  arc(head, ski ? 0x87e3ff : 0x9dafc9, .003,
    [[.12, .033, -.107], [.148, .036, -.051], [.156, .035, .008], [.131, .04, .092]])
  for (const s of both) {
    arc(head, night, .018, [[.085, .021, .112 * s], [-.011, .029, .118 * s], [-.117, .036, .073 * s]])
    oval(head, ink, -.018, -.026, s * .103, .051, .062, .021)
    if (moto) {
      arc(head, shell, .034, [[-.056, -.043, .084 * s], [.047, -.081, .084 * s], [.148, -.083, .034 * s]])
      arc(head, pearl, .008, [[-.097, .064, .096 * s], [-.02, .107, .109 * s], [.084, .107, .072 * s]])
    } else {
      ring(head, rubber, -.017, -.022, s * .12, .023, .004)
    }
  }
  if (moto) {
    oval(head, shell, .105, .108, 0, .134, .014, .115, .082)
    box(head, ink, .166, -.078, 0, .066, .058, .079, .016)
  } else {
    for (let j = -1; j <= 1; j++) oval(head, ink, .046, .146, j * .036, .035, .008, .009, -.45)
    arc(head, 0x673722, .025, [[-.103, -.013, 0], [-.193, -.044, -.012], [-.276, -.037, .044]])
  }
}

function glove(g, c = rubber) {
  oval(g, c, 0, 0, 0, .068, .039, .041)
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * .02
    rod(g, c, [.027, .021, z], [.064, .013, z], .013, .012)
    rod(g, c, [.064, .013, z], [.054, -.023, z], .012, .009)
  }
  oval(g, c, .013, -.007, .032, .036, .019, .017, .54)
}

function skiPair(root) {
  const poles = []
  for (const s of both) {
    const ski = node(root, s * .082, 0, s * .192)
    const deck = form(ski, ink, [
      [-.87, .003, .044, .044], [-.809, .009, .061, .016], [-.46, .009, .05, .009],
      [.11, .01, .043, .014], [.713, .008, .063, .01], [.867, .007, .067, .036],
      [.947, .007, .052, .082], [.971, .004, .002, .106]
    ], { n: 20 })
    deck.geometry.rotateZ(-PI / 2).rotateX(PI)
    for (const x of [-.11, .195]) box(ski, steel, x, .043, 0, .081, .048, .084, .008)
    box(ski, red, .552, .021, 0, .316, .004, .061)
    box(ski, amber, -.63, .022, 0, .278, .004, .034)
    const pole = node(root)
    poles.push(pole)
    rod(pole, ink, [0, 0, 0], [0, .15, 0], .017)
    rod(pole, steel, [0, .13, 0], [0, 1, 0], .009, .006)
    rod(pole, night, [0, .91, 0], [0, .921, 0], .048)
    rod(pole, ink, [0, .92, 0], [0, 1.02, 0], .006, .002)
  }
  return poles
}

function surfboard(root) {
  const deck = form(root, pearl, [
    [-.96, .014, .092, .062], [-.867, .025, .162, .046], [-.567, .032, .214, .031],
    [0, .032, .247, .032], [.483, .024, .213, .046], [.771, .018, .15, .08],
    [.998, .009, .028, .149], [1.02, .004, .001, .167]
  ], { n: 48, steps: 6 })
  deck.geometry.rotateZ(-PI / 2).rotateX(PI)
  arc(root, 0xb39065, .004, [[-.958, .077, 0], [-.46, .063, 0], [0, .065, 0], [.47, .069, 0],
    [.782, .098, 0], [1.015, .165, 0]])
  for (const s of both) {
    oval(root, 0x26464a, -.595, .064, .079 * s, .213, .008, .095)
    oval(root, night, -.699, -.032, .109 * s, .089, .061, .008, .91)
    arc(root, 0x117482, .01, [[-.943, .06, .104 * s], [-.549, .031, .214 * s],
      [0, .032, .245 * s], [.5, .047, .207 * s], [.764, .08, .15 * s], [.993, .15, .021 * s]])
  }
  oval(root, night, -.84, -.042, 0, .093, .089, .009, .79)
  arc(root, rubber, .006, [[-.867, .073, .031], [-1.09, .04, .18], [-.858, .087, .223], [-.45, .15, .045]])
}

function motocross(root) {
  const frame = node(root)
  const wheels = [], forks = [], swing = [], chain = []
  const alloy = paint(0x626670, .35, .68)
  const brass = paint(0xad7340, .33, .64)
  const magnesium = paint(0x45413d, .44, .52)
  const stripe = paint(0x24303b, .56, .22)
  // Powder clings to the tread and the backs of the guards, remaining
  // anchored to each rigid part as the wheels and suspension move.
  function dusty(color, strength, roughness, metalness = 0) {
    const m = paint(color, roughness, metalness)
    m.customProgramCacheKey = () => 'sand-' + strength
    m.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 vDust;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvDust=position;')
      shader.fragmentShader = 'varying vec3 vDust;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
        vec3 pDust = vDust * vec3(31., 84., 63.);
        float streak = sin(pDust.y + 2.1*sin(pDust.x)) * .16
          + .13*sin(pDust.z + pDust.x + .4*pDust.y) + .12*sin(3.8*pDust.y+sin(3.1*pDust.z));
        float grit = fract(sin(dot(floor(vDust*781.),vec3(35.11,17.76,89.93)))*19453.7);
        float powder = ${strength.toFixed(3)} * (.32 + streak + .22*grit + .33*step(.961,grit));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32,.19,.083), clamp(powder,0.,.76));`)
    }
    return m
  }
  const tyre = dusty(0x181617, .16, .95), knob = dusty(0x302824, .28, .93)
  const orange = dusty(0xed471b, .084, .4, .18), ivory = dusty(0xe4dacc, .23, .52, .08)
  const rim = paint(0x37383e, .26, .68)
  const panel = (c, side, z, width, points) => {
    const path = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
    const geo = new T.ExtrudeGeometry(path, { depth: width, bevelSegments: 2,
      bevelThickness: .0015, bevelSize: .002, steps: 1 })
    return mesh(frame, geo, c, 0, 0, z * side - width * .5)
  }
  const axis = (g, c, x, y, z, radius, depth, n = 24) =>
    rod(g, c, [x, y, z - depth / 2], [x, y, z + depth / 2], radius, radius, n)
  const wheelHub = .354
  for (const s of both) {
    const wheel = node(root, s * .71, wheelHub)
    wheel.name = s === 1 ? 'Front wheel' : 'Rear wheel'
    wheels.push(wheel)
    const rear = s < 0, bead = rear ? .239 : .263
    const width = rear ? .064 : .049
    const tyreRadius = (.34 - bead) * .5
    const casing = ring(wheel, tyre, 0, 0, 0, bead + tyreRadius, tyreRadius, 96)
    casing.geometry.scale(1, 1, width / tyreRadius)
    for (const face of both) {
      ring(wheel, rim, 0, 0, face * width * .44, bead, .011, 72)
      ring(wheel, steel, 0, 0, face * width * .48, bead + .006, .003, 72)
      ring(wheel, orange, 0, 0, face * (width * .44 + .01), bead - .002, .0024, 72)
      ring(wheel, tyre, 0, 0, face * width * .94, bead + tyreRadius * .76, .0036, 72)
      axis(wheel, alloy, 0, 0, face * .04, rear ? .058 : .046, .012)
      axis(wheel, steel, 0, 0, face * .078, .018, .022, 6)
    }
    // Five offset rows of staggered knobs wrap down the sidewall. The
    // centre blocks' outside corners trace the rolling circle within 0.5mm.
    const rows = rear ? 39 : 44
    for (let j = 0; j < rows; j++) {
      for (let k = -2; k <= 2; k++) {
        const a = (j + .43 * (k % 2) + .13 * (j % 2)) * tau / rows
        const b = .418 * k, edge = Math.abs(k) === 2
        const r = .34 - tyreRadius * (1 - cos(b))
        const z = width * sin(b)
        const lug = box(wheel, j % 7 === 0 ? tyre : knob, cos(a) * r, sin(a) * r, z,
          edge ? .024 : .027, edge ? .025 : j % 2 ? .031 : .027, width * .344)
        lug.rotation.set(0, -b, a, 'ZYX')
        if (!edge) {
          const cut = box(wheel, tyre, cos(a) * (r + .013 * cos(b)), sin(a) * (r + .013 * cos(b)),
            z + .013 * sin(b), .0014, .0033, width * .32)
          cut.rotation.copy(lug.rotation)
        }
      }
    }
    for (let j = 0; j < 36; j++) {
      const a = j * tau / 36
      const z = .042 * (-1) ** j
      const lacing = a + (j % 4 < 2 ? .684 : -.684)
      const flange = rear ? .053 : .042
      rod(wheel, steel, [flange * cos(lacing), flange * sin(lacing), z],
        [bead * cos(a), bead * sin(a), 0], .0022, .0017, 6)
      rod(wheel, brass, [(bead - .018) * cos(a), (bead - .018) * sin(a), z * .056],
        [bead * cos(a), bead * sin(a), 0], .0036, .0032, 6)
    }
    axis(wheel, magnesium, 0, 0, 0, .036, .141)
    const disc = rear ? .106 : .129
    for (const face of both) {
      const drive = rear && face > 0, r = drive ? .119 : disc
      if (!drive && face > 0) continue
      const z = face * (drive ? .091 : .054)
      const c = drive ? brass : steel
      mesh(wheel, new T.RingGeometry(r - .024, r, 64), c, 0, 0, z + .002)
      mesh(wheel, new T.RingGeometry(r - .024, r, 64).rotateY(PI), c, 0, 0, z - .002)
      ring(wheel, c, 0, 0, z, r - .003, .004)
      for (let j = 0; j < 48; j++) {
        const a = j * tau / 48
        if (j % 6 === 0) {
          const x = .049 * cos(a), y = .049 * sin(a)
          rod(wheel, drive ? brass : magnesium, [x, y, z],
            [(r - .014) * cos(a + .16), (r - .014) * sin(a + .16), z], .009, .006)
          axis(wheel, steel, x, y, z, .0067, .013, 6)
        }
        if (drive) box(wheel, brass, cos(a) * r, sin(a) * r, z, .012, .007, .009).rotation.z = a
        const drill = r - (j % 2 ? .008 : .016)
        axis(wheel, ink, cos(a) * drill, sin(a) * drill, z, .0036, .005, 8)
      }
    }
    const fork = node(root)
    forks.push(fork)
    rod(fork, steel, [0, 0, 0], [0, 1, 0], .026)
    rod(fork, paint(0xf9b647, .29, .72), [0, .34, 0], [0, .95, 0], .032)
    rod(fork, ivory, [0, -.032, 0], [0, .28, 0], .037)
    for (const y of [.085, .34, .362, .768, .886]) {
      rod(fork, y < .2 ? red : rim, [0, y, 0], [0, y + .016, 0], .038)
    }
    box(fork, magnesium, -.057, .103, 0, .064, .126, .046, .012)
    arc(fork, ink, .005, [[-.073, .133, 0], [-.016, .311, .022 * s],
      [-.05, .62, .016 * s], [-.101, .88, .008 * s]])
    const arm = node(root)
    swing.push(arm)
    form(arm, alloy, [[0, .023, .024], [.061, .027, .022], [.58, .041, .027],
      [.948, .054, .031], [1, .026, .026]])
    box(arm, rim, 0, .308, s * .026, .029, .42, .004, .002)
    axis(arm, steel, 0, .009, s * .03, .019, .024, 6)
    const run = node(root)
    chain.push(run)
    box(run, magnesium, 0, .5, 0, .012, 1, .013)
    for (let i = 0; i < 36; i++) {
      axis(run, brass, 0, (i + .5) / 36, 0, .0077, .021, 8)
    }
    const z = s * .082
    arc(frame, orange, .026, [[.399, .926, z], [.251, .343, z], [-.129, .342, z], [-.329, .819, z]])
    rod(frame, orange, [.378, .918, z], [-.15, .484, z], .031)
    rod(frame, steel, [-.544, .779, z], [-.11, .509, z], .019)
    rod(frame, steel, [0, .393, 0], [0, .393, .211 * s], .021)
    panel(orange, s, .126, .034, [[-.061, .782], [.138, .938], [.382, .942],
      [.349, .798], [.248, .591], [.196, .688], [.009, .717]])
    panel(stripe, s, .145, .004, [[.002, .749], [.302, .869], [.361, .892], [.334, .816], [.225, .708]])
    panel(ivory, s, .146, .004, [[.023, .797], [.153, .91], [.368, .926], [.22, .867]])
    panel(ivory, s, .117, .026, [[-.64, .841], [-.413, .886], [-.164, .799],
      [-.216, .659], [-.392, .694], [-.493, .788]])
    panel(orange, s, .133, .004, [[-.616, .842], [-.39, .859], [-.226, .795], [-.527, .822]])
    // Slanted, unbranded two-bar race plate on both sides.
    for (const x of [-.373, -.318]) {
      box(frame, ink, x, .752, .134 * s, .031, .087, .006).rotation.z = -.22
      box(frame, ink, x - .008, .786, .134 * s, .042, .019, .006).rotation.z = .14
    }
    for (const [x, y] of [[-.465, .82], [-.229, .717], [.317, .906], [.215, .719]]) {
      axis(frame, steel, x, y, .148 * s, .007, .008, 6)
    }
    for (let j = 0; j < 5; j++) {
      box(frame, rim, .286 - j * .007, .709 + .02 * j, .149 * s, .051, .009, .006).rotation.z = .34
    }
    rod(frame, rubber, [.327, 1.09, .225 * s], [.327, 1.09, .37 * s], .019)
    arc(frame, alloy, .017, [[.396, .964, 0], [.36, 1.08, .161 * s], [.327, 1.09, .244 * s]])
    arc(frame, ink, .007, [[.327, 1.09, .201 * s], [.486, 1.147, .118 * s], [.452, .873, .075 * s]])
    arc(frame, steel, .006, [[.324, 1.09, .199 * s], [.389, 1.1, .249 * s], [.37, 1.097, .35 * s]])
    oval(frame, orange, .397, 1.105, .311 * s, .024, .033, .098)
    for (const x of [-.042, -.011, .027]) box(frame, steel, x, .402, .186 * s, .008, .029, .079)
  }
  form(frame, tyre, [[-.515, .008, .074, .89], [-.424, .028, .099, .874],
    [-.314, .046, .107, .833], [-.1, .054, .106, .811], [.097, .052, .094, .859],
    [.178, .008, .08, .903]]).geometry.rotateZ(-PI / 2).rotateX(PI)
  for (let j = 0; j < 7; j++) {
    const x = -.341 + .045 * j
    rod(frame, stripe, [x, .866 + .139 * abs(x + .13), -.059],
      [x, .866 + .139 * abs(x + .13), .059], .006)
  }
  oval(frame, orange, .221, .824, 0, .204, .136, .126, .13)
  form(frame, orange, [[-.914, .003, .051, .936], [-.837, .011, .081, .944],
    [-.629, .029, .109, .899], [-.431, .043, .111, .837], [-.233, .022, .104, .794]])
    .geometry.rotateZ(-PI / 2).rotateX(PI)
  form(frame, orange, [[.281, .006, .057, .729], [.406, .018, .077, .816],
    [.572, .028, .085, .864], [.744, .019, .083, .883], [.93, .013, .084, .849],
    [1.027, .003, .04, .837]]).geometry.rotateZ(-PI / 2).rotateX(PI)
  arc(frame, ivory, .01, [[.599, .885, 0], [.747, .895, 0], [.929, .857, 0], [1.012, .841, 0]])
  box(frame, rim, -.86, .906, 0, .086, .036, .139, .012)
  box(frame, red, -.904, .907, 0, .006, .022, .104)
  const spring = Array.from({ length: 103 }, (_, i) => {
    const u = i / 102
    return [-.179 - .139 * u + .038 * cos(tau * 9 * u), .452 + .301 * u, .038 * sin(tau * 9 * u)]
  })
  arc(frame, amber, .008, spring, 176)
  rod(frame, steel, [-.179, .452, 0], [-.318, .753, 0], .024)
  oval(frame, rubber, -.111, .529, 0, .175, .169, .118)
  rod(frame, alloy, [-.059, .496, -.144], [-.059, .496, .144], .117)
  rod(frame, steel, [-.059, .496, .14], [-.059, .496, .159], .086)
  axis(frame, magnesium, -.059, .496, .16, .077, .012)
  axis(frame, brass, -.192, .481, .105, .041, .034)
  for (let j = 0; j < 10; j++) {
    const a = j * tau / 10
    axis(frame, steel, -.059 + .096 * cos(a), .496 + .096 * sin(a), .151, .008, .017, 6)
    box(frame, brass, .306, .594 + .021 * j, 0, .057, .009, .18).rotation.z = .22
  }
  panel(magnesium, 1, 0, .24, [[-.21, .361], [.153, .307], [.263, .312], [.302, .426],
    [.291, .447], [.231, .362], [-.207, .39]])
  arc(frame, black, .013, [[.199, .758, .134], [.207, .626, .129], [.1, .483, .146], [.036, .527, .119]])
  for (let j = 0; j < 9; j++) box(frame, j % 2 ? ink : alloy, .099, .51 + j * .022, 0, .176, .022, .215, .006)
  arc(frame, steel, .028, [[.157, .613, .079], [.224, .481, .164], [.084, .389, .153],
    [-.274, .602, .152], [-.504, .732, .142]])
  rod(frame, alloy, [-.418, .676, .142], [-.792, .821, .142], .049, .061)
  rod(frame, black, [-.779, .816, .142], [-.809, .829, .142], .041)
  for (const x of [-.754, -.569, -.483]) {
    const y = .677 - (x + .418) * .384
    rod(frame, steel, [x, y, .142], [x + .019, y - .007, .142], .064)
  }
  box(frame, ivory, .474, .979, 0, .071, .196, .242, .026).rotation.z = .31
  for (const s of both) {
    box(frame, ink, .513, .984, .026 * s, .012, .112, .028, .004).rotation.z = .31
    rod(frame, steel, [.361, .946, -.124], [.361, .946, .124], .023)
  }
  root.userData.travel = distance => {
    for (const wheel of wheels) wheel.rotation.z = -distance / wheelHub
  }
  return (t, drop) => {
    frame.position.y = -drop
    root.userData.travel(t * 15.576)
    both.forEach((s, i) => {
      aim(forks[i], [.71, wheelHub, .075 * s], [.391, 1.012 - drop, .091 * s])
      aim(swing[i], [-.71, wheelHub, .115 * s], [-.119, .478 - drop, .134 * s])
      aim(chain[i], [-.71, wheelHub + s * .119, .091], [-.192, .481 - drop + .041 * s, .105])
    })
  }
} // motocross

function athlete(root, kind) {
  const ski = kind === 'skier', moto = kind === 'moto', surf = kind === 'surfer'
  const crew = kind === 'mechanic'
  const team = 0x17423e
  const cloth = ski ? amber : moto ? pearl : surf ? 0x1e2832 : team
  const sleeve = moto ? red : surf ? ink : cloth
  const pants = crew ? team : ink
  const hips = node(root), trunk = node(hips), head = node(trunk, .036, .672)
  torso(trunk, cloth)
  oval(hips, pants, -.009, .003, 0, .125, .117, .169)
  if (ski || moto) visor(head, kind)
  else {
    portrait(head, surf ? 0x492e23 : 0x171414)
    if (crew) {
      oval(head, team, -.008, .093, 0, .133, .09, .11)
      oval(head, team, .091, .066, 0, .113, .014, .103, -.097)
      for (const s of both) {
        oval(head, ink, -.009, -.008, .098 * s, .058, .073, .033)
        oval(head, 0x414856, -.009, -.008, .122 * s, .045, .056, .021)
        arc(head, black, .009, [[-.009, 0, .104 * s], [-.014, .119, .106 * s], [-.034, .184, .048 * s], [-.044, .19, 0]])
      }
      arc(head, rubber, .005, [[.008, -.016, .133], [.091, -.048, .081], [.113, -.049, .021]])
      oval(head, black, .112, -.049, .019, .01, .011, .023)
    }
  }
  if (ski) {
    form(trunk, amber, [[.44, .118, .14], [.57, .138, .129, -.027], [.581, .06, .058, -.028]])
    oval(trunk, amber, -.127, .452, 0, .091, .12, .164, -.39)
    arc(trunk, ink, .009, [[.135, .007, 0], [.119, .16, 0], [.155, .367, 0], [.108, .563, 0]])
  }
  if (moto) {
    form(trunk, ink, [[.076, .009, .067, -.117], [.116, .052, .118, -.128],
      [.264, .061, .139, -.129], [.413, .043, .134, -.129], [.471, .018, .106, -.099],
      [.479, .001, .004, -.093]], { fold: .052 })
    oval(trunk, night, .126, .341, 0, .042, .162, .162)
    oval(trunk, ink, 0, .529, 0, .129, .056, .13)
    for (let j = 0; j < 7; j++) {
      const y = .131 + .039 * j
      box(trunk, night, -.179 + .013 * cos(j), y, 0, .023, .031, .183, .011)
    }
    for (const s of both) {
      arc(trunk, ink, .029, [[-.125, .367, .112 * s], [0, .508, .125 * s], [.137, .386, .085 * s]])
      arc(trunk, red, .006, [[-.157, .127, .09 * s], [-.165, .278, .113 * s], [-.128, .422, .121 * s]])
      arc(trunk, night, .029, [[-.152, .151, .089 * s], [0, .18, .147 * s], [.119, .213, .091 * s]])
      box(trunk, rubber, -.033, .181, .161 * s, .072, .064, .022, .008)
      arc(head, pearl, .005, [[-.13, .061, .06 * s], [-.079, .123, .084 * s], [.041, .122, .071 * s]])
      oval(head, rubber, -.049, .008, .123 * s, .034, .033, .009)
      oval(head, steel, -.049, .008, .131 * s, .011, .011, .003)
      for (let j = 0; j < 4; j++)
        oval(head, ink, .017 + j * .021, -.083, .112 * s, .005, .014, .005, -.41)
    }
    for (let k = -2; k <= 2; k++) box(head, night, .199, -.077, k * .012, .005, .039, .006)
  }
  if (crew) {
    for (const s of both) {
      arc(trunk, pearl, .003, [[.121,.356,.023*s],[.105,.355,.087*s],[.082,.352,.128*s]])
      arc(trunk, 0xe4dcbd, .006, [[-.112, .04, .114 * s], [-.092, .192, .119 * s],
        [-.109, .442, .123 * s], [.013, .527, .156 * s]])
    }
    oval(trunk, ink, 0, .057, 0, .145, .035, .183)
  }
  if (surf) {
    surfboard(root)
    for (const s of both) arc(trunk, 0x538181, .006, [[.086, .465, .166 * s], [.136, .344, .09 * s],
      [.092, .223, .092 * s], [.078, .114, .117 * s]])
  }
  const poles = ski ? skiPair(root) : null
  const suspension = moto ? motocross(root) : null
  const wrench=node(root), okay=node(root)
  if (crew) {
    // After the ignition test he puts the wrench down and signals the driver.
    const leather=paint(0x37383b,.76)
    oval(okay,leather,.028,0,0,.059,.053,.039)
    oval(okay,night,.019,-.003,.028,.045,.045,.013)
    rod(okay,rubber,[-.047,-.003,0],[-.012,0,0],.054,.045)
    rod(okay,amber,[-.027,-.002,0],[-.02,0,0],.052,.051)
    for(let j=0;j<4;j++){
      const h=.037-.024*j, reach=[.094,.102,.095,.082][j]
      rod(okay,leather,[.034,h,.027],[reach,h,.023],.014,.012)
      rod(okay,leather,[reach,h,.023],[reach-.001,h,-.019],.012,.011)
      rod(okay,leather,[reach-.001,h,-.019],[reach-.029,h,-.036],.012,.01)
      oval(okay,night,reach-.011,h,.03,.018,.011,.008)
      arc(okay,leather,.0024,[[.051,h+.006,.037],[reach-.017,h+.005,.038],[reach-.004,h+.005,.033]])
      oval(okay,leather,reach-.004,h+.001,.024,.015,.012,.013)
    }
    rod(okay,leather,[.021,.011,-.014],[.008,.084,-.005],.029,.019)
    rod(okay,leather,[.008,.081,-.005],[-.003,.115,-.004],.019,.016)
    oval(okay,leather,-.003,.115,-.004,.016,.017,.016)
    rod(okay,pearl,[.006,-.031,.041],[.034,.023,.041],.003)
  }
  const limbs = both.map(s => {
    const foot = node(root), hand = node(root), joint = node(root)
    const thigh = limb(root, pants, surf ? .085 : .102, false, !surf)
    const shin = limb(root, pants, surf ? .058 : .084, !surf, !surf)
    const upper = limb(root, sleeve, surf ? .062 : .079, false, !surf)
    const lower = limb(root, sleeve, surf ? .05 : .066, !surf, !surf)
    const radius = surf ? .048 : .059
    oval(joint, sleeve, 0, 0, 0, radius, radius, radius)
    if (surf) {
      oval(foot, skin, .058, .037, 0, .142, .032, .049)
      oval(foot, skin, 0, .057, 0, .062, .061, .049)
      rod(foot, ink, [0, .066, 0], [0, .137, 0], .048)
      oval(hand, skin, .016, 0, 0, .071, .022, .044)
      for (let i = 0; i < 4; i++) {
        const z = (i - 1.5) * .02
        rod(hand, skin, [.054, 0, z], [.131 - .01 * abs(i - 1), -.009, z * 1.3], .011, .008)
      }
      oval(hand, skin, .036, 0, .048 * s, .042, .016, .015).rotation.y = -.62 * s
    } else {
      footwear(foot, ski || moto)
      glove(hand)
    }
    if (ski || crew || moto) {
      rod(upper, ski ? ink : pearl, [0, .34, 0], [0, .417, 0], .082)
      rod(upper, ski ? ink : red, [0, .44, 0], [0, .461, 0], .081)
    }
    if (moto) {
      oval(thigh, red, .007, .48, .071 * s, .063, .29, .032)
      oval(thigh, night, .005, .81, .063 * s, .089, .217, .041)
      oval(shin, night, -.072, .099, 0, .036, .28, .083)
      rod(shin, rubber, [0, .33, 0], [0, .389, 0], .084)
      rod(lower, ink, [0, .242, 0], [0, .631, 0], .073, .061)
      rod(lower, pearl, [0, .312, 0], [0, .356, 0], .073)
      oval(upper, night, .006, .126, .046 * s, .075, .184, .045)
      box(foot, red, -.021, .177, s * .071, .04, .094, .017, .006)
      for (let j = 0; j < 8; j++) box(foot, rubber, -.078 + j * .034, .008, 0, .021, .022, .107)
      oval(hand, night, 0, .031, 0, .048, .022, .039)
    }
    if (crew && s === 1) {
      hand.add(wrench)
      rod(wrench, steel, [-.077, -.006, 0], [.169, -.006, 0], .013)
      rod(wrench, steel, [.169, .013, 0], [.169, -.087, 0], .023)
      ring(wrench, steel, -.08, -.006, 0, .022, .007).rotation.x = PI / 2
    }
    return { foot, hand, thigh, shin, upper, lower, joint, s }
  })
  return (t, a) => {
    const turn = 2 * a - 1, sway = sin(2.8 * t), swayFast = sin(7.1 * t)
    if(crew)root.userData.standOn = surface=>{
      root.updateMatrixWorld(true)
      for(const {foot,shin} of limbs){
        const z=foot.getWorldPosition(V()).z
        const local=surface(z)-root.position.y
        foot.position.y=local
        let shadow=foot.getObjectByName('Sole shadow')
        if(!shadow){
          laceUp(foot)
          shadow=mesh(foot,new T.PlaneGeometry(.47,.218,8,8).rotateX(-PI/2),new T.MeshBasicMaterial({color:0x140e09,map:soft(),transparent:true,opacity:.93,depthWrite:false}),.036,0,0)
          shadow.castShadow=shadow.receiveShadow=false
          shadow.name='Sole shadow'
        }
        foot.updateWorldMatrix(true,true)
        const v=shadow.geometry.attributes.position
        for(let j=0;j<v.count;j++){
          const w=V(v.getX(j),0,v.getZ(j)).applyMatrix4(shadow.matrixWorld)
          v.setY(j,surface(w.z)+.0022-w.y)
        }
        v.needsUpdate=true
        const ankle=foot.position.clone().add(V(0,.096,0))
        aim(shin,shin.position.clone(),ankle)
      }
    }
    if (crew) root.userData.signal = lift=>{
      wrench.visible=false
      head.rotation.set(.045,-.26-.16*lift,.524+.192*lift,'YXZ')
      for(const {s,upper,lower,hand,joint} of limbs) {
        const wrist=s>0?V(.48+.181*lift,.693+.205*lift,.09):V(.78,.49,-.184)
        const elbow=V(.305,.705+.07*lift,.251*s)
        const shoulder=V(.002,.449,.191*s).applyQuaternion(trunk.quaternion).add(hips.position)
        aim(upper,shoulder,elbow)
        aim(lower,elbow,wrist)
        joint.position.copy(elbow)
        hand.position.copy(wrist)
        if(s>0){
          hand.visible=false
          okay.visible=true
          okay.rotation.set(.08,.51+.17*lift,-.53+.55*lift,'YXZ')
          okay.position.copy(wrist)
        }
      }
    }
    if(crew){wrench.visible=true;okay.visible=false}
    const {fork=0,body=0,air=0,angle=0}=root.userData.suspension || {}
    const glance = root.userData.lookBack || 0
    const drop = moto ? Math.max(0, .114 * a + .112 * fork - .024 * air) : 0
    if (ski) {
      hips.position.set(-.158, .811 - .121 * abs(turn), .262 * turn)
      trunk.rotation.set(.37 * turn, -.21 * turn, -.578 + .039 * sway, 'YXZ')
      head.rotation.set(-.21 * turn, -.44 * turn, .462)
    } else if (surf) {
      hips.position.set(-.128, .587 + .186 * a + .034 * sway, -.051)
      trunk.rotation.set(.091 * sway, -1.017, -.454 + .199 * a, 'YXZ')
      head.rotation.set(.11, .839, .301)
    } else if (moto) {
      suspension(t, drop)
      hips.position.set(-.131 - .054 * a + .061 * body - .047 * air, 1.207 - drop - .167 * a + .009 * swayFast - .067 * body, .009 * sway)
      trunk.rotation.set(.027 * sway, -.36 * glance, -.656 + .083 * glance - .184 * a + .022 * swayFast - .17 * body + .14 * air + .12 * angle, 'YXZ')
      // Solve the gaze in bike space so shoulder lean does not roll the horizon in the visor.
      if (glance > 0) {
        const idle=new T.Quaternion().setFromEuler(new T.Euler(.031*sway,-.09*sway,.586+.149*a-.49*angle+.04*body,'YXZ'))
        const lineOfSight=new T.Quaternion().setFromEuler(new T.Euler(.03*sway,-1.21*glance,-.087-.04*sway,'YXZ'))
        head.quaternion.copy(idle).slerp(trunk.quaternion.clone().invert().multiply(lineOfSight),smoothstep(glance,0,.56))
      } else head.rotation.set(.031*sway,-.09*sway,.586+.149*a-.49*angle+.04*body,'YXZ')
    } else {
      hips.position.set(-.118, .896, 0)
      trunk.rotation.set(.056 * sway, -.14 + .11 * a, -1.092 - .07 * sway, 'YXZ')
      head.rotation.set(.032, -.076 + .18 * a, -.166)
    }
    const onBody = p => V(...p).applyQuaternion(trunk.quaternion).add(hips.position)
    limbs.forEach(({ foot, hand, thigh, shin, upper, lower, joint, s }, i) => {
      let knee, wrist, elbow
      if (ski) {
        foot.position.set(s * .082, .052, s * .192)
        knee = [.143 + .086 * s, .486, s * .171 + turn * .203]
        wrist = [.388 - s * turn * .188, .882 - .13 * s * turn, .504 * s + .316 * turn]
        elbow = [.012, wrist[1] + .114, .389 * s + .357 * turn]
        aim(poles[i], wrist, [-.53 + .21 * s * turn, .061, .721 * s])
      } else if (surf) {
        foot.position.set(-s * .387 - .061, .065, .041 * s)
        foot.rotation.y = s > 0 ? -1.214 : -.729
        knee = [s > 0 ? -.175 : .334, .376 + .095 * a, s > 0 ? .272 : .176]
        const wave = smoothstep(a, .53, 1)
        wrist = s > 0 ? [-.718, .704 + .178 * sway, .377] :
          [.738 - wave * .283, 1.06 + wave * .718 + .073 * sway, -.138]
        elbow = s > 0 ? [-.581, .905 + .078 * sway, .247] :
          [.476 - wave * .058, 1.048 + wave * .428, -.022]
        hand.rotation.z = s > 0 ? 3.68 : wave * 1.257
      } else if (moto) {
        foot.position.set(-.074, .421 - drop, .211 * s)
        foot.rotation.z = -.108
        knee = [.149 + .071 * a + .047 * body, .832 - drop - .067 * a - .023 * body, s * .211]
        wrist = [.311, 1.086 - drop, .292 * s]
        elbow = [.082 + .039 * a - .038 * s * glance, 1.325 - drop - .082 * a - .075 * body, (.394 + .026 * body) * s]
      } else {
        foot.position.set(.144 * s, 0, .208 * s)
        foot.rotation.y = -.255 * s
        knee = [.107 + .127 * s, .513, s * .146]
        wrist = s > 0 ? [.559 + .037 * swayFast, .707 + .103 * a, .218] :
          [.642, .745 + .159 * a, -.125 + .058 * sway]
        elbow = [.314 + .043 * sway, .888 + .079 * a, s * .32]
        hand.rotation.y = s > 0 ? -.44 * swayFast : -.421
      }
      hand.visible=true
      hand.position.set(...wrist)
      joint.position.set(...elbow)
      const hip = hips.position.clone().add(V(surf ? -s * .078 : 0, 0, (surf ? .037 : .103) * s))
      aim(thigh, hip, knee)
      aim(shin, knee, foot.position.clone().add(V(0, .096, 0)))
      aim(upper, onBody([.002, .449, .191 * s]), elbow)
      aim(lower, elbow, wrist)
    })
  }
}

export function cast(kind) {
  const root = node()
  root.name = kind
  const builders = { cat: tabby, penguin, pigeon, photographer, skier: athlete, surfer: athlete, moto: athlete, mechanic: athlete }
  if (!Object.hasOwn(builders, kind)) throw new RangeError('Unknown performer ' + kind)
  const perform = builders[kind](root, kind)
  batch(root)
  root.userData.act = (t, amount = kind === 'pigeon' ? 1 : 0) => perform(t, clamp(amount, 0, 1))
  root.userData.act(0)
  return root
}
