import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { t } from './language'

// Grid of upper returns, in metres relative to the road at the line.
// The inspection view keeps the full surface, including the actual grandstand roofs.
// While driving, reserve corridors for smooth banked pavement and detailed buildings.
export function terrain(data: Uint8Array, inspect: boolean) {
  const step = inspect ? 1 : 3
  const cols = Math.ceil(576 / step),
    rows = Math.ceil(1024 / step)
  const geo = new T.PlaneGeometry((cols - 1) * step * 2, (rows - 1) * step * 2, cols - 1, rows - 1)
  geo.rotateX(-Math.PI / 2)
  const xyz = geo.getAttribute('position')
  const color = new T.BufferAttribute(new Float32Array(cols * rows * 3), 3)
  const tar = new T.Color(inspect ? 0x17324a : 0x6c6b64)
  const grass = new T.Color(inspect ? 0x438d8c : 0x66713c)
  const roof = new T.Color(inspect ? 0xffab48 : 0xc7c4bb)
  const treetop = new T.Color(inspect ? 0x96c8af : 0x465432)
  const lit = new T.Color()
  for (let i = 0; i < xyz.count; i++) {
    const x = (i % cols) * step,
      z = Math.floor(i / cols) * step,
      k = (z * 576 + x) * 4
    let y = 0.1 * (data[k] + 256 * data[k + 1] - 1024)
    const intensity = data[k + 2],
      zone = data[k + 3]
    if (!inspect) {
      if (zone === 1) y = -5
      if (zone === 2) y = Math.min(-0.65, y)
    }
    xyz.setXYZ(i, x * 2 - 928, inspect ? y * 2.5 : y, z * 2 - 832)
    lit.copy(tar).lerp(grass, T.MathUtils.smoothstep(intensity, 63, 170))
    if (y > 2) lit.lerp(intensity > 147 ? treetop : roof, T.MathUtils.smoothstep(y, 2, 15))
    lit.multiplyScalar(0.76 + intensity * 0.002)
    color.setXYZ(i, lit.r, lit.g, lit.b)
  }
  geo.setAttribute('color', color)
  geo.computeVertexNormals()
  return new T.Mesh(
    geo,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: !inspect })
  )
}

export function surveyView(renderer: T.WebGLRenderer, data: Uint8Array, close: () => void) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 1, 1, 9000)
  scene.background = new T.Color(0x0d131b)
  const surface = terrain(data, true)
  const sun = new T.DirectionalLight(0xfff3dd, 3.4)
  sun.position.set(-1, 0.89, 1)
  scene.add(surface, sun, new T.HemisphereLight(0xeafaff, 0x8697b0, 1.38))
  const orbit = new OrbitControls(camera, renderer.domElement)
  orbit.maxPolarAngle = Math.PI * 0.485
  orbit.minDistance = 45
  orbit.maxDistance = 4700
  orbit.enableDamping = true
  orbit.dampingFactor = 0.14
  const ui = document.createElement('section')
  ui.id = 'surveyView'
  ui.style.pointerEvents = 'none'
  ui.innerHTML =
    '<div class="scanHead"><div><small>USGS  /  3DEP    +    2016</small><h2>' +
    t('印第安纳波利斯', 'INDIANAPOLIS') +
    '</h2><span>' +
    t('激光雷达表面模型　2 m 网格　高度 ×2.5', 'LiDAR SURFACE    /    2 m GRID    /    HEIGHT ×2.5') +
    '</span></div><button>' +
    t('返回车库', 'Exit') +
    '　×</button></div>' +
    '<div class="scanBottom"><button>' +
    t('全场', 'Overview') +
    '</button><button>' +
    t('主看台', 'Grandstand') +
    '</button><button>' +
    t('一号弯', 'Turn 1') +
    '</button><span>' +
    t('拖动旋转　滚轮缩放　右键平移', 'Drag to orbit　Scroll to zoom　Right drag to pan') +
    '</span></div>'
  document.body.append(ui)
  ui.querySelector('button')!.onclick = close
  const presets = Array.from(ui.querySelectorAll<HTMLButtonElement>('.scanBottom button'))
  let dirty = true,
    index = 0
  function view(n: number) {
    index = n
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(n === i)))
    const [x, y, z, a, b, c] = [
      [-350, 0, 170, 1770, 1210, -470],
      [-22, 30, -45, 188, 157, 256],
      [-125, 5, -464, 395, 270, 220],
    ][n]
    orbit.reset()
    orbit.target.set(x, y, z)
    camera.position.set(a, b, c)
    if (!n && camera.aspect < 1.2) camera.position.set(340, 1630, 2650)
    else camera.position.multiplyScalar(Math.max(1, (n ? 0.87 : 1.46) / camera.aspect))
    camera.position.add(orbit.target)
    orbit.update()
    dirty = true
  }
  presets.forEach((button, i) => (button.onclick = () => view(i)))
  orbit.addEventListener('change', () => {
    dirty = true
  })
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    view(index)
  }
  resize()
  window.addEventListener('resize', resize)
  return {
    frame(_dt: number) {
      orbit.update()
      if (dirty) renderer.render(scene, camera)
      dirty = false
    },
    dispose() {
      window.removeEventListener('resize', resize)
      orbit.dispose()
      surface.geometry.dispose()
      surface.material.dispose()
      ui.remove()
    },
  }
}
