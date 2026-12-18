import * as T from 'three'
import { hasGarage, isRoadCourse, trackId } from './race'
import { t } from './language'
import { quality } from './quality'

export const conditions = ['sunset', 'clear', 'overcast', 'rain'] as const
const harbourConditions = [...conditions, 'dynamic'] as const
type Condition = (typeof harbourConditions)[number]
const labels = {
  sunset: ['黄昏', 'Sunset'],
  clear: ['晴天', 'Clear'],
  overcast: ['阴天', 'Overcast'],
  rain: ['阵雨', 'Rain'],
  dynamic: ['动态天气', 'Dynamic'],
}
export const wet = { value: 0 }
export const precipitation = { value: 0 }
export const cloudCover = { value: 0 }
export const fenceShade = { value: 1 }
export const elapsed = { value: 0 }
// The surface holds water through the clearing spell. Absolute time keeps a
// Director seek or a repeated export sample identical to forward playback.
export function harbourWeather(seconds: number) {
  const time = ((seconds % 60) + 60) % 60
  const ramp = (from: number, to: number) => T.MathUtils.smoothstep(time, from, to)
  return {
    time,
    cover: ramp(5, 20) - ramp(40, 52),
    rain: ramp(18, 26) - ramp(33, 40),
    water: ramp(18, 30) - ramp(40, 58),
  }
}
export const daylight = {
  direction: new T.Vector3(-0.46, 0.23, 0.88).normalize(),
  direct: 1,
  fill: 1,
  haze: 1,
  yaw: -1.57,
  ambient: 0.42,
  shade: 1,
}
const light = daylight
type Scene = T.Scene & {
  environmentIntensity: number
  backgroundRotation: T.Euler
  environmentRotation: T.Euler
}

export function atmosphere(
  renderer: T.WebGLRenderer,
  scene: Scene,
  sun: T.DirectionalLight,
  fill: T.HemisphereLight,
  base: () => T.Texture,
  skies: { sunset?: T.Texture; overcast?: T.Texture }
) {
  const params = new URLSearchParams(location.search)
  let choice = harbourConditions.find((k) => k === params.get('weather'))
  const offset = Number(params.get('weatherTime'))
  let start = 0
  let current: Condition = 'clear'
  let extra: T.WebGLRenderTarget | undefined
  let lastMap: T.Texture | undefined
  const defaults = () => (hasGarage && (trackId === 'monza' || trackId === 'quays') ? 'sunset' : 'clear')
  const rain = showers()
  if (hasGarage) scene.add(rain)
  let clouds: ReturnType<typeof cloudFront> | undefined
  const warm = new T.Color(0xffe4be), cold = new T.Color(0xdce9ff)
  const skylight = new T.Color(0xd1e3ff), muted = new T.Color(0xc6d6ef)
  const ground = new T.Color(0xaf9eac), damp = new T.Color(0x868991)
  const dryHaze = new T.Color(0x948f8d), paleHaze = new T.Color(0xc0cad5), stormHaze = new T.Color(0x8797a8)
  const position = new T.Vector3()
  const forward = new T.Vector3()
  function select(reset = false) {
    if (reset) lastMap = undefined
    const previous = current
    const available = choice === 'dynamic' && trackId !== 'quays' ? undefined : choice
    current = hasGarage ? (available ?? defaults()) : 'clear'
    if (clouds && current !== 'dynamic') {
      scene.remove(clouds)
      clouds.geometry.dispose()
      clouds.material.dispose()
      skies.overcast?.dispose()
      clouds = undefined
    }
    const dusk = current === 'sunset',
      storm = current === 'rain',
      grey = storm || current === 'overcast'
    const map = dusk ? skies.sunset : grey ? skies.overcast : undefined
    if (lastMap !== map || reset) {
      extra?.dispose()
      extra = undefined
      if (map) {
        const filter = new T.PMREMGenerator(renderer)
        extra = filter.fromEquirectangular(map)
        filter.dispose()
        map.dispose()
      }
      lastMap = map
    }
    scene.environment = scene.background = extra?.texture ?? base()
    // Qwantani's solar disc is at u=0.600 and 6.2 degrees. Lower it by 2.35
    // degrees so it clears the underside of the pedestrian bridge at the grid.
    light.yaw = map ? (dusk ? 2.249 : 1.53) : -1.57
    scene.backgroundRotation.set(dusk && map ? -0.041 : 0, light.yaw, 0)
    scene.environmentRotation.copy(scene.backgroundRotation)
    scene.backgroundIntensity = map ? (dusk ? 0.23 : storm ? 0.33 : 0.75) : 0.19
    scene.environmentIntensity = map ? (dusk ? 0.26 : storm ? 0.39 : 0.62) : 0.89
    wet.value = Number(storm)
    precipitation.value = Number(storm)
    cloudCover.value = Number(grey)
    fenceShade.value = current === 'clear' ? 1 : 0
    rain.visible = storm
    rain.geometry.setDrawRange(0, Infinity)
    light.ambient = map ? (dusk ? 0.17 : storm ? 0.18 : 0.26) : 0.42
    light.haze = grey ? 0.08 : dusk ? 0.6 : 1
    light.fill = storm ? 0.42 : grey ? 0.63 : dusk ? 0.86 : 1
    light.direct = grey ? 0.06 : dusk ? 0.76 : 1
    if (dusk) light.direction.set(-0.052, 0.068, -0.996).normalize()
    else if (grey) light.direction.set(0.55, 0.86, -0.32).normalize()
    else light.direction.set(-0.46, 0.23, 0.88).normalize()
    sun.color.setHex(dusk ? 0xffad60 : grey ? 0xdce9ff : hasGarage ? 0xffe4be : 0xffb065)
    sun.intensity = grey ? (storm ? 0.21 : 0.58) : dusk ? 4.2 : 4.4
    fill.color.setHex(grey ? 0xc6d6ef : dusk ? 0xdddfff : 0xd1e3ff)
    fill.groundColor.setHex(grey ? 0x868991 : dusk ? 0x9f7974 : 0xaf9eac)
    fill.intensity = dusk ? 0.6 : 0.54
    scene.fog = new T.FogExp2(
      storm ? 0x8797a8 : grey ? 0xc0cad5 : dusk ? 0xffc28a : isRoadCourse ? 0x948f8d : 0xe3d0b4,
      (isRoadCourse ? 0.00172 : 0.00345) * (storm ? 2.4 : grey ? 1.38 : dusk ? 1.17 : 1)
    )
    if (current === 'dynamic') {
      if (previous !== current) start = elapsed.value
      if (!clouds) {
        clouds = cloudFront(skies.overcast)
        scene.add(clouds)
      }
      update()
    }
  }
  function update(filmTime?: number) {
    if (!clouds) return false
    const seconds = filmTime ?? (elapsed.value - start)
    const { time, cover, rain: intensity, water } = harbourWeather(seconds + (Number.isFinite(offset) ? offset : 0))
    cloudCover.value = cover
    precipitation.value = intensity
    wet.value = water
    fenceShade.value = 1 - cover
    clouds.material.uniforms.phase.value = time
    clouds.visible = cover > 0
    rain.visible = intensity > 0
    rain.geometry.setDrawRange(0, 2 * Math.ceil(dropCount * Math.sqrt(intensity)))
    // Keep the same solar direction and light probe through the front.
    // Only the sky layer, irradiance and haze change, without re-filtering HDR.
    scene.environmentIntensity = .89 - .27 * cover - .23 * intensity
    light.ambient = .42 - .16 * cover - .08 * intensity
    light.haze = 1 - .92 * cover
    light.fill = 1 - .37 * cover - .21 * intensity
    light.direct = 1 - .94 * cover
    sun.intensity = 4.4 - 3.82 * cover - .37 * intensity
    sun.color.copy(warm).lerp(cold, cover)
    fill.color.copy(skylight).lerp(muted, cover)
    fill.groundColor.copy(ground).lerp(damp, cover)
    if (scene.fog instanceof T.FogExp2) {
      scene.fog.color.copy(dryHaze).lerp(paleHaze, cover).lerp(stormHaze, intensity)
      scene.fog.density = .00172 * (1 + .38 * cover + 1.02 * intensity)
    }
    return true
  }
  function cycle() {
    const options: readonly Condition[] = trackId === 'quays' ? harbourConditions : conditions
    choice = options[(options.indexOf(current) + 1) % options.length]
    select()
    const url = new URL(location.href)
    url.searchParams.set('weather', choice)
    try {
      history.replaceState(history.state, '', url)
    } catch {
      /* local file browsers may restrict history */
    }
  }
  function tick(root: T.Object3D, s: number) {
    const spread = hasGarage && (trackId === 'monza' || trackId === 'quays') && quality.level !== 'standard'
    const width = spread ? 48 : 7
    const ortho = sun.shadow.camera
    if (ortho.right !== width) {
      Object.assign(ortho, {
        left: -width,
        right: width,
        top: spread ? 32 : 6,
        bottom: spread ? -32 : -6,
        far: spread ? 255 : 66,
      })
      ortho.updateProjectionMatrix()
      sun.shadow.normalBias = spread ? 0.047 : 0.018
      sun.shadow.radius = spread ? 1.2 : 2
    }
    forward.set(0, 0, -1).applyQuaternion(root.quaternion)
    position.copy(root.position)
    if (spread) position.addScaledVector(forward, 19)
    sun.target.position.copy(position)
    sun.position.copy(position).addScaledVector(light.direction, spread ? 120 : 34)
    // The in-car pass has its own lights. Attenuate the key when passing the timing bridge.
    light.shade = trackId === 'monza' ? 0.22 + 0.78 * T.MathUtils.smoothstep(Math.abs(s - 178), 3.6, 7.8) : 1
  }
  select()
  return { tick, cycle, select, update, name: () => t(labels[current][0], labels[current][1]) }
}

// Reuse the existing pure-sky HDR, advancing its lower cloud bank across
// the clear environment. Drawing at the far plane also works in both mirrors.
function cloudFront(map?: T.Texture) {
  const shell = new T.Mesh(new T.BoxGeometry(), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, transparent: true,
    uniforms: {
      overcast: { value: map ?? null }, hasSky: { value: !!map },
      phase: { value: 0 }, cover: cloudCover, rainfall: precipitation,
    },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader: `
      uniform sampler2D overcast;
      uniform bool hasSky;
      uniform float phase,cover,rainfall;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float yaw=atan(d.z,d.x)*.15915494+.744+phase*.0014;
        vec2 uv=vec2(fract(yaw),.5+asin(max(.002,d.y))*.31830989);
        vec3 sky=hasSky?texture2D(overcast,uv).rgb:vec3(.64,.71,.81);
        float density=clamp(.6-sky.g,-.35,.4);
        float front=.5+.19*d.x+.13*d.z-.085*d.y-.19*density;
        float alpha=smoothstep(front-.17,front+.17,cover);
        vec3 tint=mix(vec3(1.),vec3(.9,.96,1.08),rainfall);
        gl_FragColor=vec4(sky*tint*mix(.75,.33,rainfall),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  shell.frustumCulled = false
  shell.renderOrder = -20
  return shell
}

const dropCount = 1700
function showers() {
  const points = new Float32Array(dropCount * 6)
  let seed = 107
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < points.length; i += 6) {
    for (let j = 0; j < 3; j++) points[i + j] = points[i + 3 + j] = rand()
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(points, 3))
  const drops = new T.LineSegments(
    geometry,
    new T.ShaderMaterial({
      uniforms: { clock: elapsed, rainfall: precipitation },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float clock,rainfall;
      varying float fade;
      void main(){
        vec3 cell=vec3(26.,13.,26.);
        vec3 p=mod(position*cell+vec3(2.8,-16.,-.8)*clock-cameraPosition,cell)-cell*.5;
        float tip=float(gl_VertexID%2);
        p+=vec3(.036,-.22,-.012)*tip;
        fade=(.04+.27*tip)*smoothstep(1.7,4.,length(p))*sqrt(rainfall);
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);
      }`,
      fragmentShader: `
      varying float fade;
      void main(){gl_FragColor=vec4(.78,.87,.98,fade);}`,
    })
  )
  drops.frustumCulled = false
  return drops
}

// The glass lives behind the interior, so the rim, dash, mirrors and pillars mask it naturally.
export function rainGlass(scene: T.Scene) {
  const glass = new T.Mesh(
    new T.PlaneGeometry(1.73, 0.56),
    new T.ShaderMaterial({
      uniforms: { clock: elapsed, rainfall: precipitation },
      depthWrite: false,
      transparent: true,
      vertexShader: `
      varying vec2 pane;
      void main(){
        pane=position.xy+vec2(.64,.19);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform float clock,rainfall;
      varying vec2 pane;
      float hash(vec2 p){return fract(sin(dot(p,vec2(27.486,71.563)))*4357.42);}
      vec3 bead(float density,float age){
        vec2 grid=pane*density;
        vec2 id=floor(grid);
        float seed=hash(id);
        vec2 center=.2+.6*vec2(hash(id+3.4),hash(id-1.32));
        float life=fract(clock*.58+seed);
        center.y-=.17*life*life;
        vec2 p=(fract(grid)-center)*vec2(1.,.86);
        float r=.036+seed*seed*.12;
        float d=length(p)/r;
        float alpha=(1.-smoothstep(.64,1.2,d))*smoothstep(.0,.17,life)*smoothstep(0.,.22,age-life);
        float rim=smoothstep(.48,.96,d);
        float value=.27-.23*p.y/r+.56*rim+.62*(1.-smoothstep(.0,.46,length(p/r-vec2(.25,.36))));
        return vec3(value,alpha,.0);
      }
      void main(){
        float phase=mod(clock*4.05,6.283185);
        float angle=.14+1.03*(1.-cos(phase));
        vec2 axis=vec2(cos(angle),sin(angle));
        float age=1.6,blade=0.;
        for(int i=0;i<2;i++){
          vec2 p=pane-vec2(.42+.46*float(i),-.068);
          float r=length(p);
          float a=atan(p.y,p.x);
          float tip=acos(clamp(1.-(a-.14)/1.03,-1.,1.));
          float since=min(mod(phase-tip,6.283185),mod(phase+tip,6.283185));
          if(a>.14 && a<2.20 && r>.145 && r<.517)age=min(age,since*.38);
          float w=mix(.0032,.0058,step(.145,r));
          float arm=abs(dot(p,vec2(-axis.y,axis.x)));
          blade=max(blade,(1.-smoothstep(w-.0008,w+.001,arm))*step(.0,dot(p,axis))*step(r,.517));
        }
        vec3 big=bead(42.,age),small=bead(88.,age);
        vec3 drop=big.y>small.y?big:small;
        float edge=1.-smoothstep(.58,.69,abs(pane.x-.64));
        gl_FragColor=vec4(mix(vec3(.87,.94,1.)*drop.x,vec3(.05,.06,.067),blade),max(.7*drop.y*sqrt(rainfall),blade*smoothstep(.0,.16,rainfall))*edge);
      }`,
    })
  )
  glass.position.set(0.2, 0.083, -0.81)
  glass.renderOrder = 3
  scene.add(glass)
  return glass
}
