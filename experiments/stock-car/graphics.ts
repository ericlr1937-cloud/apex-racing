import * as T from 'three'

// Only the number plates need a texture. All three cars' graphics use the
// same small mipmapped sheet. The transparent gutters are part of each tile.
let sheet: T.CanvasTexture | undefined
function plates() {
  if (sheet) return sheet
  const canvas = document.createElement('canvas')
  canvas.width = 1152
  canvas.height = 384
  const g = canvas.getContext('2d')!
  function disc(radius: number, color: string) {
    g.fillStyle = color
    g.beginPath()
    g.arc(0, 0, radius, 0, Math.PI * 2)
    g.fill()
  }
  function panel(color: string, x: number, y: number) {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(-x + 19, -y)
    g.lineTo(x, -y)
    g.lineTo(x, y - 19)
    g.lineTo(x - 19, y)
    g.lineTo(-x, y)
    g.lineTo(-x, -y + 19)
    g.closePath()
    g.fill()
  }
  function lettering(text: string, width: number, y: number, height: number, color: string) {
    g.save()
    g.font = '900 160px "Arial Black", Arial, sans-serif'
    g.textAlign = 'center'
    const bounds = g.measureText(text)
    g.translate(0, y)
    g.scale(width / bounds.width, height / bounds.actualBoundingBoxAscent)
    g.fillStyle = color
    g.strokeStyle = color
    g.lineJoin = 'round'
    g.lineWidth = text.length === 2 ? 6 : 1
    g.strokeText(text, 0, 0)
    g.fillText(text, 0, 0)
    g.restore()
  }
  g.translate(192, 192)
  disc(175, '#fff5d8')
  disc(169, '#07254c')
  disc(159, '#fff5d8')
  lettering('07', 229, 86, 170, '#07254c')
  g.translate(384, 0)
  g.save()
  g.transform(1, 0, -0.12, 1, 0, 0)
  panel('#171524', 151, 146)
  panel('#fff9dd', 145, 140)
  g.fillStyle = '#171524'
  g.fillRect(-145, -123, 290, 26)
  g.fillRect(-124, -141, 269, 36)
  lettering('APEX', 94, -108, 23, '#ffdf37')
  lettering('27', 236, 106, 178, '#171524')
  g.restore()
  g.translate(384, 0)
  g.transform(1, 0, -0.18, 1, 0, 0)
  panel('#00efce', 149, 128)
  panel('#14102b', 144, 123)
  lettering('51', 238, 96, 179, '#ff267e')
  g.translate(-6, -7)
  lettering('51', 238, 96, 179, '#f5fbff')
  sheet = new T.CanvasTexture(canvas)
  sheet.colorSpace = T.SRGBColorSpace
  sheet.anisotropy = 4
  return sheet
}

const ink = (hex: number) =>
  'vec3(' + new T.Color(hex).toArray().map((channel) => channel.toFixed(5)).join(',') + ')'

// Work in rest coordinates. +Z points to the tail. The two doors share
// the same cut lines, with the numbers facing outwards on both sides.
const artwork = `
varying vec3 apexPanel;
uniform float apexStyle;
uniform sampler2D apexPlates;
uniform vec3 apexPigment;
uniform vec4 apexFit;
uniform vec3 apexBadge;

float apexBand(float d, float width) {
  float aa = max(fwidth(d) * 0.55, 0.00025);
  return 1.0 - smoothstep(width - aa, width + aa, abs(d));
}
vec3 apexWrap(vec3 base) {
  vec3 p = apexPanel;
  float x = abs(p.x);
  float side = smoothstep(0.55, 0.71, x);
  float z = p.z;
  if (apexStyle < 1.5) {
    // The sill stripe rises over the rear arch. The deck stripe continues
    // down both bumpers with a contrasting pinline along each edge.
    vec3 navy = ${ink(0x07254c)}, cream = ${ink(0xfff5d8)}, orange = ${ink(0xff620e)};
    float sill = p.y - 0.336 - 0.315 * smoothstep(0.20, 1.53, z);
    float d = min(x, abs(sill) * 2.15 + (1.0 - side));
    base = mix(base, navy, apexBand(d, 0.236));
    base = mix(base, cream, apexBand(d, 0.218));
    base = mix(base, navy, apexBand(d, 0.195));
    base = mix(base, orange, apexBand(d, 0.172));
  } else if (apexStyle < 2.5) {
    vec3 charcoal = ${ink(0x171524)}, gold = ${ink(0xff9a14)}, lemon = ${ink(0xffdf37)};
    // Fan the warm bands out from the front arch. A tapered spear runs
    // back over the bonnet with an inset line of the owner's paint.
    float u = z + 1.72;
    float wave = p.y - 0.22 - 0.198 * u;
    float w = 0.057 + 0.059 * u;
    vec3 flank = mix(base, charcoal, apexBand(wave, w + 0.031));
    flank = mix(flank, gold, apexBand(wave, w));
    flank = mix(flank, lemon, apexBand(wave - 0.55 * w, 0.45 * w));
    flank = mix(flank, charcoal, apexBand(wave + w + 0.084, 0.015));
    float dart = x - 0.33 + 0.18 * cos(1.52 * z + 1.1);
    vec3 deck = mix(base, charcoal, apexBand(dart, 0.145));
    deck = mix(deck, gold, apexBand(dart + 0.019, 0.105));
    deck = mix(deck, lemon, apexBand(dart - 0.040, 0.046));
    deck = mix(deck, charcoal, apexBand(dart + 0.192, 0.011));
    base = mix(deck, flank, side);
  } else {
    vec3 mint = ${ink(0x00efce)}, rose = ${ink(0xff267e)}, dark = ${ink(0x14102b)};
    vec3 snow = ${ink(0xf5fbff)};
    // Offset bolt on the bonnet, then two hooked strokes on the doors.
    float bolt = p.x - 0.36 * z + 0.55 * clamp(3.1 * (z + 1.2), 0.0, 1.0)
                     - 0.50 + 0.55 * clamp(3.1 * (z - 0.85), 0.0, 1.0);
    float slash = p.y - 0.38 - 0.25 * z - 0.28 * clamp(2.65 * (z + 1.65), 0.0, 1.0)
                       + 0.32 * clamp(3.50 * (z - 0.25), 0.0, 1.0);
    float d = mix(bolt, 1.38 * slash, side);
    base = mix(base, dark, apexBand(d, 0.27));
    base = mix(base, mint, apexBand(d + 0.12, 0.107));
    base = mix(base, rose, apexBand(d - 0.104, 0.105));
    base = mix(base, snow, apexBand(d - 0.213, 0.014));
    base = mix(base, rose, apexBand(d - 0.32, 0.017));
  }
  // The F26 carries its own race numbers on the wings.
  bool flank = x > 0.57;
  if (apexBadge.y == 0.0 || (!flank && apexBadge.z == 0.0)) return base;
  vec2 door = vec2(-sign(p.x) * (z - apexFit.w), p.y - apexBadge.x) / apexBadge.y;
  vec2 hood = vec2(-p.x, z + 1.416) / 0.53;
  vec2 tile = flank ? door : hood;
  vec2 uv = clamp(tile + 0.5, 0.0, 1.0);
  uv.x = (uv.x + apexStyle - 1.0) / 3.0;
  vec4 badge = texture2D(apexPlates, uv);
  float mask = step(max(abs(tile.x), abs(tile.y)), 0.5);
  return mix(base, badge.rgb, mask * badge.a);
}
`

// Normalised door centre along the car, height above ground in metres and
// tile size. Keep the print within one panel, clear of intakes and hinges.
const doorPlates: Record<string, [number, number, number]> = {
  formula: [0, 0, 0],
  concept: [-0.245, 0.62, 0.40],
  veneno: [-0.164, 0.418, 0.34],
  escudo: [-0.19, 0.622, 0.30],
  h1: [-0.365, 0.93, 0.365],
  ford: [-0.22, 0.52, 0.41],
}

export function raceGraphics(id: string, width: number, length: number, pigment: T.Color) {
  const style = { value: 0 }
  const open = id === 'formula'
  const high = id === 'h1' || id === 'leszkikrov'
  const doorHeight = open ? 0.35 : high ? 0.78 : id === 'xz' ? 0.46 : id === '930' ? 0.536 : 0.545
  const [centre, height, size] = doorPlates[id] ?? [-0.162, doorHeight, 0.482]
  const fit = new T.Vector4(
    (open ? 1.46 : 1) / width,
    open ? 1.48 : high ? 0.81 : id === 'xz' ? 0.86 : 1,
    2.22 / length,
    centre
  )
  const badge = new T.Vector3(0.54 + (height - doorHeight) * fit.y, size, id === 'escudo' ? 0 : 1)
  const install: (() => void)[] = []
  function add(mat: T.MeshStandardMaterial, geo: T.BufferGeometry, initial: Float32Array) {
    install.push(() => {
      // Reuse the undeformed positions kept for repairs, so the wrap dents
      // with the metal and the scratch colour is applied over the print.
      geo.setAttribute('apexRest', new T.BufferAttribute(initial, 3))
      const previous = mat.onBeforeCompile
      const key = mat.customProgramCacheKey()
      const gt = mat.name === 'Livery'
      mat.customProgramCacheKey = () => key + (gt ? ':apex-gt' : ':apex-paint')
      mat.onBeforeCompile = (s, renderer) => {
        previous.call(mat, s, renderer)
        s.uniforms.apexStyle = style
        s.uniforms.apexPigment = { value: pigment }
        s.uniforms.apexFit = { value: fit }
        s.uniforms.apexBadge = { value: badge }
        s.uniforms.apexOffset = { value: 0.54 - doorHeight * fit.y }
        s.uniforms.apexPlates = { value: plates() }
        s.vertexShader =
          'attribute vec3 apexRest; varying vec3 apexPanel; uniform vec4 apexFit; uniform float apexOffset;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             apexPanel = apexRest * apexFit.xyz;
             apexPanel.y += apexOffset;`
          )
        // Replace the GT's baked race number. Other paint maps include
        // authored shadows which must modulate the new colours as well.
        const chunk = gt ? '#include <color_fragment>' : '#include <map_fragment>'
        s.fragmentShader = artwork + s.fragmentShader.replace(
          chunk, 'if (apexStyle > 0.5) diffuseColor.rgb = apexWrap(apexPigment);\n' + chunk
        )
      }
      mat.needsUpdate = true
    })
  }
  function setGraphics(name: string) {
    style.value = name === 'coast' ? 1 : name === 'flare' ? 2 : name === 'pulse' ? 3 : 0
    if (style.value) {
      for (const attach of install) attach()
      install.length = 0
    }
  }
  return { add, setGraphics }
}
