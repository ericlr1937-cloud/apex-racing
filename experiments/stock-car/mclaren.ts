import * as T from 'three'
import { lap } from './race'
import { stamp } from './track'

// A tile in wheel space. Red is fine aggregate, green longitudinal scuffing,
// blue short torn edges and pickups. Mips prevent the grain flashing at speed.
function treadMap() {
  const size = 512, pixels = new Uint8Array(size * size * 4)
  let seed = 81
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let x = 0; x < size; x++) {
    const band = 0.36 + 0.31 * random() + 0.09 * Math.sin(x * 0.5) + 0.05 * Math.cos(x * 0.073)
    for (let y = 0; y < size; y++) {
      const k = (y * size + x) * 4
      pixels[k] = random() * 255
      pixels[k + 1] = 255 * (band + 0.11 * Math.sin(y * 0.037 + x * 0.34))
      pixels[k + 3] = 255
    }
  }
  for (let n = 0; n < 2600; n++) {
    const x = random() * size, y = random() * size
    const w = 1 + random() ** 3 * 4, h = 2 + random() ** 3 * 15
    const angle = (random() - 0.5) * 0.95
    for (let i = 0; i < h; i++) for (let j = 0; j < w * Math.sin(i * Math.PI / h); j++) {
      const a = Math.floor(x + i * angle + random() * 1.6 + j) & 511
      const b = Math.floor(y + i) & 511
      pixels[(a + b * size) * 4 + 2] = 115 + random() * 140
    }
  }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// Filter both the bundle pitch and the fine fibres. Work in chassis space so
// the weave stays registered to each wishbone and wing through camera moves.
const weave = `
  vec2 threads = vec2(vPart.x + .68*vPart.y, vPart.z - .73*vPart.y) * 238.;
  vec2 p = vec2(threads.x + threads.y, threads.x - threads.y);
  vec2 footprint = fwidth(p);
  float gate = 1. - smoothstep(.23, .96, max(footprint.x, footprint.y));
  float carbon = 1. - smoothstep(.018, .095, max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b));
  float over = smoothstep(-.25,.25, sin(1.5707963 * (floor(p.x) + floor(p.y) + .5)));
  float bundle = mix(p.x, p.y, over);
  float ridge = cos((bundle - .5)*6.2831853);
  float fibre = sin(bundle * 25.13274) * (1.-smoothstep(.04,.15,max(footprint.x,footprint.y)));
  float relief = (.34*ridge + .28*(over-.5) + .11*fibre)*gate;
  diffuseColor.rgb += carbon * vec3(.007,.0076,.0085);
  diffuseColor.rgb *= 1. + carbon * relief;
  float surfaceRoughness = mix(roughnessFactor, .355 - .15*relief, carbon);
`
const rubber = `
  float radius = length(vPart.yz);
  float contact = smoothstep(.332,.357,radius);
  float shoulder = smoothstep(.58,.96,abs(vPart.x)/halfWidth);
  float ink = smoothstep(.10,.43,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
  float phi = atan(vPart.z,vPart.y)/6.2831853;
  vec2 coord = vec2(vPart.x * 2.5, phi * 4.);
  // Differentiate the circular coordinate before the angle wraps.
  vec2 tangent = vec2(-vPart.z,vPart.y) * (.63662 / max(.01,radius*radius));
  vec3 grain = textureGrad(tread, coord,
    vec2(dFdx(coord.x),dot(tangent,dFdx(vPart.yz))),
    vec2(dFdy(coord.x),dot(tangent,dFdy(vPart.yz)))).rgb;
  vec3 flecks = textureGrad(tread, coord*vec2(.53,.5) + vec2(.38,.5),
    vec2(.53*dFdx(coord.x),.5*dot(tangent,dFdx(vPart.yz))),
    vec2(.53*dFdy(coord.x),.5*dot(tangent,dFdy(vPart.yz)))).rgb;
  float tear = (grain.b + flecks.b*.76) * (.23 + 1.25*wear) * (.32 + 1.4*shoulder);
  float polish = smoothstep(.14,.27,abs(vPart.x)*2.) * (1. - shoulder);
  float scuff = (grain.g-.5)*(.75 + .75*wear) + (grain.r-.5)*.46;
  vec3 slick = vec3(.024,.024,.026) * (1. + scuff + wear*.29 - polish*.18 + tear*1.3);
  vec3 flank = mix(vec3(.014,.014,.016)*(1.+(grain.r-.5)*.38),compoundInk*(.98-.14*wear),ink);
  diffuseColor.rgb = mix(flank, slick, contact);
  float surfaceRoughness = mix(.54,clamp(.64 + .12*scuff - .16*polish + .16*tear,.42,.89),contact);
`

// Small metallic sleeves at the upright end of the carbon links.
const sockets = `
  float jointX = abs(vPart.x);
  float socket = smoothstep(.569,.574,jointX) * (1.-smoothstep(.598,.601,jointX));
  float rim = 1. - smoothstep(.001,.003,abs(jointX - .585));
  float inboard = smoothstep(.304,.307,jointX) * (1.-smoothstep(.314,.317,jointX));
  float rod = inboard * smoothstep(.22,.24,vPart.y) * (1.-smoothstep(.45,.46,vPart.y));
  float titanium = max(socket, rod) * (1.-rim*.82);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.28,.273,.25), titanium);
  surfaceRoughness = mix(surfaceRoughness,.225,titanium);
`
// In the source atlas the area between the wishbones is blank. Sample a
// separate, sharp number through that UV island without enlarging all maps.
const decal = `
  vec2 plateUV = (vMapUv*1024.-vec2(724.64,267.)) / vec2(54.,65.) + .5;
  float paintMask = texture2D(carNumber, plateUV).a;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.007,.009,.012),paintMask);
`
export function preparePortrait(model: T.Group, stops: number[]) {
  const wear = { value: 0 }, compoundInk = { value: new T.Color() }, tread = { value: treadMap() }
  const carNumber = { value: stamp(256, 256, g => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'italic 900 228px Arial, sans-serif'
    g.fillText('81', 127, 135, 218)
  }) }
  const corners = ['FL','FR','RL','RR']
  const wheels = corners.map(id => model.getObjectByName('Wheel_' + id)!)
  const pivots = corners.slice(0, 2).map(id => model.getObjectByName('Steer_' + id)!)
  const seen = new Set<T.Material>()
  model.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    o.castShadow = o.receiveShadow = true
    const m: T.MeshStandardMaterial = o.material
    if (seen.has(m)) return
    seen.add(m)
    if (m.map) m.map.anisotropy = 4
    const tyre = m.name.endsWith('_tire')
    const body = m.name === 'main_body', linkage = m.name === 'suspensions'
    if (!tyre && !/wing|windlet|main_body|suspensions|halo|headrest|wheel_cover/.test(m.name)) return
    if (tyre) m.metalness = 0
    m.customProgramCacheKey = () => tyre ? 'slick' : body ? 'nose' : linkage ? 'linkage' : 'twill'
    m.onBeforeCompile = shader => {
      if (body) shader.uniforms.carNumber = carNumber
      if (tyre) Object.assign(shader.uniforms, {
        wear, compoundInk, tread, halfWidth: { value: m.name === 'front_tire' ? 0.152 : 0.202 },
      })
      shader.vertexShader = 'varying vec3 vPart;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n vPart = position;')
      shader.fragmentShader = 'varying vec3 vPart;\n' +
        (body ? 'uniform sampler2D carNumber;\n' : '') +
        (tyre ? 'uniform float halfWidth, wear; uniform vec3 compoundInk; uniform sampler2D tread;\n' : '') +
        shader.fragmentShader.replace('#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n' + (tyre ? rubber : weave) +
          (body ? decal : linkage ? sockets : '') + '\nroughnessFactor = surfaceRoughness;')
      if (linkage) shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor,.86,titanium);')
    }
  })
  return (angle: number, metres: number, compound: number) => {
    for (const pivot of pivots) pivot.rotation.y = angle
    for (const wheel of wheels) wheel.rotation.x = -metres / 0.36
    let stint = Math.max(0, metres / lap)
    for (const change of stops) if (metres >= change * lap) stint = metres / lap - change
    wear.value = Math.min(1, Math.sqrt(stint / 32))
    compoundInk.value.setHex(compound ? 0xedece3 : 0xffcd20)
  }
}
