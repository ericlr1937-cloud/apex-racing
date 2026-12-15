import * as T from 'three'
import { plantCourt, skyline } from './courtyard'
import { reflectedLight } from './reflections'
import { finish930 } from './classic-finish'

let trees: T.Texture, paving: T.Texture
export const inCourt = { value: false }
export const lowBeam = { value: 0 }
export function classicSurface(mesh: T.Mesh, m: T.MeshStandardMaterial) {
  if (['paint', 'glass', '930_chromes', '930_rim'].includes(m.name) || mesh.name === 'Lenses') {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.inCourt = inCourt
      shader.uniforms.treeLine = { value: trees }
      shader.uniforms.paving = { value: paving }
      shader.vertexShader =
        'varying vec3 courtPos;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\ncourtPos=(modelMatrix*vec4(transformed,1.)).xyz;',
        )
      // In the yard, model the sky opening and shaded floor at the
      // reflection ray, so highlights move with the observer.
      const probe = T.ShaderChunk.envmap_physical_pars_fragment.replace(
        'return envMapColor.rgb * envMapIntensity;',
        `if(inCourt) {
           vec3 d=reflectVec;
           vec3 skyDir=normalize(vec3(d.x,d.y*.59,d.z));
           vec3 hdr=textureCubeUV(envMap,envMapRotation * skyDir,roughness*.52).rgb;
           float sun=max(dot(d,normalize(vec3(.62,.046,.783))),0.);
           float warm=pow(sun,22.);
           float edge=smoothstep(-.077,.062,d.y);
           vec2 treeUv=vec2(.5+atan(d.z,d.x)*.159155, .08+d.y*1.48);
           float trees=texture2D(treeLine,treeUv).a*smoothstep(.02,.12,treeUv.y);
           float halo=pow(max(0.,dot(d,normalize(vec3(.61,.02,.79)))),25.);
           vec3 morning=mix(vec3(1.15,1.01,.93),vec3(1.,.69,.35),warm);
           vec3 daylight=mix(hdr,vec3(dot(hdr,vec3(.35,.5,.15))),.68)*morning;
           vec2 hit=courtPos.xz+d.xz*courtPos.y/max(.062,-d.y);
           vec3 pavers=texture2D(paving,vec2(hit.x,-hit.y)/1.12+26.786,2.).rgb;
           vec3 floorLight=vec3(.031,.025,.018)+.07*hdr+.25*pavers;
           vec3 rim=vec3(1.,.32,.049)*(pow(sun,155.)*17.+halo*48.*exp(-abs(d.y-.054)*84.));
           vec3 reflected=mix(floorLight,daylight,edge)+rim*edge;
           return mix(reflected,vec3(.067,.075,.041),trees*.93)*envMapIntensity;
         }
         return envMapColor.rgb * envMapIntensity;`
      )
      shader.fragmentShader =
        'varying vec3 courtPos; uniform bool inCourt; uniform sampler2D treeLine; uniform sampler2D paving;\n' +
        shader.fragmentShader.replace(
          '#include <envmap_physical_pars_fragment>',
          reflectedLight(shader.uniforms, probe)
        )
    }
  }
  if (m.name === 'paint') {
    const paint = m as T.MeshPhysicalMaterial
    paint.clearcoat = 1
    paint.clearcoatRoughness = 0.032
    paint.metalness = 0.63
    paint.roughness = 0.11
    paint.aoMapIntensity = 0.8
  }
  if (m.name === 'glass') {
    m.opacity = 0.72
    m.metalness = 0.82
    m.color.setHex(0x929391)
    m.roughness = 0.048
    m.depthWrite = false
    mesh.renderOrder = 3
  }
  if (m.name === '930_lights') {
    m.depthWrite = false
    m.side = T.DoubleSide
    mesh.renderOrder = 2
    if (mesh.name === 'Tail') {
      m.emissive.setHex(0xff3511)
      m.emissiveMap = m.map
    }
  }
  if (m.name === '930_chromes') {
    m.roughness = 0.43
    m.metalness = 0.96
  }
  if (m.name === '930_tire') {
    m.color.multiplyScalar(0.32)
    m.metalness = 0
    m.roughness = 0.95
  }
  finish930(mesh, m, lowBeam)
}

export function courtyard(maps: T.Texture[], sky: T.Texture, compact: boolean) {
  const scene = new T.Scene() as T.Scene & {
    environmentIntensity: number
    environmentRotation: T.Euler
    backgroundRotation: T.Euler
  }
  trees = skyline()
  paving = maps[3]
  scene.environment = scene.background = sky
  scene.backgroundIntensity = 0.6
  scene.environmentIntensity = 1.67
  scene.environmentRotation.y = scene.backgroundRotation.y = -0.115
  const light = new T.DirectionalLight(0xffba75, 2.36)
  light.position.set(9, 3.3, 3.4)
  light.castShadow = true
  const size = compact ? 1024 : 2048
  light.shadow.mapSize.set(size, size)
  Object.assign(light.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 23 })
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.normalBias = 0.006
  light.shadow.bias = -0.00009
  light.shadow.radius = 3.5
  const bounce = new T.DirectionalLight(0xffecd2, 1.02)
  bounce.position.set(-2, 4, -5)
  scene.add(bounce)
  scene.add(light, light.target, new T.HemisphereLight(0xffeee5, 0x736058, 0.23))
  for (const [i, t] of maps.entries()) {
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 8
    t.colorSpace = i % 3 === 0 ? T.SRGBColorSpace : T.NoColorSpace
    t.needsUpdate = true
  }
  function finish(i: number, color: number, strength: number) {
    return new T.MeshStandardMaterial({
      color,
      map: maps[i],
      normalMap: maps[i + 1],
      normalScale: new T.Vector2(strength, strength),
      roughnessMap: maps[i + 2],
      aoMap: maps[i + 2],
      roughness: 1,
    })
  }
  function surface(width: number, height: number, scale: number, mat: T.Material) {
    const g = new T.PlaneGeometry(width, height)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) * width) / scale, (uv.getY(i) * height) / scale)
    const plane = new T.Mesh(g, mat)
    plane.receiveShadow = true
    return plane
  }
  const stone = finish(3, 0x868390, 1.48)
  stone.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      vec2 uv=vMapUv-26.786;
      float dirt=texture2D(map,uv*.175).r;
      float wear=texture2D(map,uv*.47).g;
      diffuseColor.rgb*=.32+dirt*1.1+wear*1.12;
      diffuseColor.rgb*=1.-.33*smoothstep(1.8,4.6,length(uv));`,
    )
  }
  const ground = surface(60, 60, 1.12, stone)
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)
  const wall = new T.Group()
  wall.rotation.y = 2.23
  wall.translateZ(-5)
  const render = finish(0, 0xfff7ea, 0.79)
  render.onBeforeCompile = (shader) => {
    shader.uniforms.plaster = { value: maps[3] }
    shader.fragmentShader =
      'uniform sampler2D plaster;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
    float value=dot(diffuseColor.rgb,vec3(.4,.47,.13));
    vec3 stone=texture2D(plaster,vMapUv*.254).rgb;
    float cover=smoothstep(.19,.34,stone.r+texture2D(plaster,vMapUv*.695).b*.26+value*.16);
    vec3 lime=vec3(1.,.862,.7)*(.23+.67*stone.r+.34*value);
    vec3 brick=mix(diffuseColor.rgb,vec3(1.12,1.03,.95)*value,.54);
    float shade=smoothstep(.18,.9,abs(vMapUv.x-4.05));
    float flecks=texture2D(plaster,vMapUv*2.11).r;
    lime*=.7+.79*flecks;
    float risingDamp=1.-smoothstep(.0,.48,vMapUv.y+stone.g*.37);
    diffuseColor.rgb=mix(brick,lime,cover)*(.795-.31*shade-.33*risingDamp);`,
      )
  }
  const bricks = surface(36, 9, 4.4, render)
  bricks.position.y = 4.5
  const base = finish(3, 0x93867e, 0.7)
  const plinth = surface(36, 0.51, 3.85, base)
  plinth.position.set(0, 0.255, 0.035)
  wall.add(bricks, plinth)
  function facade(x: number, y: number, z: number, w: number, h: number, depth: number, mat: T.Material) {
    const shape = new T.BoxGeometry(w, h, depth)
    const uv = shape.attributes.uv,
      pos = shape.attributes.position
    for (let i = 0; i < uv.count; i++) {
      const u = i < 8 ? pos.getZ(i) : pos.getX(i)
      const v = i >= 8 && i < 16 ? pos.getZ(i) : pos.getY(i)
      uv.setXY(i, (u + x) / 4.4 + 0.42, (v + y) / 4.4)
    }
    const piece = new T.Mesh(shape, mat)
    piece.castShadow = piece.receiveShadow = true
    piece.position.set(x, y, z)
    wall.add(piece)
  }
  const trim = new T.MeshStandardMaterial({ color: 0x917f69 })
  facade(0, 0.51, 0.064, 34, 0.049, 0.121, trim)
  for (const x of [-8, -4.2, -2.65, 2.67, 7.8]) {
    facade(x, 3.5, 0.05, 0.48, 7, 0.16, render)
    facade(x, 0.26, 0.082, 0.53, 0.52, 0.21, base)
    facade(x, 0.54, 0.093, 0.55, 0.06, 0.22, trim)
  }
  scene.add(wall)
  const rear = wall.clone()
  rear.rotation.y += Math.PI
  rear.position.copy(wall.position).multiplyScalar(-1.45)
  scene.add(rear)
  plantCourt(scene, wall, rear, compact)
  scene.onBeforeRender = (_renderer, _scene, camera) => {
    for (const side of [wall, rear]) side.visible = side.worldToLocal(camera.position.clone()).z > 0
  }
  return scene
}
