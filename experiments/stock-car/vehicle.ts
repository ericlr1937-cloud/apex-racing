import * as T from 'three'
import { stamp } from './track'
import { clamp, course, isClassic, isGT, halfWidth, halfLength, modelId, type State, type Hit } from './race'
import { classicSurface, lowBeam } from './classic'
import { spiderDriver } from './driver'
import { wet, elapsed } from './weather'
import { wetClearcoat } from './wet-finish'
import { quality } from './quality'
import { fitDetails, surface } from './details'
import { fitDistanceDetails } from './gt-details'
import { raceGraphics } from './graphics'
import { setCarPose, setRoadPose } from './pose'

// Quality can change in the pit without reloading the current model.
const paintWater = { get value() { return quality.level === 'standard' ? 0 : wet.value } }

const shadowMap = stamp(128, 256, (g) => {
  g.filter = 'blur(11px)'
  g.fillStyle = '#000'
  g.fillRect(20, 21, 88, 214)
})
const blur = stamp(128, 128, (g) => {
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 61)
  grad.addColorStop(0, '#fff')
  grad.addColorStop(0.17, '#ffffffaf')
  grad.addColorStop(0.4, '#ffffff2f')
  grad.addColorStop(1, '#ffffff00')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
})
export const colors = isClassic
  ? [0x0b291c, 0xffefcb, 0x18456a, 0x99241a]
  : [0xff470c, 0xf8f7ef, 0x0069ea, 0xc6ef09]

// The shared shadow shader can otherwise re-upload the outgoing car's
// last colour map even after disposal. Opaque silhouettes need only depth.
const opaqueShadow: T.Mesh['onBeforeShadow'] = (_renderer, _scene, _camera, _geo, fifth, sixth) => {
  // r184 passes the depth material sixth. The older Three typings put it fifth.
  const material: unknown = fifth instanceof T.MeshDepthMaterial ? fifth : sixth
  if (material instanceof T.MeshDepthMaterial && !material.alphaTest) material.map = null
}

export function vehicle(source: T.Group, design?: T.Texture, baseColor = colors[0]) {
  const root = source.clone(true)
  const chassis = root.getObjectByName('Chassis')!
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((name) => {
    const wheel = root.getObjectByName('Wheel_' + name)!
    return {
      wheel,
      pivot: root.getObjectByName('Steer_' + name)!,
      start: wheel.quaternion.clone(),
      axis: new T.Vector3(1, 0, 0),
    }
  })
  const pigment = new T.Color(baseColor)
  const graphics = raceGraphics(modelId, halfWidth, halfLength, pigment)
  const hasOpenRims = ['veneno', 'wrx', 'ford', 'focus', 'leszkikrov'].includes(modelId)
  const rear: T.MeshStandardMaterial[] = []
  const panels: { geo: T.BufferGeometry; initial: Float32Array; normals: Float32Array }[] = []
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mat = (o.material as T.MeshStandardMaterial).clone()
    o.material = mat
    o.castShadow = !mat.transparent
    o.receiveShadow = true
    if (o.castShadow && !mat.alphaTest) o.onBeforeShadow = opaqueShadow
    if (mat.map) mat.map.anisotropy = 8
    if (isGT) surface(o, mat)
    else classicSurface(o, mat)
    if (mat.name === 'paint' && mat instanceof T.MeshPhysicalMaterial)
      wetClearcoat(mat, paintWater)
    if (!isGT && !isClassic) {
      // The remeshed cars lack baked occlusion. Attenuate the unoccluded
      // sky inside the cabin and behind the spokes, leaving direct light.
      const shade = hasOpenRims
        ? ({ Cabin: 0.08, Rotor: 0.038, Hardware: 0.16, Rim: 0.32 } as Record<string, number>)[mat.name]
        : undefined
      if (shade !== undefined) {
        mat.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <aomap_fragment>',
            `#include <aomap_fragment>
             reflectedLight.indirectDiffuse *= ${shade};
             reflectedLight.indirectSpecular *= ${shade};`
          )
        }
        mat.customProgramCacheKey = () => 'occlusion-' + shade
        if (mat.name === 'Rotor') mat.color.multiplyScalar(0.32)
      }
      if (mat.name === 'Rubber') {
        mat.envMapIntensity = 0.21
        mat.roughness = 0.86
        if (mat instanceof T.MeshPhysicalMaterial) mat.specularIntensity = 0.35
      }
      if (mat.name === 'paint' && modelId === 'h1') {
        mat.roughness = 0.43
        mat.metalness = 0.35
        mat.envMapIntensity = 0.37
        if (mat instanceof T.MeshPhysicalMaterial) mat.clearcoat = 0.21
      }
    }
    if (mat.name === 'Livery' || mat.name === 'paint' || (isClassic && mat.name === '930_plastics')) {
      if (design) {
        design.anisotropy = 8
        design.flipY = false
        design.colorSpace = T.SRGBColorSpace
        mat.map = design
      }
      const geo = (o.geometry = o.geometry.clone())
      const initial = new Float32Array(geo.attributes.position.array)
      panels.push({ geo, initial, normals: new Float32Array(geo.attributes.normal.array) })
      const scratches = new T.BufferAttribute(new Float32Array(initial.length).fill(1), 3)
      geo.setAttribute('color', scratches)
      mat.vertexColors = true
      if (mat.name === 'paint') mat.color = pigment
      if (mat.name === 'Livery')
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.pigment = { value: pigment }
          shader.fragmentShader =
            'uniform vec3 pigment;\n' +
            shader.fragmentShader.replace(
              '#include <map_fragment>',
              '#include <map_fragment>\nfloat ink=smoothstep(.22,.68,diffuseColor.r-diffuseColor.g); diffuseColor.rgb=mix(diffuseColor.rgb,pigment*diffuseColor.r,ink);'
            )
        }
      if (mat.name === 'paint' || mat.name === 'Livery') graphics.add(mat, geo, initial)
    }
    if (mat.name === 'Tail' || o.name === 'Tail') rear.push(mat)
    if (mat.name === 'Glass' || mat.name === 'Lens') {
      mat.depthWrite = false
      mat.side = T.FrontSide
      o.renderOrder = 2
    }
  })
  if (isGT) fitDetails(chassis, wheels)
  const driver=modelId==='458'?spiderDriver():undefined
  if(driver)chassis.add(driver)
  const classic = isClassic
  const span = halfWidth, axle = wheels[2].pivot.position.z
  let spray: T.Points<T.BufferGeometry,T.ShaderMaterial> | undefined
  function ao(w: number, len: number, x: number, z: number, tex: T.Texture, opacity: number) {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, len),
      new T.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity,
        color: 0x030408,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    )
    m.position.set(x, isClassic ? 0.006 : 0.016, z)
    m.rotation.x = -Math.PI / 2
    m.renderOrder = 1
    root.add(m)
    return m
  }
  if (!isGT) ao(halfWidth * 3.06, halfLength * 2.31, 0, 0, shadowMap, 0.95)
  else ao(3.22, 5.83, 0, -0.17, shadowMap, 0.92)
  const contactShadows = wheels.map(({ pivot }) =>
    ao(1.19, 1.48, pivot.position.x, pivot.position.z, blur, 0.99)
  )
  function classicLOD() {
    const disc = new T.CylinderGeometry(0.222, 0.222, 0.205, 16).rotateZ(Math.PI / 2)
    const metal = new T.MeshStandardMaterial({ color: 0x484440, metalness: 0.74, roughness: 0.39 })
    const pairs = wheels.map(({ wheel }) => {
      const rim = wheel.getObjectByName(wheel.name.replace('Wheel_', 'Rim_'))!
      const low = new T.Mesh(disc, metal)
      wheel.add(low)
      return { rim, low }
    })
    return (eye: T.Vector3) => {
      const near = eye.distanceToSquared(root.position) < 38 * 38
      for (const m of contactShadows) m.visible = near
      for (const { rim, low } of pairs) {
        rim.visible = near
        low.visible = !near
      }
    }
  }
  const updateLOD = isClassic
    ? classicLOD()
    : isGT
      ? fitDistanceDetails(root, chassis, wheels, contactShadows)
      : (eye: T.Vector3) => {
          const near = eye.distanceToSquared(root.position) < 38 * 38
          for (const m of contactShadows) m.visible = near
        }
  const lamps: T.Sprite[] = []
  if (isGT || classic)
    for (const side of [-1, 1]) {
      const halo = new T.Sprite(
        new T.SpriteMaterial({
          map: blur,
          color: 0xffda8c,
          transparent: true,
          opacity: 0.57,
          blending: T.AdditiveBlending,
          depthWrite: false,
        })
      )
      halo.position.set(side * 0.51, 0.556, -2.187)
      halo.scale.set(0.48, 0.22, 1)
      if(classic){
        halo.position.set(side*.649,.642,-1.934)
        halo.scale.set(.76,.46,1)
      }
      halo.renderOrder = 3
      chassis.add(halo)
      lamps.push(halo)
    }
  function pose(c: State, camera: T.Camera, aligned = false) {
    if(driver)driver.visible = c.v > 0.05
    if(wet.value && c.v > 3 && !spray){
      const p = new Float32Array(960*3)
      let seed=176
      for(let i=0;i<p.length;i++) p[i]=(seed=seed*16807%2147483647)/2147483647
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.BufferAttribute(p,3))
      spray=new T.Points(geo,new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{clock:elapsed,moisture:wet,spread:{value:span-.14},offset:{value:axle},speed:{value:0}},
        vertexShader:`
          uniform float clock,moisture,spread,offset,speed;
          varying float alpha;
          void main(){
            float t=fract(position.x+clock*(2.38+position.z*.65));
            float side=mod(float(gl_VertexID),2.)*2.-1.;
            vec3 local=vec3(spread*side+(position.y-.5)*(.18+1.12*t),
               .08+(.3+position.z*1.3)*t*(1.-.54*t),
               offset+.22+t*speed*(.155+position.y*.045));
            vec4 eye=modelViewMatrix*vec4(local,1.);
            gl_Position=projectionMatrix*eye;
            gl_PointSize=clamp((.27+t*1.28)*1000./max(.2,-eye.z),1.,240.);
            alpha=.016*(1.-t)*smoothstep(3.,28.,speed)*smoothstep(.2,1.6,-eye.z)*smoothstep(.05,.8,moisture);
          }`,
        fragmentShader:`
          varying float alpha;
          void main(){
            float a=1.-smoothstep(.02,.5,length(gl_PointCoord-.5));
            gl_FragColor=vec4(.52,.57,.64,a*alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      }))
      spray.frustumCulled=false
      spray.renderOrder=5
      root.add(spray)
    }
    if(spray){
      spray.visible=!!wet.value && c.v>3
      spray.material.uniforms.speed.value=c.v
    }
    if (aligned) setRoadPose(root, c)
    else setCarPose(root, c)
    chassis.rotation.z = c.roll
    chassis.rotation.x = c.pitch
    for (const { wheel, pivot, start, axis } of wheels) {
      if (pivot.name.includes('_F')) pivot.rotation.y = -c.steer
      wheel.quaternion.setFromAxisAngle(axis, c.spin).multiply(start)
    }
    for (const m of rear) m.emissiveIntensity = c.braking ? 3 : 0.38 + lowBeam.value*.76
    lightFacing(camera)
  }
  function lightFacing(camera:T.Camera) {
    if(!lamps.length)return
    const dot = camera.position
      .clone()
      .sub(root.position)
      .normalize()
      .dot(new T.Vector3(0, 0, -1).applyQuaternion(root.quaternion))
    for (const lamp of lamps) lamp.material.opacity = (classic?lowBeam.value*.48:.66)*clamp(dot, 0, 1) ** 2
  }
  function repair() {
    for (const { geo, initial, normals } of panels) {
      geo.attributes.position.array.set(initial)
      geo.attributes.color.array.fill(1)
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true
      geo.attributes.normal.array.set(normals)
      geo.attributes.normal.needsUpdate = true
    }
  }
  function dent(hit: Hit) {
    const p = new T.Vector3(hit.side * (halfWidth - 0.05), 0.54, hit.end)
    const force = clamp(hit.force * 0.034, 0.034, 0.255)
    for (const { geo, initial } of panels) {
      const pos = geo.attributes.position
      for (let j = 0; j < pos.count; j++) {
        const x = initial[3 * j],
          y = initial[3 * j + 1],
          z = initial[3 * j + 2]
        const dist = Math.hypot(x - p.x, (y - p.y) * 1.16, (z - p.z) * 0.73)
        const falloff = clamp(1 - dist / 0.79, 0, 1)
        if (falloff === 0) continue
        const fold = Math.cos(z * 39 + y * 32 + x * 14)
        const amount = force * falloff * falloff * (1 + 0.38 * fold)
        const side = hit.side
        pos.setXYZ(
          j,
          clamp(pos.getX(j) - amount * side, x - 0.275, x + 0.275),
          clamp(pos.getY(j) + amount * fold * 0.38, y - 0.096, y + 0.096),
          clamp(pos.getZ(j) - amount * hit.end * 0.33, z - 0.26, z + 0.26)
        )
        const scuff = 1 - 0.83 * falloff
        geo.attributes.color.setXYZ(j, scuff, scuff, scuff)
      }
      pos.needsUpdate = geo.attributes.color.needsUpdate = true
      geo.computeVertexNormals()
    }
    return root.localToWorld(p)
  }
  return { root, chassis, pigment, pose, lightFacing, repair, dent, updateLOD, setGraphics: graphics.setGraphics }
}

export function sparks(scene: T.Scene) {
  const buffer = new T.BufferGeometry()
  const count = 134
  const data = new T.BufferAttribute(new Float32Array(count * 6), 3)
  buffer.setAttribute('position', data)
  const colors = new Float32Array(count * 6)
  for (let i = 0; i < count; i++) colors.set([1, 0.94, 0.27, 1, 0.12, 0.004], i * 6)
  buffer.setAttribute('color', new T.BufferAttribute(colors, 3))
  const lines = new T.LineSegments(
    buffer,
    new T.LineBasicMaterial({
      vertexColors: true,
      blending: T.AdditiveBlending,
      transparent: true,
      toneMapped: false,
    })
  )
  lines.frustumCulled = false
  scene.add(lines)
  const particles = Array.from({ length: count }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    life: 0,
  }))
  function burst(pos: T.Vector3, state: State) {
    const angle = course(state.s).heading
    particles.forEach(({ p, v }, i) => {
      const n = Math.sin(i * 24.137)
      p.copy(pos)
      v.set(
        n * 2.8,
        Math.abs(Math.sin(i * 41.2)) * 6 - 0.55,
        -state.v * (0.36 + 0.59 * Math.cos(i * 14) ** 2)
      )
      v.applyAxisAngle(new T.Vector3(0, 1, 0), angle)
      particles[i].life = 0.13 + 0.45 * (n * n)
    })
  }
  function step(dt: number) {
    let n = 0
    for (const spark of particles) {
      if ((spark.life -= dt) <= 0) continue
      const { p, v } = spark
      v.y -= 17 * dt
      p.addScaledVector(v, dt)
      data.setXYZ(n++, p.x, p.y, p.z)
      data.setXYZ(n++, p.x - 0.008 * v.x, p.y - 0.008 * v.y, p.z - 0.008 * v.z)
    }
    data.needsUpdate = true
    buffer.setDrawRange(0, n)
    lines.visible = n > 0
  }
  step(0)
  return { burst, step }
}
