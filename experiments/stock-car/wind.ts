import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { t } from './language'

// All garage rigs use metres, Y up and -Z forward. Ignore the contact-shadow
// cards below the tyres. Sample after steering and parent transforms are reset.
function profile(model: T.Object3D) {
  const sections = new Map<number, { left: number; right: number; edge: number }>()
  const point = new T.Vector3()
  model.updateMatrixWorld(true)
  model.traverseVisible((part) => {
    if (!(part instanceof T.Mesh)) return
    const vertices = part.geometry.getAttribute('position')
    for (let i = 0; i < vertices.count; ++i) {
      const { x, y, z } = point.fromBufferAttribute(vertices, i).applyMatrix4(part.matrixWorld)
      if (y < 0.04) continue
      const key = Math.round(z / 0.04)
      let section = sections.get(key)
      if (!section) {
        section = { left: 0, right: 0, edge: 0 }
        sections.set(key, section)
      }
      // Require width on both sides so a thin antenna cannot lift all traces.
      if (x < -0.035) section.left = Math.max(section.left, y)
      if (x > 0.035) section.right = Math.max(section.right, y)
      section.edge = Math.max(section.edge, Math.abs(x))
    }
  })
  const zs = [...sections.keys()]
  const center = (Math.max(...zs) + Math.min(...zs)) * 0.02
  const length = (Math.max(...zs) - Math.min(...zs)) * 0.04
  const values = [...sections.values()]
  const height = Math.max(...values.map((s) => Math.min(s.left, s.right)))
  const width = Math.max(...values.map((s) => s.edge))
  model.position.z = -center
  // A smooth upper envelope softens the approach. After separation the
  // displaced streamlines take longer to converge in the wake.
  const samples = Array.from({ length: 257 }, (_, i) => {
    const z = ((i - 128) / 128) * length * 1.72
    let top = 0,
      edge = 0
    for (const [key, section] of sections) {
      const dz = (z + center - key * 0.04) / length
      const weight = Math.exp(-((Math.max(0, Math.abs(dz) - 0.026) / (dz < 0 ? 0.175 : 0.32)) ** 2))
      top = Math.max(top, Math.min(section.left, section.right) * weight)
      edge = Math.max(edge, section.edge * weight)
    }
    return { z, top, edge }
  })
  const path = samples.map(({ z }, i) => {
    const neighbors = samples.slice(Math.max(0, i - 4), i + 5)
    const top = neighbors.reduce((sum, p) => sum + p.top, 0) / neighbors.length
    const edge = neighbors.reduce((sum, p) => sum + p.edge, 0) / neighbors.length
    return { z, top, edge }
  })
  return { length, height, width, path }
}

// The flow sheet is one draw call. A moving particle has a sharp leading
// edge and a fading tail. Screen-space strips keep the filaments legible
// across device pixel ratios and while orbiting the car.
function streamlines(shape: ReturnType<typeof profile>) {
  const { height, width, length, path } = shape
  const positions: number[] = []
  const tangents: number[] = []
  const data: number[] = []
  const indices: number[] = []
  let row = 0
  function trace(x: number, y: number, side: number, alpha: number, accent: number) {
    const seed = ++row * 0.618
    const points = path.map(({ z, top, edge }) =>
      new T.Vector3(
        x * width + side * edge,
        y * height + (side ? 0.085 : 1 - y * 0.48) * top,
        z
      )
    )
    const tangent = new T.Vector3()
    points.forEach((p, i) => {
      const base = positions.length / 3
      if (i > 0) indices.push(base - 2, base - 1, base, base, base - 1, base + 1)
      tangent.subVectors(points[i + 1] ?? p, points[i - 1] ?? p)
      for (const sign of [-1, 1]) {
        positions.push(p.x, p.y, p.z)
        tangents.push(tangent.x, tangent.y, tangent.z)
        data.push(sign, alpha, accent, seed)
      }
    })
  }
  for (let i = 0; i < 6; ++i) trace(0, 0.16 + 0.198 * i, 0, 0.96 - i * 0.083, i === 0 ? 1 : 0)
  for (const side of [-1, 1]) {
    for (const y of [0.31, 0.66, 1.01]) trace(0.57 * side, y, 0, 0.36, 0)
    for (const y of [0.13, 0.37, 0.61]) trace(0.48 * side, y, 0.69 * side, 0.58, y === 0.13 ? 1 : 0)
    for (const y of [0.2, 0.49]) trace(1.12 * side, y, 0.39 * side, 0.28, 0)
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('direction', new T.Float32BufferAttribute(tangents, 3))
  geo.setAttribute('lane', new T.Float32BufferAttribute(data, 4))
  const uniforms = {
    travel: { value: 0 },
    yaw: { value: 0 },
    span: { value: length },
    screen: { value: new T.Vector2() },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec4 lane;
      attribute vec3 direction;
      uniform float span, yaw, travel;
      uniform vec2 screen;
      varying vec4 vLane;
      varying float vDistance;
      vec3 bend(vec3 p) {
        float s = p.z / span;
        // Inlet and outlet stay aligned with the tunnel as the car turns.
        p.x -= yaw * p.z * smoothstep(.28, .95, abs(s));
        float wake = smoothstep(.47, 1.12, s);
        float wave = (p.z-travel)*5.0 + lane.w*17.0;
        p.xy += wake * vec2(.065*sin(wave), .085*cos(wave*.8));
        return p;
      }
      void main(){
        vec3 p = bend(position);
        vec3 tangent = bend(position + direction*.5) - bend(position - direction*.5);
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        vec4 delta = projectionMatrix * modelViewMatrix * vec4(tangent, 0.);
        vec2 d = (delta.xy * clip.w - clip.xy * delta.w) * screen;
        vec2 perpendicular = vec2(-d.y,d.x) / max(length(d), .00001);
        float radius = clamp(screen.x * .0038, 3.6, 6.);
        clip.xy += perpendicular * lane.x * radius * 2. / screen * clip.w;
        gl_Position = clip;
        vDistance = position.z;
        vLane = lane;
      }`,
    fragmentShader: `
      uniform float travel, span;
      varying float vDistance;
      varying vec4 vLane;
      void main(){
        float offset = vLane.x * vLane.x;
        float fade = 1. - smoothstep(.78, 1.68, abs(vDistance / span));
        float trail = fract((travel - vDistance) / (1.4 + .4 * fract(vLane.w)) + vLane.w);
        float head = exp(-trail * 32.);
        float core = exp(-offset * 34.);
        float mist = exp(-offset * 5.);
        float alpha = .35 * core + .055 * mist + (.91 * core + .18 * mist) * exp(-trail * 5.)
                    + head * exp(-offset * 6.);
        vec3 light = mix(vec3(.66,.82,.93), vec3(1.,.19,.115), vLane.z);
        gl_FragColor = vec4(mix(light, vec3(1.), .55*head), vLane.y * fade * alpha);
      }`,
  })
  mat.forceSinglePass = true
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return { mesh, uniforms }
}

function chamber(scene: T.Scene, length: number) {
  const vertexShader = `
    varying vec3 p;
    void main(){
      p = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`
  const floor = new T.Mesh(
    new T.PlaneGeometry(34, 34),
    new T.ShaderMaterial({
      uniforms: { radius: { value: length * 0.62 } },
      vertexShader,
      fragmentShader: `
        varying vec3 p;
        uniform float radius;
        void main(){
          vec2 q = p.xz;
          float r = length(q);
          float light = exp(-.08*r*r);
          vec2 cells = abs(fract(2.*q+.5)-.5) / max(fwidth(2.*q), vec2(.0001));
          float grid = 1.-smoothstep(.05, .85, min(cells.x, cells.y));
          float disk = abs(r - radius) / max(fwidth(r), .0001);
          float ring = 1.-smoothstep(.7, 1.8, disk);
          float angle = atan(q.x,q.y) * 28.64789;
          float tick = 1.-smoothstep(.05,.11,abs(fract(angle + .5)-.5));
          tick *= step(radius+.025,r) * step(r,radius+.065+.095*step(.88,fract(angle*.1+.94)));
          vec3 shade = vec3(.056,.064,.074) + light * vec3(.15,.16,.17);
          shade += .076*grid*exp(-.026*r*r) + .14*ring;
          shade += vec3(.77,.105,.056) * tick;
          shade *= 1. - .61 * exp(-pow(abs(q.x),4.)-pow(abs(q.y)*2.1/radius,4.));
          gl_FragColor = vec4(shade,1.);
        }`,
    })
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.005
  const wall = new T.Mesh(
    new T.CylinderGeometry(14, 14, 14, 32, 1, true),
    new T.ShaderMaterial({
      vertexShader,
      side: T.BackSide,
      fragmentShader: `
        varying vec3 p;
        void main(){
          float panel = atan(p.x,p.z)*5.092958;
          float rib = abs(fract(panel+.5)-.5);
          float tube = abs(p.y-.30);
          vec3 c = vec3(.043,.052,.066) + vec3(.055,.065,.08)*exp(-abs(p.y-1.)*.58);
          c *= .57 + .43*smoothstep(.005,.025,rib);
          c += vec3(.055,.070,.085) * exp(-tube*3.);
          c += vec3(.28,.32,.36) * (1.-smoothstep(.011,.026,tube))*step(.05,rib);
          c += vec3(.082,.092,.10) * exp(-rib*25.) * smoothstep(.55,1.,p.y);
          gl_FragColor = vec4(c,1.);
        }`,
    })
  )
  wall.position.y = 6.99
  const key = new T.DirectionalLight(0xf7f6f2, 3.2)
  key.position.set(-4, 7, -3)
  const rim = new T.DirectionalLight(0xbedeff, 4.5)
  rim.position.set(2, 3, 1)
  scene.add(floor, wall, key, rim, new T.HemisphereLight(0xdceeff, 0x494a50, 1.15))
}

function controls() {
  const ui = document.createElement('section')
  ui.id = 'windTunnel'
  ui.setAttribute('aria-labelledby', 'windTitle')
  ui.innerHTML = `
    <div class="wt-orbit"></div>
    <div class="wt-top">
      <div class="wt-heading">
        <h2 id="windTitle">${t('风洞测试', 'Wind tunnel')}</h2>
        <div>${t('车身绕流示意 · 非 CFD 仿真', 'Airflow preview · No CFD')}</div>
      </div>
      <button class="wt-exit" type="button">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        ${t('返回展车', 'Showroom')} <kbd>Esc</kbd>
      </button>
    </div>
    <div class="wt-bottom">
      <div class="wt-tools">
        <span>${t('拖动旋转 · 滚轮或双指缩放', 'Drag to orbit · Scroll or pinch to zoom')}</span>
        <button type="button" class="wt-side" aria-pressed="false">
          <svg viewBox="0 0 28 20" aria-hidden="true"><path d="M3 14H1v-4l7-2 5-4h7l4 4 3 1v5h-2M10 14h8"/><circle cx="6.5" cy="14" r="2.5"/><circle cx="21.5" cy="14" r="2.5"/></svg>
          ${t('侧视', 'Side')}</button>
        <button type="button" class="wt-plan" aria-pressed="false">
          <svg viewBox="0 0 28 20" aria-hidden="true"><path d="M7 3h17q2 0 2 3v8q0 3-2 3H7q-5 0-5-5V8q0-5 5-5ZM9 5q-2 5 0 10M21 5q2 5 0 10M12 6h6v8h-6z"/></svg>
          ${t('俯视', 'Top')}</button>
        <button type="button" class="wt-reset">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></svg>
          ${t('复位', 'Reset')}</button>
        <button type="button" class="wt-pause"></button>
      </div>
      <div class="wt-desk">
        <div class="wt-identity">
          <div></div><strong></strong>
          <svg viewBox="0 0 400 94" preserveAspectRatio="none" aria-hidden="true">
            <path fill="var(--rosso)" d="M-5 4h340c58 0 72 37 11 60L239 105H114l207-53c37-10 44-33 5-33H-5Z"/>
            <path fill="currentColor" d="M-5 24h330c30 0 23 15-6 21L59 105H-5V79l297-36c17-2 23-8 3-8H-5Z"/>
          </svg>
        </div>
        <div>
          <label for="windSpeed">${t('风速', 'Air speed')}</label>
          <output for="windSpeed"></output> <small>km/h</small>
          <div class="wt-scale"><input id="windSpeed" type="range" min="20" max="320" step="10" value="160"></div>
        </div>
        <div>
          <label for="windYaw">${t('偏航角', 'Yaw angle')}</label>
          <output for="windYaw"></output><small>°</small>
          <div class="wt-scale"><input id="windYaw" type="range" min="-20" max="20" step="1" value="0"></div>
        </div>
        <div title="${t('风速 × sin(偏航角)', 'Air speed × sin(yaw)')}">
          <span id="windCross">${t('侧风分量', 'Crosswind')}</span><output aria-labelledby="windCross"></output> <small>km/h</small>
        </div>
        <div title="${t('按空气密度 1.225 kg/m³ 估算', 'Estimated at an air density of 1.225 kg/m³')}">
          <span id="windPressure">${t('来流动压', 'Dynamic pressure')}</span><output aria-labelledby="windPressure"></output> <small>Pa</small>
        </div>
      </div>
    </div>`
  const name = ui.querySelector('.wt-identity strong')!
  name.textContent = document.querySelector('#spec strong')?.textContent?.replace(/\s*#\d+$/, '') ?? ''
  name.classList.toggle('long', name.textContent.length > 11)
  ui.querySelector('.wt-identity div')!.textContent = document.getElementById('carMake')?.textContent ?? ''
  for (const input of ui.querySelectorAll('input')) {
    const ruler = document.createElement('div')
    ruler.setAttribute('aria-hidden', 'true')
    const min = Number(input.min)
    for (let n = min; n <= Number(input.max); n += Number(input.step)) {
      const tick = document.createElement('i')
      if ((n - min) % (10 * Number(input.step)) === 0)
        tick.textContent = (min < 0 && n > 0 ? '+' : '') + n
      ruler.append(tick)
    }
    input.after(ruler)
  }
  document.body.append(ui)
  return ui
}

export function createTunnel(
  renderer: T.WebGLRenderer,
  car: T.Object3D,
  env: T.Texture | null,
  onClose: () => void
) {
  const scene = new T.Scene() as T.Scene & { environmentIntensity: number }
  scene.background = new T.Color(0x0a0e12)
  scene.environment = env
  scene.environmentIntensity = 0.66
  const model = car.clone(true)
  model.position.set(0, 0, 0)
  model.rotation.set(0, 0, 0)
  model.visible = true
  for (const wheel of ['Steer_FL', 'Steer_FR']) model.getObjectByName(wheel)?.rotation.set(0, 0, 0)
  // Borrow geometry and maps. Keep the garage's livery/occlusion shaders,
  // excluding the courtyard-only reflection pass on paint and glass.
  const materials = new Map<T.Material, T.Material>()
  function copy(source: T.Material) {
    let m = materials.get(source)
    if (m) return m
    m = source.clone()
    if (!['paint', 'glass', '930_chromes', '930_rim'].includes(source.name)) {
      m.onBeforeCompile = source.onBeforeCompile
      m.customProgramCacheKey = source.customProgramCacheKey
    }
    materials.set(source, m)
    return m
  }
  model.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Sprite)
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material)
  })
  const shape = profile(model)
  const flow = streamlines(shape)
  const turntable = new T.Group()
  turntable.add(model, flow.mesh)
  scene.add(turntable)
  chamber(scene, shape.length)

  const opener = document.activeElement
  const ui = controls()
  const button = (name: string) => ui.querySelector<HTMLButtonElement>('.wt-' + name)!
  const [speed, yaw] = ui.querySelectorAll('input')
  const [air, angle, cross, pressure] = ui.querySelectorAll('output')
  const camera = new T.PerspectiveCamera(34, 1, 0.05, 60)
  const orbit = new OrbitControls(camera, ui.querySelector<HTMLElement>('.wt-orbit')!)
  orbit.enablePan = false
  orbit.enableDamping = true
  orbit.dampingFactor = 0.13
  orbit.maxPolarAngle = Math.PI / 2
  orbit.minPolarAngle = 0.002
  const distance = shape.length * 1.78
  orbit.minDistance = distance * 0.53
  orbit.maxDistance = Math.min(12, distance * 1.5)
  orbit.target.set(0, shape.height * 0.62, 0)
  const top = ui.querySelector<HTMLElement>('.wt-top')!
  const bottom = ui.querySelector<HTMLElement>('.wt-bottom')!
  function resize() {
    const w = ui.clientWidth
    const h = ui.clientHeight
    const upper = top.offsetTop + top.offsetHeight
    const lower = h - bottom.offsetTop
    const space = Math.max(0.38, 1 - (upper + lower) / h)
    const half = Math.max((shape.height * 0.82 + 0.41) / space, (shape.length * 0.69 * h) / w)
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(half / distance))
    camera.setViewOffset(w, h, 0, (lower - upper) * 0.5, w, h)
    flow.uniforms.screen.value.set(w, h)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(ui)
  observer.observe(top)
  observer.observe(bottom)
  resize()
  const side = button('side')
  const plan = button('plan')
  function indicateView() {
    const polar = orbit.getPolarAngle()
    const lateral = Math.abs(orbit.getAzimuthalAngle() + Math.PI / 2) < 0.01
    side.setAttribute('aria-pressed', String(lateral && polar > Math.PI / 2 - 0.03))
    plan.setAttribute('aria-pressed', String(polar < 0.01))
  }
  orbit.addEventListener('change', indicateView)
  function view(x: number, y: number, z: number) {
    orbit.enableDamping = false
    orbit.update()
    camera.position.set(x, y, z).setLength(distance).add(orbit.target)
    orbit.update()
    orbit.enableDamping = true
  }
  function adjust() {
    const v = speed.valueAsNumber
    const degrees = yaw.valueAsNumber
    const a = T.MathUtils.degToRad(degrees)
    turntable.rotation.y = a
    flow.uniforms.yaw.value = Math.tan(a)
    air.value = speed.value
    angle.value = (degrees > 0 ? '+' : '') + degrees
    speed.setAttribute('aria-valuetext', speed.value + ' km/h')
    yaw.setAttribute('aria-valuetext', angle.value + '°')
    cross.value = (v * Math.sin(a)).toFixed(1)
    pressure.value = Math.round(0.5 * 1.225 * (v / 3.6) ** 2).toString()
    for (const input of [speed, yaw]) {
      const fraction = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min))
      input.parentElement!.style.setProperty('--fraction', fraction * 100 + '%')
    }
  }
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches
  function playback() {
    button('pause').textContent = paused ? t('播放', 'Play') : t('暂停', 'Pause')
    button('pause').classList.toggle('paused', paused)
  }
  function reset() {
    speed.value = speed.defaultValue
    yaw.value = yaw.defaultValue
    adjust()
    view(-1, 0.15, -0.46)
  }
  speed.oninput = yaw.oninput = adjust
  side.onclick = () => view(-1, 0.019, 0)
  plan.onclick = () => view(-0.003, 1, 0)
  button('reset').onclick = reset
  button('pause').onclick = () => {
    paused = !paused
    playback()
  }
  button('exit').onclick = onClose
  ui.tabIndex = -1
  ui.focus({ preventScroll: true })
  reset()
  playback()
  let disposed = false
  return {
    frame(dt: number) {
      if (disposed) return
      // Slow motion so individual particles remain readable at racing speeds.
      if (!paused) flow.uniforms.travel.value += (dt * speed.valueAsNumber) / 54
      orbit.update()
      renderer.render(scene, camera)
    },
    dispose() {
      if (disposed) return
      disposed = true
      observer.disconnect()
      orbit.removeEventListener('change', indicateView)
      orbit.dispose()
      ui.remove()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
      model.removeFromParent()
      model.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose()
      })
      for (const material of materials.values()) material.dispose()
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      scene.clear()
    },
  }
}
