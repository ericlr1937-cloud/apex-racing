import * as T from 'three'
import { raceGraphics } from './graphics'
import { solid } from './crosscut-set'
import { bend, gravel } from './crosscut-mountain'
import { finish930 } from './classic-finish'

const {sin,atan,cos,hypot} = Math

function mirror(m:T.MeshStandardMaterial,cube:T.Texture){
  m.customProgramCacheKey=()=> 'pass-reflections'
  m.onBeforeCompile=s=>{
    s.uniforms.streetView={value:cube}
    const reflection=T.ShaderChunk.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;',`
      vec3 local=textureLod(streetView,reflectVec,clamp(roughness*13.,.0,6.)).rgb;
      return mix(envMapColor.rgb*envMapIntensity,local,.93*(1.-smoothstep(.18,.53,roughness)));
    `)
    s.fragmentShader='uniform samplerCube streetView;\n'+s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',reflection)
  }
}

function surface(car:T.Object3D, mountain:boolean, cube:T.Texture) {
  const paint=new T.Color(mountain?0xf4dfae:0xd6200f)
  const livery=raceGraphics('leszkikrov',1.0337,2.2487,paint)
  car.traverse(obj=>{
    if(!(obj instanceof T.Mesh)) return
    const m=(obj.material as T.MeshStandardMaterial).clone()
    obj.material=m
    obj.castShadow=!m.transparent
    obj.receiveShadow=true
    if(m.map) m.map.anisotropy=8
    if (['paint','glass','930_rim','930_chromes','Rim'].includes(m.name) || obj.name === 'Lenses') mirror(m,cube)
    switch(m.name){
      case 'paint': {
        m.color.copy(paint)
        m.metalness=mountain?.24:.49
        m.roughness=mountain?.28:.16
        if (m instanceof T.MeshPhysicalMaterial){
          m.clearcoat=mountain?.5:1
          m.clearcoatRoughness=mountain?.157:.055
        }
        if(mountain)livery.add(m,obj.geometry,new Float32Array(obj.geometry.getAttribute('position').array))
        break
      }
      case 'glass':
        m.color.setHex(0x3e5361)
        m.opacity=.78
        m.roughness=.084
        m.metalness=.76
        m.depthWrite=false
        obj.renderOrder=3
        break
      case 'Cabin':
        m.color.multiplyScalar(.31)
        m.roughness=.72
        break
      case '930_tire':
        m.color.multiplyScalar(.66)
        m.metalness=0
        m.roughness=.94
        break
      case '930_rim':
        m.aoMapIntensity=.73
        m.roughness=.43
        m.metalness=.73
        m.color.multiplyScalar(1.63)
        break
      case 'Rubber':
        m.color.setHex(0x39342e)
        m.roughness=.94
        break
      case 'Rim':
        m.color.setHex(0xd6b58a)
        m.metalness=.74
        m.roughness=.21
        break
      case '930_lights':
        obj.renderOrder=2
        m.depthWrite=false
        if(obj.name==='Tail'){
          m.emissive.setHex(0xff1a04)
          m.emissiveMap=m.map
          m.emissiveIntensity=5.4
        }
        break
    }
    if (!mountain) finish930(obj, m)
  })
  if(mountain) livery.setGraphics('flare')
  const cabin=car.getObjectByName('Chassis')!
  if (mountain) {
    // The imported lamp housings have a shared black material. Add lit lenses.
    for(const q of [-1,1]){
      const lamp=new T.Mesh(new T.CircleGeometry(.065,28),new T.MeshBasicMaterial({color:new T.Color(6,4.9,2.6)}))
      lamp.rotation.y=Math.PI
      lamp.position.set(q*.178,.533,-2.249)
      cabin.add(lamp)
      const tail=new T.Mesh(new T.BoxGeometry(.193,.041,.025),new T.MeshBasicMaterial({color:new T.Color(2.4,.041,.008)}))
      tail.position.set(q*.57,.58,2.167)
      cabin.add(tail)
    }
  }
  const helmet=new T.Mesh(new T.SphereGeometry(.153,24,16),solid(0x252422,.38))
  helmet.scale.set(.9,1.1,1.13)
  helmet.position.set(-.34,mountain?1.07:.993,.04)
  const visor=new T.Mesh(new T.SphereGeometry(.157,24,12,Math.PI,.999*Math.PI,1.13,.65),solid(0x141617,.18,.7))
  helmet.add(visor)
  cabin.add(helmet)
}

function contact(scene:T.Scene,mountain:boolean) {
  const road=scene.getObjectByName('road') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const mat=road.material
  const worldToCar=new T.Matrix4()
  const axles=mountain ? new T.Vector3(.8,-1.378,1.363):new T.Vector3(.78,-1.25,1.063)
  const prev=mat.onBeforeCompile
  mat.onBeforeCompile=(s,gl)=>{
    prev.call(mat,s,gl)
    s.uniforms.worldToCar={value:worldToCar}
    s.uniforms.axles={value:axles}
    s.vertexShader='uniform mat4 worldToCar; varying vec2 roadHit;\n'+s.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nroadHit=(worldToCar*modelMatrix*vec4(transformed,1.)).xz;')
    s.fragmentShader='uniform vec3 axles; varying vec2 roadHit;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 contactPatch=vec2(abs(roadHit.x)-axles.x,min(abs(roadHit.y-axles.y),abs(roadHit.y-axles.z)))*vec2(3.9,2.8);
      vec2 p=abs(roadHit)*vec2(.95,.481);
      outgoingLight *= 1.-.89*exp(-dot(p*p,p*p)*.95);
      outgoingLight *= 1.-.98*exp(-dot(contactPatch,contactPatch));
      #include <opaque_fragment>
    `)
  }
  return worldToCar
}

export function rig(scene:T.Scene,car:T.Group,mountain:boolean,cube:T.Texture, lane?:(s:number)=>number) {
  surface(car,mountain,cube)
  scene.add(car)
  const worldToCar=contact(scene,mountain)
  const body=car.getObjectByName('Chassis')!
  const wheels=['FL','FR','RL','RR'].map(name=>{
    const wheel=car.getObjectByName('Wheel_'+name)!
    const pivot=car.getObjectByName('Steer_'+name)!
    if(!wheel || !pivot || !pivot.position.y) throw Error('Missing wheel '+name)
    return {wheel,pivot,radius:pivot.position.y,base:wheel.quaternion.clone()}
  })
  const x=mountain?bend:lane ?? ((s:number)=>2+.18*sin(s*.05))
  const height=mountain?gravel:()=>0
  const heading=(s:number)=>-atan((x(s+1)-x(s-1))*.5)
  const distances = [0]
  for(let i=1;i<=2000;i++) {
    const s=i*.125
    distances.push(distances[i-1]+hypot(.125,x(s)-x(s-.125),height(s)-height(s-.125)))
  }
  const axis=new T.Vector3(1,0,0)
  return (s:number)=>{
    const yaw=heading(s)
    const turn=heading(s+1.36)-heading(s-1.36)
    const dz=1.36*cos(yaw)
    const pitch=atan((height(s+dz)-height(s-dz))/2.72)
    const lift=(height(s+dz)+height(s-dz))*.5
    car.position.set(x(s),lift+(mountain?-.002:.001),-s)
    car.rotation.set(pitch,yaw,0,'YXZ')
    car.updateMatrixWorld(true)
    worldToCar.copy(car.matrixWorld).invert()
    body.rotation.z=-turn*.54
    body.rotation.x=mountain?.012*sin(.87*s+.6):.002*sin(s*.76)
    body.position.y=mountain?.017*cos(.92*s)+.039:.001
    const k=Math.floor(s*8)
    const path=T.MathUtils.lerp(distances[k],distances[k+1],s*8-k)
    for(const {wheel,pivot,radius,base} of wheels){
      const front=pivot.position.z<0
      pivot.rotation.y=front?turn:0
      const station=s-(pivot.position.z*cos(pitch)+radius*sin(pitch))*cos(yaw)+pivot.position.x*sin(yaw)
      pivot.position.y=(radius+height(station)-lift+pivot.position.z*sin(pitch))/cos(pitch)
      wheel.quaternion.copy(base)
      wheel.rotateOnAxis(axis,-(path+pivot.position.x*(yaw-heading(0)))/radius)
    }
    return {yaw,pitch,turn}
  }
}
