import * as T from 'three'
import { paintCut, patternFor } from './grid-distance'
import { point } from './track'
import { finish } from './race'
import { quality } from './quality'

// Capture the empty pit buildings once. All ten liveries share the same small
// mip chain. Only the band around the horizon replaces part of the sky probe.
export function pitReflections(renderer: T.WebGLRenderer, scene: T.Scene, compact: boolean) {
  if (compact || quality.level === 'standard') return
  const target = new T.WebGLCubeRenderTarget(quality.level === 'cinema' ? 256 : 128, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const lens = new T.CubeCamera(0.15, 250, target)
  lens.position.copy(point(finish - 39, 0, 1.05))
  const bake = () => lens.update(renderer, scene)
  bake()
  return { texture: { value: target.texture }, amount: { value: 1 }, bake }
}
type Probe = ReturnType<typeof pitReflections>
type Shader = Parameters<T.Material['onBeforeCompile']>[0]
function reflection(shader: Shader, probe: Probe) {
  if (!probe) return
  shader.uniforms.pitView = probe.texture
  shader.uniforms.pitMix = probe.amount
  const optics = T.ShaderChunk.envmap_physical_pars_fragment.replace(
    'return envMapColor.rgb * envMapIntensity;',
    `
    vec3 skylight=envMapColor.rgb * envMapIntensity;
    float band=smoothstep(-.22,.03,reflectVec.y)*(1.-smoothstep(.28,.62,reflectVec.y));
    float local=pitMix*band*(1.-smoothstep(.24,.53,roughness));
    if(local<.005)return skylight;
    vec3 stands=textureLod(pitView,reflectVec,roughness*6.4).rgb;
    return mix(skylight,stands*1.18,.87*local);
  `,
  )
  shader.fragmentShader =
    'uniform samplerCube pitView; uniform float pitMix;\n' +
    shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', optics)
}
function coordinates(shader: Shader) {
  const defs = 'varying vec3 shell; varying vec3 originalNormal;\n'
  shader.vertexShader =
    defs +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    shell=position; originalNormal=normal;
  `,
    )
  shader.fragmentShader =
    defs +
    `
    float grain(vec2 p){
      vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float fineScale(vec2 p){
      vec2 w=fwidth(p);
      return 1.-smoothstep(.32,1.35,max(w.x,w.y));
    }
  ` +
    shader.fragmentShader
}

export function bodyPaint(
  source: T.MeshStandardMaterial,
  team: { colors: number[]; sweep: number; name: string },
  probe: Probe,
) {
  const body = source.clone() as T.MeshPhysicalMaterial
  const [base, panel, line] = team.colors
  const satin = team.name === 'Red Bull' || team.name === 'Sauber'
  const metallic = team.name === 'Mercedes' || team.name === 'Aston Martin'
  body.color.setHex(base)
  body.roughness = satin ? 0.32 : metallic ? 0.205 : 0.24
  body.metalness = metallic ? 0.62 : satin ? 0.24 : 0.36
  body.clearcoat = satin ? 0.55 : 1
  body.clearcoatRoughness = satin ? 0.22 : 0.09
  body.onBeforeCompile = (shader) => {
    shader.uniforms.panel = { value: new T.Color(panel) }
    shader.uniforms.lineColor = { value: new T.Color(line) }
    shader.uniforms.sweep = { value: team.sweep }
    shader.uniforms.pattern = { value: patternFor(team.name) }
    coordinates(shader)
    reflection(shader, probe)
    shader.fragmentShader =
      paintCut +
      `
      uniform vec3 panel;
      uniform vec3 lineColor;
      uniform float sweep;
      uniform float pattern;
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 surface=vec2(shell.z,shell.y+abs(shell.x)*.68);
      vec2 cells=surface*740.;
      float fleck=(grain(floor(cells))-.5)*fineScale(cells);
      vec3 finish=livery(shell,diffuseColor.rgb,panel,lineColor,sweep,pattern);
      // Flush panel joins. Fade both the gap and the highlight below a pixel.
      float u=abs(shell.z-.65*shell.y-.48);
      float mask=smoothstep(.37,.6,abs(shell.x))*smoothstep(.16,.28,shell.y);
      float aa=clamp(fwidth(u),.0004,.008);
      float seam=mask*(1.-smoothstep(.001-aa,.001+aa,u))*(1.-smoothstep(.002,.006,aa));
      float rim=mask*(1.-smoothstep(.0005,.002,abs(u-.0021)))*(1.-smoothstep(.001,.003,aa));
      float occlusion=.65+.35*smoothstep(.07,.48,shell.y);
      diffuseColor.rgb=finish*(1.+.10*fleck)*occlusion*(1.-seam*.71)+rim*.038;
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor+=fleck*.045+seam*.18;
    `,
        )
  }
  return body
}

// One two-channel texture for all 80 tyres. Red holds the mould and green
// the paint mask, so a tyre change only switches the ink colour.
function mould() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#777'
  g.fillRect(0, 0, 1024, 1024)
  g.translate(512, 512)
  for (let i = 0; i < 512; i++) {
    g.rotate(Math.PI / 256)
    g.fillStyle = i % 4 ? '#8e8e8e' : '#a9a9a9'
    g.fillRect(-1, -479, 1.6, 9)
    g.fillRect(-0.8, -374, 1.6, 9)
  }
  for (const r of [351, 357, 379, 433, 438, 465, 481]) {
    g.beginPath()
    g.lineWidth = 2
    g.arc(0, 0, r, 0, 2 * Math.PI)
    g.strokeStyle = '#bcbcbc'
    g.stroke()
  }
  for (const side of [-1, 1]) {
    g.save()
    g.rotate((Math.PI / 2) * side)
    const letters = side > 0 ? 'APEX   •   RACING   SLICK' : '720  R 18   •   ROTATION   ▸'
    g.font = '900 18px Arial'
    g.textAlign = 'center'
    for (let i = 0; i < letters.length; i++) {
      g.save()
      g.rotate((i - letters.length / 2) * 0.032)
      g.fillStyle = '#222'
      g.fillText(letters[i], 1, -442)
      g.fillStyle = '#eee'
      g.fillText(letters[i], 0, -444)
      g.restore()
    }
    g.restore()
  }
  g.rotate(-0.55)
  g.fillStyle = '#eee'
  g.fillRect(-43, -459, 86, 18)
  g.fillStyle = '#171717'
  for (let i = 0; i < 20; i++) g.fillRect(-41 + i * 4, -457, 1 + ((i * 7) % 3), 14)
  const rgba = g.getImageData(0, 0, 1024, 1024).data
  g.rotate(0.55)
  g.fillStyle = '#000'
  g.fillRect(-512, -512, 1024, 1024)
  g.fillStyle = g.strokeStyle = '#fff'
  g.textAlign = 'center'
  g.font = '900 68px Arial'
  for (const text of ['PIRELLI', 'P ZERO']) {
    for (let j = 0; j < text.length; j++) {
      g.save()
      g.rotate((j - (text.length - 1) / 2) * 0.132)
      g.fillText(text[j], 0, -383, 52)
      g.restore()
    }
    for (const [r, width, a, b] of [[462, 6, -0.65, 0.65], [414, 12, 0.69, 2.45], [382, 5, 0.69, 2.45]]) {
      g.beginPath()
      g.lineWidth = width
      g.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2)
      g.stroke()
    }
    g.rotate(Math.PI)
  }
  const paint = g.getImageData(0, 0, 1024, 1024).data
  const channels = new Uint8Array(1024 * 1024 * 2)
  for (let i = 0; i < channels.length; i += 2) {
    channels[i] = rgba[2 * i]
    channels[i + 1] = paint[2 * i]
  }
  const map = new T.DataTexture(channels, 1024, 1024, T.RGFormat)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
export function racingSurfaces(template: T.Group, probe: Probe) {
  const done = new Set<T.MeshStandardMaterial>()
  const sidewall = mould()
  const tyres: T.MeshStandardMaterial[] = []
  let triColour: T.MeshStandardMaterial | undefined
  template.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mat = o.material as T.MeshStandardMaterial
    if (done.has(mat)) return
    done.add(mat)
    if (mat.name === 'Rubber') {
      mat.color.setHex(0xffcd20)
      mat.roughness = 0.72
      mat.onBeforeCompile = (shader) => {
        coordinates(shader)
        shader.uniforms.sidewall = { value: sidewall }
        shader.fragmentShader =
          'uniform sampler2D sidewall;\n' +
          shader.fragmentShader
            .replace(
              '#include <color_fragment>',
              `
          #include <color_fragment>
          vec2 wall=vec2(-shell.z*sign(shell.x),-shell.y);
          float angle=atan(wall.x,wall.y);
          float face=smoothstep(.22,.85,abs(originalNormal.x));
          vec2 mould=texture2D(sidewall,wall/.72+.5).rg;
          float stamp=mould.r-.467;
          vec2 scrub=vec2(shell.x,angle*.03)*360.;
          float wear=(grain(floor(scrub))-.5)*fineScale(scrub);
          float tracks=sin(shell.x*940.+sin(shell.x*360.)+sin(3.*angle)*.34);
          float beads=(grain(floor(wall*690.))-.5)*fineScale(wall*690.);
          float rib=tracks*.09*(1.-smoothstep(.0008,.004,fwidth(shell.x)));
          float detail=mix(rib+wear*.41,stamp*1.17+beads*.21,face);
          vec3 tyre=vec3(.037,.037,.043)*(.95+detail);
          diffuseColor.rgb=mix(tyre,diffuseColor.rgb*(.91+detail*.24),face*mould.g);
        `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(.67-detail*.26+face*.085,.45,.88);
        `,
            )
      }
      const hard = mat.clone()
      hard.onBeforeCompile = mat.onBeforeCompile
      hard.color.setHex(0xf8f7ec)
      tyres.push(mat, hard)
    } else if (mat.name === 'Carbon') {
      mat.color.setHex(0x34373c)
      mat.roughness = 0.35
      mat.metalness = 0.38
      mat.onBeforeCompile = (shader) => {
        coordinates(shader)
        reflection(shader, probe)
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec3 n=abs(originalNormal);
          vec2 uv=n.y>max(n.z,n.x)?shell.xz:(n.z>n.x?shell.xy:shell.zy);
          vec2 yarn=mat2(.8,-.6,.6,.8)*uv*380.;
          vec2 cell=floor(yarn);
          float twill=step(2.,mod(cell.x-cell.y,4.));
          float strand=mix(fract(yarn.x),fract(yarn.y),twill);
          float thread=(.7*sin(3.14159*strand)+.42*twill-.62)*fineScale(yarn);
          diffuseColor.rgb*=1.+.64*thread;
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          roughnessFactor-=thread*.125;
        `,
          )
      }
    } else if (mat.name === 'Rim' || mat.name === 'Visor') {
      const rim = mat.name === 'Rim'
      if (rim) {
        mat.color.setHex(0x656875)
        mat.metalness = 0.72
      }
      mat.customProgramCacheKey = () => mat.name
      mat.onBeforeCompile = (shader) => {
        reflection(shader, probe)
        if (!rim) return
        coordinates(shader)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          float r=length(shell.yz);
          float brushing=sin(r*4100.)*(1.-smoothstep(.0004,.0014,fwidth(r)));
          roughnessFactor+=brushing*.052;
          diffuseColor.rgb*=1.+brushing*.09;
          float a=atan(shell.y,shell.z);
          float bolts=smoothstep(.98,.997,cos(a*12.))*step(abs(r-.096),.006);
          diffuseColor.rgb+=vec3(.26)*bolts;
          diffuseColor.rgb*=.48+.52*smoothstep(.111,.128,r);
          #ifdef SEGMENTED_COVER
            float t=a+3.14159;
            vec3 sectors=t<2.094 ? vec3(.91,.029,.016) :
              (t<4.189 ? vec3(1.,.54,.006) : vec3(.012,.56,.14));
            float ring=smoothstep(.129,.134,r)*(1.-smoothstep(.213,.218,r));
            vec3 centre=mix(vec3(.007,.165,.82),vec3(.87),smoothstep(.113,.117,r));
            diffuseColor.rgb=mix(diffuseColor.rgb,mix(centre,sectors,smoothstep(.124,.129,r)),
              max(ring,smoothstep(.066,.074,r)*(1.-smoothstep(.127,.137,r))));
          #endif
        `,
        )
      }
      if (rim) {
        triColour = mat.clone()
        triColour.defines = { ...mat.defines, SEGMENTED_COVER: 1 }
        triColour.metalness = 0.32
        triColour.onBeforeCompile = mat.onBeforeCompile
        triColour.customProgramCacheKey = () => 'Segmented cover'
      }
    }
  })
  return { tyres, triColour }
}
