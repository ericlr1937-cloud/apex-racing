import * as T from 'three'
import { t } from './language'

// Camera height (metres), apparent distance to the surroundings, panorama
// heading, background colour balance, and independent exposure for the probe.
const sites = [
  { id: 'court', zh: '砖石庭院', en: 'Courtyard' },
  { id: 'depot', zh: '工业仓库', en: 'Warehouse', height: 1.63, radius: 8.5, yaw: 0.1,
    grade: [0.61, 0.69, 0.86], intensity: 0.98, key: 0xe4efff, power: 1.6, opacity: 0.29, direction: [3, 7, -4] },
  { id: 'roof', zh: '暮色天台', en: 'Blue hour', height: 1.55, radius: 30, yaw: -2.15,
    grade: [0.7, 0.64, 0.86], intensity: 0.93, key: 0xffe1c9, power: 2.3, opacity: 0.44, direction: [6, 4, -4] },
  { id: 'quay', zh: '港区码头', en: 'Docklands', height: 1.62, radius: 85, yaw: 0.96,
    grade: [0.94, 0.98, 1.03], intensity: 1.04, key: 0xffefd5, power: 3.55, opacity: 0.59, direction: [1, 6, -8] },
]

type MapLoader = (id: string, light: boolean, signal: AbortSignal) => Promise<T.Texture>
export function locations(
  renderer: T.WebGLRenderer, compact: boolean, load: MapLoader, refresh: () => void,
  save: () => void, warn: (label: string) => void
) {
  const scene = new T.Scene() as T.Scene & { environmentRotation: T.Euler; environmentIntensity: number }
  const key = new T.DirectionalLight()
  key.castShadow = true
  const size = compact ? 768 : 1536
  key.shadow.mapSize.set(size, size)
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.3, far: 21 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.009
  key.shadow.bias = -0.00009
  key.shadow.radius = 3.8
  const shadow = new T.Mesh(new T.PlaneGeometry(24, 24), new T.ShadowMaterial({ color: 0x080b14, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.receiveShadow = true
  // Cast the viewing ray onto the floor near the car. At the horizon switch
  // to a distant shell so the building and skyline stay vertical on orbit.
  const uniforms = {
    photo: { value: null as T.Texture | null },
    rotation: { value: new T.Matrix3() },
    grade: { value: new T.Vector3() },
    probe: { value: new T.Vector2() },
  }
  const dome = new T.Mesh(new T.SphereGeometry(150, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, toneMapped: false, uniforms,
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      #include <common>
      uniform sampler2D photo;
      uniform mat3 rotation;
      uniform vec3 grade;
      uniform vec2 probe;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray), o=cameraPosition-vec3(0.,probe.x,0.);
        float b=dot(d,o);
        float farT=sqrt(b*b+max(1.,probe.y*probe.y-dot(o,o)))-b;
        float groundT=cameraPosition.y/max(.00001,-d.y);
        float blend=smoothstep(.85,1.,groundT/farT);
        vec3 pos=o+d*mix(min(groundT,farT),farT,blend);
        vec2 uv=equirectUv(normalize(rotation*pos));
        vec2 dx=dFdx(uv),dy=dFdy(uv);
        dx.x-=round(dx.x);
        dy.x-=round(dy.x);
        vec3 c=textureGrad(photo,uv,dx,dy).rgb*grade;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  dome.renderOrder = -100
  scene.add(dome, key, key.target, shadow)
  let active = 0, wanted = 0
  let request: AbortController | undefined
  let probe: T.Texture | undefined, filtered: T.WebGLRenderTarget | undefined
  let inGarage = true
  const nav = document.createElement('div')
  nav.id = 'locations'
  nav.innerHTML = `<button><svg viewBox="0 0 18 18"><path d="M12 3 6 9l6 6"/></svg></button>
    <button aria-keyshortcuts="B"><svg viewBox="0 0 24 24"><path d="M3 19V8l9-5 9 5v11M7 19V9h10v10M7 13h10M7 16h10M2 20h20"/></svg>
    <span aria-live="polite"></span></button>
    <button><svg viewBox="0 0 18 18"><path d="m6 3 6 6-6 6"/></svg></button>`
  const cameras = document.querySelector('.cameras')!
  cameras.before(nav)
  const [left, centre, right] = nav.querySelectorAll('button')
  function labels() {
    const site = sites[wanted]
    left.ariaLabel = t('上一个场景', 'Previous location')
    right.ariaLabel = t('下一个场景', 'Next location')
    centre.title = t('切换车库场景 · B', 'Change location · B')
    centre.querySelector('span')!.textContent = t(site.zh, site.en) + (request ? ' …' : '')
    nav.dataset.site = sites[active].id
    nav.setAttribute('aria-busy', String(!!request))
  }
  function free() {
    scene.environment = null
    filtered?.dispose()
    filtered = undefined
    uniforms.photo.value?.dispose()
    key.shadow.map?.dispose()
    key.shadow.map = null
  }
  function illuminate() {
    if (!probe || filtered || !inGarage) return
    const pmrem = new T.PMREMGenerator(renderer)
    try {
      filtered = pmrem.fromEquirectangular(probe)
      scene.environment = filtered.texture
    } finally {
      pmrem.dispose()
      probe.dispose()
    }
  }
  async function select(index: number, remember = true) {
    request?.abort()
    request = undefined
    wanted = index
    const site = sites[index]
    if (active === index) return labels()
    if (site.grade) {
      const task = request = new AbortController()
      labels()
      try {
        const [photo, hdr] = await Promise.all([load(site.id, false, task.signal), load(site.id + 'Light', true, task.signal)])
        if (request !== task) { photo.dispose(); hdr.dispose(); return }
        if (compact || renderer.capabilities.maxTextureSize < 4096) {
          const reduced = document.createElement('canvas')
          reduced.width = 2048
          reduced.height = 1024
          reduced.getContext('2d')!.drawImage(photo.image as HTMLImageElement, 0, 0, 2048, 1024)
          photo.image = reduced
        }
        photo.colorSpace = T.SRGBColorSpace
        photo.wrapS = T.RepeatWrapping
        photo.anisotropy = 4
        free()
        probe = hdr
        uniforms.photo.value = photo
        uniforms.grade.value.fromArray(site.grade)
        uniforms.probe.value.set(site.height, site.radius)
        scene.environmentRotation.y = site.yaw
        uniforms.rotation.value.setFromMatrix4(new T.Matrix4().makeRotationY(-site.yaw))
        scene.environmentIntensity = site.intensity
        key.position.fromArray(site.direction)
        key.color.setHex(site.key)
        key.intensity = site.power
        shadow.material.opacity = site.opacity
        illuminate()
      } catch {
        if (request !== task) return
        task.abort()
        wanted = active
        request = undefined
        labels()
        warn(t('场景加载失败，点箭头重试', 'Location unavailable. Select again to retry.'))
        return
      }
    } else {
      free()
      uniforms.photo.value = null
      probe = undefined
    }
    active = index
    request = undefined
    labels()
    if (remember) save()
    refresh()
  }
  let chosen = new URLSearchParams(location.search).get('site')
  try { chosen ??= localStorage.getItem('apex.site') } catch {}
  const initial = Math.max(0, sites.findIndex((s) => s.id === chosen))
  let started = false
  function start() {
    started = true
    return select(initial, false)
  }
  const next = () => void select((wanted + 1) % sites.length)
  window.addEventListener('apex-language', labels)
  left.onclick = () => void select((wanted + sites.length - 1) % sites.length)
  centre.onclick = right.onclick = next
  labels()
  return {
    next, get stage() { return active ? scene : undefined },
    get id() { return sites[started ? active : initial].id },
    start,
    restore() { free(); illuminate() },
    display(visible: boolean) {
      if (visible === inGarage) return
      inGarage = visible
      if (!visible) free()
      else if (!started) void start()
      else illuminate()
    },
  }
}
