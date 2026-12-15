import * as T from 'three'
import type { Race } from './race'

// Fixed-width figures keep the readouts still when individual digits change.
// 11 cells of 46 × 72, followed by the tachometer and unit legends.
const figures = [
  'M10 17L17 10H29L36 17V55L29 62H17L10 55Z',
  'M9 23L24 10H27V66',
  'M10 23V17L17 10H29L36 17V28L10 53V62H40',
  'M10 21V17L17 10H29L36 17V28L28 36H17M28 36L36 44V55L29 62H17L10 55V51',
  'M27 8L9 44V46H41M31 29V66',
  'M39 10H11V34H29L36 41V55L29 62H17L10 55V51',
  'M36 21V17L29 10H17L10 17V55L17 62H29L36 55V41L29 34H10',
  'M10 23V10H36V18L16 65',
  'M17 36L10 29V17L17 10H29L36 17V29L29 36H17L10 43V55L17 62H29L36 55V43L29 36',
  'M10 51V55L17 62H29L36 55V17L29 10H17L10 17V31L17 38H36',
  'M10 66V10H12L34 62H36V6',
]

function faceAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 152
  const g = canvas.getContext('2d')!
  g.strokeStyle = g.fillStyle = 'white'
  g.lineWidth = 9
  g.lineJoin = 'round'
  for (const path of figures) {
    g.stroke(new Path2D(path))
    g.translate(46, 0)
  }
  g.resetTransform()
  g.textAlign = 'center'
  g.font = 'bold 19px Arial, sans-serif'
  for (let i = 0; i <= 32; i++) {
    const x = 16 + i * 15
    if (i % 4 === 0) {
      g.fillText(String(i / 4), x, 89)
      g.fillRect(x - 1.5, 91, 3, 7)
    } else g.fillRect(x - 1, 94, 2, 4)
  }
  for (let i = 0; i < 64; i++) g.fillRect(16 + i * 7.5, 100, 5.5, 15)
  g.font = 'bold 24px Arial, sans-serif'
  g.fillText('KM/H', 97, 143)
  g.fillText('RPM', 415, 143)
  g.fillText('BRK', 215, 143)
  g.fillText('THR', 296, 143)

  // Only coverage is stored. A single R8 texture including mipmaps is ~101 KiB.
  const rgba = g.getImageData(0, 0, canvas.width, canvas.height).data
  const alpha = new Uint8Array(canvas.width * canvas.height)
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[4 * i + 3]
  const map = new T.DataTexture(alpha, canvas.width, canvas.height, T.RedFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// The two coordinate systems use a top-left origin. Explicit gradients keep the
// mip level independent of jumps between glyph cells and the selected readout.
const display = /* glsl */ `
uniform vec4 telemetry; // km/h, gear, rpm, lit shift lamps
uniform vec4 inputs; // throttle, brake, vertical scale, shift cue

float coverage(vec2 at, vec2 pixel) {
  const vec2 size = vec2(512., 152.);
  return textureGrad(map, at / size, vec2(pixel.x, 0.) / size, vec2(0., pixel.y) / size).r;
}

float digits(vec2 p, vec2 pixel, vec2 cell, float value, float count) {
  vec2 uv = p / cell + vec2(count * .5, .5);
  if (uv.x < 0. || uv.x >= count || uv.y < 0. || uv.y >= 1.) return 0.;
  float place = count - 1. - floor(uv.x);
  float divisor = place > 2. ? 1000. : place > 1. ? 100. : place > 0. ? 10. : 1.;
  float glyph = count == 1. ? value : mod(floor(value / divisor), 10.);
  return coverage((fract(uv) + vec2(glyph, 0.)) * vec2(46., 72.), pixel * vec2(46., 72.) / cell);
}

vec3 dashboard(vec2 p) {
  // The lower edge of the open-wheel display falls below the seat's field
  // of view. Reserve space for pitch under acceleration and braking.
  p.y *= inputs.z;
  vec2 pixel = fwidth(p);
  float edge = max(.6, pixel.x * .5);
  vec3 base = mix(vec3(.002, .003, .004), vec3(.012, .015, .018), max(0., 1. - p.y / 285.));
  vec3 ivory = vec3(.938, .922, .854);
  vec3 red = vec3(1., .032, .012);
  vec3 green = vec3(.04, .94, .26);
  vec3 blue = vec3(.02, .44, 1.);
  if (p.y < 36.) {
    float lamp = floor((p.x - 76.) / 30.);
    vec2 q = p - vec2(91. + 30. * lamp, 18.);
    float d = length(q);
    vec3 rim = vec3(.003, .004, .005);
    if (lamp < 0. || lamp >= 12.) return rim;
    vec3 hue = lamp < 5. ? green : lamp < 9. ? red : blue;
    float on = step(lamp + .5, telemetry.w);
    rim += vec3(.085) * (1. - smoothstep(0., edge + .9, abs(d - 11.)));
    vec3 lens = mix(vec3(.026, .033, .041), hue, on);
    lens += vec3(.14) * (1. - smoothstep(0., 5., length(q + vec2(2., 4.))));
    lens += vec3(.72) * on * (1. - smoothstep(2., 7., d));
    return mix(lens, rim, smoothstep(9.3 - edge, 9.3 + edge, d)) +
      hue * on * .42 * (1. - smoothstep(6., 16., d));
  }
  if (p.y < 84.) {
    // The closed cockpit rim curves across the upper corners of the pod.
    if (inputs.z == 1.) {
      p.x = (p.x - 256.) * 1.22 + 256.;
      pixel.x *= 1.22;
      if (p.x < 0. || p.x > 512.) return base;
    }
    float mark = coverage(p + vec2(0., 36.), pixel);
    vec3 ink = ivory;
    // Include the entire "7" label. The bar below starts red exactly at 7000.
    if (p.x >= (p.y < 63. ? 428. : 436.)) ink = vec3(1., .105, .045);
    if (p.y >= 63.) {
      if (p.x < 376.) ink = green;
      float segment = floor((p.x - 16.) / 7.5);
      if (telemetry.z < (segment + .5) * 125.) ink *= .058;
    }
    return mix(base, ink, mark);
  }
  if (p.y >= 216.) {
    // Read pedal travel from the centre outward on the taller F26 screen.
    if (p.y < 222. || p.y > 259.) return base;
    float side = abs(p.x - 256.);
    if (side < 75.) {
      float legend = coverage(p - vec2(0., 104.), pixel);
      return mix(base, ivory, legend);
    }
    if (side >= 242. || p.y < 230. || p.y >= 251.) return base;
    float pedal = p.x < 256. ? inputs.y : inputs.x;
    return side < 75. + 167. * pedal ? (p.x < 256. ? red : green) : vec3(.077, .081, .084);
  }
  float side = abs(p.x - 256.);
  if (side < 61.) {
    float glyph = digits(p - vec2(256., 150.), pixel, vec2(86., 132.), telemetry.y, 1.);
    return inputs.w > .5 ? mix(red, vec3(1.), glyph) : mix(ivory, base, glyph);
  }
  if (side < 68.) return base;
  if (p.y >= 184.) {
    float label = coverage(p - vec2(0., 64.), pixel);
    return mix(base, vec3(.73, .79, .83), label);
  }
  bool left = p.x < 256.;
  float count = telemetry.x >= 100. ? 3. : telemetry.x >= 10. ? 2. : 1.;
  float mask = left
    ? digits(p - vec2(97., 135.), pixel, vec2(53., 96.), telemetry.x, count)
    : digits(p - vec2(415., 135.), pixel, vec2(43., 83.), telemetry.z, 4.);
  return mix(base, vec3(.93, .98, 1.), mask);
}
`

export function instruments(wheel = false) {
  const material = new T.MeshBasicMaterial({ map: faceAtlas(), toneMapped: false })
  const telemetry = new T.Vector4()
  const inputs = new T.Vector4()
  material.onBeforeCompile = (shader) => {
    shader.uniforms.inputs = { value: inputs }
    shader.uniforms.telemetry = { value: telemetry }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n' + display)
      .replace(
        '#include <map_fragment>',
        'diffuseColor.rgb = dashboard(vec2(vMapUv.x, 1. - vMapUv.y) * vec2(512., 216.));',
      )
  }
  // Close the intervals near the 8000 rpm upshift. No texture uploads in motion.
  const thresholds = [3200, 4000, 4800, 5200, 5600, 5900, 6200, 6500, 6800, 7050, 7300, 7700]
  function update(r: Race, portrait = false) {
    let lit = 0
    while (lit < thresholds.length && r.rpm >= thresholds[lit]) lit++
    const scale = wheel ? (portrait ? 1.32 : 1.64) : 1
    inputs.set(r.throttle, r.brake, scale, Number(r.shiftCue))
    telemetry.set(Math.round(3.6 * r.player.v), r.gear || 10, Math.round(r.rpm), lit)
  }
  return { material, update }
}
