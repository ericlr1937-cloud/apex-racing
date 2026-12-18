import * as T from 'three'
import { raceGraphics } from './graphics'
import { roadHelmet } from './racing-helmet'
import { bend, gravel, rallyAxles, rallyGround } from './crosscut-mountain'
import { finish930 } from './classic-finish'

const {sin,atan,cos,hypot} = Math

export function mirror(m:T.MeshStandardMaterial,cube:T.Texture){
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

function rallyLamps(cabin:T.Object3D,cube:T.Texture){
  // The imported housings share black plastic with the bumper. Seat the
  // reflectors on the individual sockets, following the rake of the wings.
  const chrome=new T.MeshStandardMaterial({color:0xb6b9b7,metalness:.81,roughness:.23})
  const bowl=chrome.clone()
  bowl.side=T.DoubleSide
  bowl.emissive.setHex(0x543312)
  const beam=bowl.clone()
  beam.emissive.setHex(0xbc854b)
  const glass=new T.MeshStandardMaterial({color:0xc5d0d4,metalness:.6,roughness:.09,
    transparent:true,opacity:.31,depthWrite:false})
  for(const material of [chrome,bowl,beam,glass])mirror(material,cube)
  const filament=new T.MeshBasicMaterial({color:new T.Color(3,2.1,1.16)})
  const glint=new T.MeshBasicMaterial({color:new T.Color(1.1,.91,.72)})
  const rim=new T.TorusGeometry(.95,.058,8,36)
  const reflector=new T.LatheGeometry([new T.Vector2(0,0),new T.Vector2(.31,.013),
    new T.Vector2(.68,.082),new T.Vector2(.94,.22)],36).rotateX(Math.PI/2)
  const lens=new T.SphereGeometry(1,32,16).scale(.93,.93,.117).translate(0,0,.212)
  const bulb=new T.SphereGeometry(.255,16,10).scale(1,1,.53).translate(0,0,.14)
  const highlight=new T.TorusGeometry(.8,.023,6,22,1.64).rotateZ(.52).translate(0,0,.283)
  const collar=new T.TorusGeometry(.43,.037,6,24).translate(0,0,.067)
  const facing=new T.Vector3(0,0,1)
  for(const q of [-1,1]){
    for(const [x,y,z,r,slope] of [
      [.119,.516,-2.25,.08,0],[.485,.615,-2.062,.05,.17],[.615,.615,-2.039,.051,.17],
      [.729,.609,-2.015,.041,.17],[.589,.437,-2.093,.043,0]
    ]){
      const lamp=new T.Group()
      const aux=x<.2
      lamp.position.set(q*x,y,z)
      lamp.quaternion.setFromUnitVectors(facing,new T.Vector3(q*slope,slope*.53,-1).normalize())
      lamp.scale.setScalar(r)
      const ring=new T.Mesh(rim,chrome)
      ring.position.z=.211
      const face=new T.Mesh(lens,glass)
      face.renderOrder=2
      lamp.add(ring,new T.Mesh(reflector,aux?beam:bowl),new T.Mesh(collar,chrome),
        new T.Mesh(bulb,aux?filament:glint),new T.Mesh(highlight,glint),face)
      cabin.add(lamp)
    }
  }
}

function skidPlate(cabin:T.Object3D){
  const underside=cabin.getObjectByName('LK4_interior') as T.Mesh
  const geo=underside.geometry=underside.geometry.clone()
  const p=geo.getAttribute('position'),normal=geo.getAttribute('normal')
  const n=new T.Vector3()
  // The detached skid plate is one island within the underbody mesh.
  // Keep the mounting lip and fold its trailing end up under the sump.
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getX(i))>.25 || p.getY(i)>.115 || p.getZ(i)>=-1.22 || p.getZ(i)<=-1.86)continue
    p.setY(i,.073+p.getY(i)*.44)
    n.fromBufferAttribute(normal,i)
    n.y/=.44
    n.normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  const sump=new T.Mesh(new T.BoxGeometry(.424,.11,.485),
    new T.MeshStandardMaterial({color:0x201f1d,roughness:.67,metalness:.25}))
  sump.name='Rally sump'
  sump.position.set(0,.134,-1.48)
  sump.castShadow=sump.receiveShadow=true
  cabin.add(sump)
}

export function surface(car:T.Object3D, mountain:boolean, cube:T.Texture, stage=false) {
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
        m.opacity=.53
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
    if(stage){
      skidPlate(cabin)
      rallyLamps(cabin,cube)
    }
    for(const q of [-1,1]){
      if(!stage){
        const lamp=new T.Mesh(new T.CircleGeometry(.065,28),new T.MeshBasicMaterial({color:new T.Color(6,4.9,2.6)}))
        lamp.rotation.y=Math.PI
        lamp.position.set(q*.178,.533,-2.249)
        cabin.add(lamp)
      }
      const colour=stage?new T.Color(1.08,.018,.004):new T.Color(2.4,.041,.008)
      const tail=new T.Mesh(new T.BoxGeometry(.193,.041,.025),new T.MeshBasicMaterial({color:colour}))
      tail.position.set(q*.57,.58,2.167)
      cabin.add(tail)
    }
  }
  const helmet=roadHelmet(mountain)
  helmet.position.set(-.34,mountain?1.07:.993,.04)
  cabin.add(helmet)
}

function contact(scene:T.Scene,mountain:boolean) {
  const road=scene.getObjectByName('road') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const mat=road.material
  const worldToCar=new T.Matrix4()
  const axles=rallyGround(scene)?rallyAxles:mountain ? new T.Vector3(.8,-1.378,1.363):new T.Vector3(.78,-1.25,1.063)
  const prev=mat.onBeforeCompile
  mat.onBeforeCompile=(s,gl)=>{
    prev.call(mat,s,gl)
    s.uniforms.worldToCar={value:worldToCar}
    s.uniforms.axles={value:axles}
    s.vertexShader='uniform mat4 worldToCar; varying vec2 roadHit;\n'+s.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nroadHit=(worldToCar*modelMatrix*vec4(transformed,1.)).xz;')
    s.fragmentShader='uniform vec3 axles; varying vec2 roadHit;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 contactPatch=vec2(abs(roadHit.x)-axles.x,min(abs(roadHit.y-axles.y),abs(roadHit.y-axles.z)))*vec2(3.9,2.8);
      vec2 underbody=abs(roadHit)*vec2(.95,.481);
      outgoingLight *= 1.-.89*exp(-dot(underbody*underbody,underbody*underbody)*.95);
      outgoingLight *= 1.-.98*exp(-dot(contactPatch,contactPatch));
      #include <opaque_fragment>
    `)
  }
  return worldToCar
}

export function rig(scene:T.Scene,car:T.Group,mountain:boolean,cube:T.Texture, lane?:(s:number)=>number) {
  const ground=mountain?rallyGround(scene):undefined
  surface(car,mountain,cube,!!ground)
  scene.add(car)
  const worldToCar=contact(scene,mountain)
  const body=car.getObjectByName('Chassis')!
  const wheels=['FL','FR','RL','RR'].map(name=>{
    const wheel=car.getObjectByName('Wheel_'+name)!
    const pivot=car.getObjectByName('Steer_'+name)!
    if(!wheel || !pivot || !pivot.position.y) throw Error('Missing wheel '+name)
    if(ground){
      // The GLB has oversized tyres, and axles outside the arch centres.
      // Scale the upright so the rotor, caliper and hub inserts stay aligned.
      const radius=.368
      pivot.scale.setScalar(radius/pivot.position.y)
      pivot.position.set(Math.sign(pivot.position.x)*rallyAxles.x,radius,
        pivot.position.z<0?rallyAxles.y:rallyAxles.z)
    }
    return {wheel,pivot,radius:pivot.position.y,base:wheel.quaternion.clone()}
  })
  const x=mountain?bend:lane ?? ((s:number)=>2+.18*sin(s*.05))
  const height=mountain?gravel:()=>0
  const heading=(s:number)=>-atan((x(s+1)-x(s-1))*.5)
  const distances = [0]
  for(let i=1;i<=(ground?2560:2000);i++) {
    const s=i*.125
    distances.push(distances[i-1]+hypot(.125,x(s)-x(s-.125),height(s)-height(s-.125)))
  }
  const axis=new T.Vector3(1,0,0)
  const halfBase=ground?(rallyAxles.z-rallyAxles.y)*.5:1.36
  const point=new T.Vector3()
  return (s:number)=>{
    const yaw=heading(s)
    const dz=halfBase*cos(yaw)
    const span=ground?dz:halfBase
    const turn=heading(s+span)-heading(s-span)
    const pitch=atan((height(s+dz)-height(s-dz))/(2*halfBase))
    const lift=(height(s+dz)+height(s-dz))*.5
    car.position.set(x(s),lift+(mountain?-.002:.001),-s)
    car.rotation.set(pitch,yaw,0,'YXZ')
    car.updateMatrixWorld(true)
    worldToCar.copy(car.matrixWorld).invert()
    const k=Math.floor(s*8)
    const path=T.MathUtils.lerp(distances[k],distances[k+1],s*8-k)
    for(const {wheel,pivot,radius,base} of wheels){
      const front=pivot.position.z<0
      pivot.rotation.y=front?turn:0
      if(ground){
        // Sample both shoulders of the rounded tread and the crown. Even on
        // a grade the contact patch sits below the axle along the road normal.
        let travel=-Infinity
        const a=cos(pivot.rotation.y),b=sin(pivot.rotation.y)
        for(const dx of [-.058,-.028,.028,.058]){
          for(const dz of [-.04,0,.04]){
            const rise=(Math.abs(dx)>.04?.0013:0)+dz*dz/(2*radius)
            point.set(pivot.position.x+dx*a+dz*b,rise,pivot.position.z+dz*a-dx*b)
            point.applyMatrix4(car.matrixWorld)
            travel=Math.max(travel,ground(point.x,-point.z)-point.y)
          }
        }
        // Allow 2.5 mm of tread compliance against the aggregate.
        pivot.position.y=radius+(travel-.0025)/cos(pitch)
      }else{
        const station=s-(pivot.position.z*cos(pitch)+radius*sin(pitch))*cos(yaw)+pivot.position.x*sin(yaw)
        pivot.position.y=(radius+height(station)-lift+pivot.position.z*sin(pitch))/cos(pitch)
      }
      wheel.quaternion.copy(base)
      wheel.rotateOnAxis(axis,-(path+pivot.position.x*(yaw-heading(0)))/radius)
    }
    if(ground){
      // The chassis follows the mean hub plane. Let suspension travel absorb
      // short bumps and roll the sprung mass outwards under cornering load.
      const [fl,fr,rl,rr]=wheels.map(({pivot,radius})=>pivot.position.y-radius)
      body.position.y=.186+.17*(fl+fr+rl+rr)
      body.rotation.x=.16*(rl+rr-fl-fr)/halfBase
      body.rotation.z=.17*(fr+rr-fl-rl)/rallyAxles.x-turn*.27
    }else{
      body.rotation.z=-turn*.54
      body.rotation.x=mountain?.012*sin(.87*s+.6):.002*sin(s*.76)
      body.position.y=mountain?.017*cos(.92*s)+.039:.001
    }
    return {yaw,pitch,turn}
  }
}
