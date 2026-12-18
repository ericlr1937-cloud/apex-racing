import * as T from 'three'
import { quality } from './quality'
import { hasGarage, isClassic, modelId } from './race'
import { wet } from './weather'

// One forward view shared by the clear coat and the wet road, never a six-face capture.
const panorama = { value: null as T.Texture | null }
const basis = { value: new T.Matrix3() }
const enabled = { value: false }
export function reflectedLight(
  uniforms: Record<string, T.IUniform>,
  base = T.ShaderChunk.envmap_physical_pars_fragment,
  road = false
) {
  Object.assign(uniforms, { localView: panorama, localBasis: basis, hasLocal: enabled })
  return (
    `
    uniform sampler2D localView;
    uniform mat3 localBasis;
    uniform bool hasLocal;
    ` +
    base.replace(
      'return envMapColor.rgb * envMapIntensity;',
      `
    vec3 ambient=envMapColor.rgb*envMapIntensity;
    if(hasLocal && ${road ? 'rainLevel>.05' : 'roughness<.32'}){
      vec3 ray=localBasis*reflectVec;
      if(ray.z<-.1){
        vec2 screen=ray.xy/(-ray.z*vec2(2.6,1.3));
        vec2 edge=1.-smoothstep(vec2(.76),vec2(.99),abs(screen));
        vec3 local=texture2D(localView,.5+.5*screen).rgb;
        float blend=edge.x*edge.y*smoothstep(-.05,.015,reflectVec.y);
        return mix(ambient,local*1.12,blend*${road ? '.78*smoothstep(.05,.86,rainLevel)' : '.86'});
      }
    }
    return ambient;`
    )
  )
}

export function reflectionPass(renderer: T.WebGLRenderer, world: T.Scene, sun: T.DirectionalLight) {
  const lens = new T.PerspectiveCamera(2 * T.MathUtils.radToDeg(Math.atan(1.3)), 2, 0.08, 265)
  const target = new T.WebGLRenderTarget(512, 256, { depthBuffer: true })
  const pitch = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 0.145)
  let last = -1
  let lastSky: T.Texture | null = null
  let wasWet = false
  let subject: T.Object3D | undefined
  function reset() {
    last = -1
    subject = undefined
    enabled.value = false
    panorama.value = null
    lastSky = null
  }
  function draw(root: T.Object3D, seconds: number, updateRoad: (c: T.PerspectiveCamera) => void) {
    const painted = isClassic || modelId === 'm4' || modelId === '458'
    if (!hasGarage || quality.level === 'standard' || (!painted && !wet.value)) {
      if (last >= 0) {
        target.dispose()
        reset()
      }
      return
    }
    const wetRoad = !!wet.value
    const frequency = quality.level === 'cinema' ? 20 : 11
    if (
      world.environment === lastSky &&
      root === subject &&
      wasWet === wetRoad &&
      seconds >= last &&
      seconds - last < 1 / frequency
    )
      return
    lastSky = world.environment
    last = seconds
    subject = root
    wasWet = wetRoad
    const pixels = quality.level === 'cinema' ? 320 : 192
    target.setSize(pixels * 2, pixels)
    lens.position
      // The road samples a direction, not a projected planar mirror. Keep
      // the shared lens above grade so nearby traffic is visible in the coat.
      .set(0, 1, -0.64)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    lens.quaternion.copy(root.quaternion).multiply(pitch)
    const visible = root.visible,
      shadow = renderer.shadowMap.autoUpdate
    const previous = renderer.getRenderTarget()
    root.visible = false
    // At cold start and after resizing the shadow atlas a sampler2DShadow
    // cannot use the renderer's ordinary RGBA placeholder. Allocate it once.
    renderer.shadowMap.autoUpdate = shadow && !sun.shadow.map
    enabled.value = false
    panorama.value = null
    try {
      updateRoad(lens)
      renderer.setRenderTarget(target)
      renderer.render(world, lens)
    } finally {
      renderer.setRenderTarget(previous)
      root.visible = visible
      renderer.shadowMap.autoUpdate = shadow
    }
    basis.value.setFromMatrix4(lens.matrixWorldInverse)
    panorama.value = target.texture
    enabled.value = true
  }
  return { draw, reset }
}
