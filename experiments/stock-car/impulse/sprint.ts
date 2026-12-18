import * as T from 'three'
import { light } from '../chasing-light'
import { gallery } from '../light-gallery'
import { harbour } from './harbour'
import { riveGauche } from '../rive-gauche'
import { roadster, squall } from '../crosswind'
import { fitFormulaHelmet, removeBakedHelmet } from '../racing-helmet'
import { preparePortrait } from '../mclaren'
import { aperture, chassisShadow } from '../relay'
import { contactWater } from './wet'
import { street } from './street.js'
import { rng, type SetMaps } from '../crosscut-set'
import type { Masonry } from '../relay-alley'

type World = Parameters<typeof light>[1]
type XYZ = [number,number,number]
const {sin,cos,PI,exp}=Math
const smooth=T.MathUtils.smoothstep

// The rain street has real parked cars at +/-3.58 m. Run the same two lines
// through every angle. Neither car crosses the other's swept volume.
function run(t:number, wet:boolean){
  const s=wet?6+15.6*t+.193*t*t:16+27*t+.44*t*t
  const catchAt=wet?4.53:2.19
  const lead=(t-catchAt)*(wet?3.7+.38*t:4.7+.54*t)
  const centre=wet?-.12:.05
  const shift=wet?.9*smooth(t,6.16,8.26):.76*smooth(t,3.79,5)
  return {s,other:s-lead,speed:wet?15.6+.386*t:27+.88*t,
    x:centre-(wet?1.08:1.52)+shift, lane:wet?1.136:1.41}
}

// Damp leaves at the edge of the racing line. Each lifts after the near
// rear tyre, with a short upward impulse, then falls back onto the stones.
function scatter(scene:T.Scene) {
  const seed=rng(651)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-.56, .24,.08,-.14, .18,.11,.29, 0,0,.53, -.23,.1,.12, -.24,.06,-.19, 0,-.015,.01
  ],3))
  geo.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6])
  geo.computeVertexNormals()
  const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.37}),135)
  mesh.frustumCulled=false
  const leaves=Array.from({length:mesh.count},(_,i)=>{
    const z=70+108*seed(),size=.07+.068*seed()
    const start=(Math.sqrt(243.36+.772*(z+1.78-6))-15.6)/.386
    mesh.setColorAt(i,new T.Color().setHSL(.049+.099*seed(),.46+.33*seed(),.135+.15*seed()))
    return {x:-2.34-.24*seed(),z,size,start,spin:23*seed()-12,phase:seed()*6.28,kick:.6+2.7*seed()}
  })
  scene.add(mesh)
  const point=new T.Object3D()
  return (t:number)=>{
    leaves.forEach(({x,z,size,start,spin,phase,kick},i)=>{
      const a=T.MathUtils.clamp(t-start,0,2*kick/9.81)
      const height=Math.max(0,kick*a-4.905*a*a)
      point.position.set(x-.37*a+.35*height*sin(phase+9*a),.014+height,-z-1.45*(1-exp(-5*a)))
      point.rotation.set(height*spin,phase+a*spin,1.72*sin(9*a)*height)
      point.scale.setScalar(size)
      point.updateMatrix()
      mesh.setMatrixAt(i,point.matrix)
    })
    mesh.instanceMatrix.needsUpdate=true
  }
}

function cube(){
  return new T.CubeCamera(.1,470,new T.WebGLCubeRenderTarget(384,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  }))
}

export async function sprint(scene:World,renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,
  car:T.Group,partner:T.Group,maps:SetMaps,stone:Masonry,sun:T.DirectionalLight,sky:T.Texture,
  parked:T.Group[],wet:boolean){
  const solar=light(wet?'rain31':'coast31',scene,sky,sun)
  const puddle=wet?await riveGauche(scene,renderer,maps,stone,parked):undefined
  if(!wet){gallery(scene,maps);harbour(scene,maps)}
  const roll=preparePortrait(car,[])
  const pilot=car.getObjectByName('Driver')!
  removeBakedHelmet(pilot)
  fitFormulaHelmet(pilot,81,[0xff7205,0x101216,0x292d32,0x16181c],false)
  const head=pilot.getObjectByName('Racing helmet')!
  const shade=chassisShadow(car)
  if(wet){
    shade.renderOrder=-4
    shade.material.opacity=.64
  }
  scene.add(car)
  const wetTyres=wet?contactWater(car):undefined
  const leaves=wet?scatter(scene):undefined
  const spectators=wet?street(scene):undefined
  const probe=cube(),hero=cube()
  const drive=roadster(scene,partner,probe.renderTarget.texture,!wet)
  const rain=wet?squall(scene,partner):undefined
  // Pair the existing carbon and rubber shaders with an environment capture.
  const materials=new Set<T.MeshStandardMaterial>()
  car.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const m=o.material
    if(!(m instanceof T.MeshStandardMaterial)||materials.has(m)||m.name.endsWith('_tire'))return
    materials.add(m)
    const before=m.onBeforeCompile, key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'-passing-light'
    m.onBeforeCompile=function(shader,r){
      before.call(this,shader,r)
      shader.uniforms.localCube={value:hero.renderTarget.texture}
      const local=T.ShaderChunk.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;',
        'return mix(envMapColor.rgb * envMapIntensity,textureLod(localCube,reflectVec,clamp(11.*roughness,0.,7.)).rgb,.88*(1.-smoothstep(.16,.52,roughness)));')
      shader.fragmentShader='uniform samplerCube localCube;\n'+shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',local)
    }
  })
  sun.shadow.normalBias=.006
  const side=wet?198/24:0
  const curb=run(side,wet).s
  return (t:number,update:boolean,step:number,count:number)=>{
    const f=24*t,{s,other,x,lane,speed}=run(t,wet)
    let focus=1, radius=.009
    const steering=(run(t+.01,wet).x-run(t-.01,wet).x)/(.02*speed)
    car.position.set(x,.005+.002*sin(3*s),-s)
    car.rotation.y=-steering
    car.rotation.z=.002*sin(1.68*s)+.019*steering
    roll(-.18*steering+.0016*sin(s*.41),s,0)
    const glance=wet?4.48:2.24
    head.rotation.y=-.245*exp(-((t-glance)**2)/.24)+.014*sin(2.2*t)
    head.rotation.x=.008*sin(s*1.4)+.023*sin(t*2.62)
    head.rotation.z=.012*sin(1.12*t)+.031*sin(t*3.6)*exp(-((t-glance)**2))
    drive(other,lane)
    wetTyres?.(t,s,speed)
    leaves?.(t)
    spectators?.(t,x,s)
    rain?.(t,other)
    const view=(eye:XYZ,target:XYZ,fov:number,bank=0,stop=.009)=>{
      camera.position.set(...eye)
      camera.near=.04
      camera.lookAt(...target)
      camera.rotateZ(bank)
      camera.fov=fov
      camera.updateProjectionMatrix()
      focus=camera.position.distanceTo(new T.Vector3(...target))
      radius=stop
    }
    if(!wet){
      if(f<0){
        const u=1+f/48
        view([x+.14+.55*u,1.291-.28*u,-s+1.05],[lane-.36,.85,-other-.62],46-17*u,.01-.039*u,.006)
      }else if(f<36){
        const u=f/36
        view([lane-1.146,1.015-.28*u,-other-.69],[x+.27,.61, -s-1.15+.28*u],32+14*u,-.03,.013)
      }else if(f<72){
        const u=(f-36)/36
        view([x-1.53-.62*u,1.14+.24*u,-s-.69+1.45*u],[x+.16,.8,-s+.055],31+.8*u,.024-.042*u,.011)
      }else{
        const u=(f-72)/48
        view([x+.51+2.05*u,.96+.59*u,-s+6.94+1.41*u],[x,.83,-s-.88],34-2*u,-.018,.013)
      }
    }else if(f<48){
      const u=f/48
      view([x+.89-.59*u,2.41-1.17*u,-s+7.52-3.38*u],[x+.84,.84,-s-2.1],40+5*u,.014,.008)
    }else if(f<84){
      const u=(f-48)/36
      view([x-1.155-.13*u,.342-.182*u,-s+3.137-.38*u],[x-.888,.327-.175*u,-s+1.69+.14*u],35+8*u,-.031+.044*u,.0034)
    }else if(f<132){
      const u=(f-84)/48
      view([lane-1.136,.8+.23*u,-other+.79],[x,.71,-s-.41],46+16*sin(PI*u),.028-.042*u,.008)
    }else if(f<156){
      const u=(f-132)/28
      view([3.13-3.93*u,10.2+5.21*u,-s+.5+7*u],[.08,.33,-s+3.94],45,-.17+.31*u,.012)
    }else{
      if(f<187){
        const u=(f-156)/31
        view([5.119-.093*u,1.709+.107*u,-150.69+.272*u],[4.783-.572*u,1.585,-146.35],29+2.4*u,-.013,.009)
        focus=1.44+8.4*smooth(u,.22,.76)
      }else{
        const u=(f-168)/60, drift=smooth(u,.58,1)
        view([4.12,1.024,-curb],[x,.57,-s-.42+10.7*drift],19+30*sin(PI*u)**4,.022-.047*u,.01)
      }
    }
    aperture(camera,focus,step,count,radius)
    sun.target.position.copy(car.position)
    sun.position.copy(car.position).addScaledVector(solar,89)
    renderer.shadowMap.autoUpdate=update
    if(update){

      // During wet captures, exclude both reflective subjects from the cube pass.
      if(wet)partner.visible=false
      const capture=(object:T.Group,probe:T.CubeCamera)=>{
        object.visible=false
        probe.position.copy(object.position)
        probe.position.y+=.78
        probe.update(renderer,scene)

        object.visible=true
      }
      capture(car,hero)
      if(wet)car.visible=false
      capture(partner,probe)
      car.visible=true
      renderer.shadowMap.autoUpdate=false
      renderer.shadowMap.needsUpdate=true
    }
    puddle?.(camera)

  }
}
