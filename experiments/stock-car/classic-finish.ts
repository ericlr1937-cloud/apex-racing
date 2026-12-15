import type { Mesh, MeshStandardMaterial } from 'three'

// The packed 930 uses metres in chassis space for the lights and in spindle
// space for each wheel. Keep the relief attached to those original surfaces.
const lenses = `
  // The two rectangular fog lenses share this mesh with the round headlights.
  vec2 p = (vec2(abs(vPart.x), vPart.y) - vec2(.650, .643)) / vec2(.102, .097);
  float r = length(p);
  float aperture = 1. - smoothstep(.84, .975, r);
  float lower = 1. - smoothstep(-.14, -.085, p.y);
  float phase = (abs(vPart.x) - .650) * 575.;
  float ribs = sin(phase) * (1. - smoothstep(1.4, 4.2, fwidth(phase)));
  float rib = ribs * aperture * (.56 + .44 * lower);

  if (vPart.y > .49) {
    vec3 across = normalize(vDirection) * sign(vPart.x);
    vec3 eye = normalize(vViewPosition);
    // A recessed bulb shifts behind the glass as the camera passes the car.
    vec2 bulb = p + vec2(.17 * dot(eye, across) + .035 * rib, .045);
    float d2 = dot(bulb, bulb);
    float bowl = (.42 + .46 * lower + .27 * rib) * aperture;
    float edge = smoothstep(.88, .935, r) * (1. - smoothstep(.94, .98, r));
    diffuseColor = vec4(vec3(.069 + .57 * bowl + .44 * edge) * vec3(.94, .98, 1.), .87);
    metalnessFactor = .61 + .28 * edge;
    roughnessFactor = .128 + .052 * abs(rib);
    normal = normalize(normal + across * (.31 * rib));
    float filament = .16 + .42 * bowl + 2.9 * exp(-3.9 * d2) + 7. * exp(-35. * d2);
    totalEmissiveRadiance += beam930 * vec3(1., .71, .39) * aperture * filament * (1. + .31 * rib);
  } else {
    diffuseColor.rgb *= 2.4;
    diffuseColor.a = .74;
    metalnessFactor = .42;
    roughnessFactor = .18;
    totalEmissiveRadiance += vec3(.34, .067, .009) * beam930;
  }
`

// Only the outboard rim is turned aluminium. The rear dish is 18 mm deeper.
// Separate the raised fasteners from the dark, painted spokes by their depth.
const rim = `
  float r = length(vPart.yz);
  float depth = abs(vPart.x) - dish930;
  float lip = smoothstep(.166, .171, r) * smoothstep(.032, .046, depth);
  float cap = 1. - smoothstep(.0007, .0024, abs(r - .037));
  float nuts = smoothstep(.069, .073, depth) * smoothstep(.045, .049, r)
             * (1. - smoothstep(.076, .081, r));
  float turned = max(lip, max(nuts, cap));
  float bevel = smoothstep(.205, .211, r) * (1. - smoothstep(.225, .231, r));
  vec3 enamel = diffuseColor.rgb * .86 + vec3(.022, .023, .024);
  vec3 alloy = diffuseColor.rgb * .29 + vec3(.46, .45, .43) * (.69 + .31 * lip);
  diffuseColor.rgb = mix(enamel, alloy, turned);
  metalnessFactor = mix(.43, .81, turned);
  roughnessFactor = mix(.31, .235 - .106 * bevel, turned) + .11 * (roughnessFactor - .22);
`

// Moulded bead and shoulder ribs. Fade their normal perturbation as soon as
// the pixel footprint exceeds the rib widths to keep rolling wheels stable.
const tyre = `
  float r = length(vPart.yz);
  float wall = smoothstep(.233, .24, r) * (1. - smoothstep(.297, .314, r));
  vec3 offset = (vec3(r) - vec3(.245, .251, .293)) * vec3(450., 710., 410.);
  vec3 relief = max(1. - offset * offset, vec3(0.));
  float visibility = 1. - smoothstep(.001, .0055, fwidth(r));
  float slope = dot(relief * offset, vec3(.63, .36, .58)) * visibility;
  normal = normalize(normal + normalize(vDirection) * slope);
  diffuseColor.rgb += wall * (vec3(.0042) + diffuseColor.rgb * .19);
  roughnessFactor = mix(roughnessFactor, .69, wall * .66) - .105 * visibility * dot(relief, vec3(1.));
`

const on = { value: 1 }

export function finish930(mesh: Mesh, mat: MeshStandardMaterial, beam = on) {
  const lamp = mat.name === '930_lights' && mesh.name === 'Lenses'
  const wheel = mat.name === '930_rim'
  if (!lamp && !wheel && mat.name !== '930_tire') return

  const previous = mat.onBeforeCompile
  const key = mat.customProgramCacheKey() + ':' + mat.name
  mat.customProgramCacheKey = () => key
  mat.onBeforeCompile = (shader, renderer) => {
    // Keep the active courtyard, road or film reflection probe.
    previous.call(mat, shader, renderer)
    const varyings = 'varying vec3 vPart;\n' + (wheel ? '' : 'varying vec3 vDirection;\n')
    const direction = lamp ? 'vec3(1.,0.,0.)' : 'vec3(0.,position.yz)'
    shader.vertexShader = varyings + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvPart = position;\n' + (wheel ? '' : 'vDirection = normalMatrix * ' + direction + ';\n')
    )
    if (lamp) shader.uniforms.beam930 = beam
    if (wheel) shader.uniforms.dish930 = { value: mesh.name.startsWith('Rim_R') ? .018 : 0 }
    const uniform = lamp ? 'uniform float beam930;\n' : wheel ? 'uniform float dish930;\n' : ''
    shader.fragmentShader = varyings + uniform + shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\n{\n' + (lamp ? lenses : wheel ? rim : tyre) + '}\n'
    )
  }
}
