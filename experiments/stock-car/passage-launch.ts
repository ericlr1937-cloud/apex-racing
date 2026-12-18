import * as T from 'three'
import { roadster } from './crosswind'
import { batch,solid,type SetMaps } from './crosscut-set'
import { aperture } from './relay'
import { lookback } from './flying-lap-lookback'
import type { PassageSample } from './passage-street'

const ease=T.MathUtils.smoothstep
const axis=(s:number,x:number,h:number)=>new T.Vector3(x,h,-s)

function hangar(scene:T.Scene,maps:SetMaps,renderer:T.WebGLRenderer){
  const grey=batch(scene,new T.BoxGeometry(),solid(0x787f84,.86,.02,maps.wall))
  const rail=batch(scene,new T.BoxGeometry(),solid(0x3c434a,.34,.67))
  const led=batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(6,7.3,8.5)}),false)
  const sodium=batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(7.8,2.68,.77)}),false)
  const paint=batch(scene,new T.BoxGeometry(),solid(0x958668,.61,.04),false)
  for(let i=-5;i<7;i++){
    const z=-4.5*i
    grey.add(0,6.9,z,18,.32,4.46)
    rail.add(0,6.45,z,18,.58,.21)
    for(const side of [-1,1]){
      const x=side*8
      grey.add(x,3.42,z,.35,6.84,4.48)
      grey.add(x*.923,3.36,z-.67,.66,6.72,.59)
      rail.add(x*.807,3.25,z,.084,6.5,.07)
      rail.add(x*.88,1.36,z,.11,.21,4.5)
      for(const y of [5.94,6.14])rail.add(x*.55,y,z,.125,.12,4.5)
      rail.add(x*.42,5.99,z,.28,.15,4.5)
      led.add(x*.42,5.89,z,.185,.054,4.32)
      sodium.add(x*.872,1.79,z,.048,.074,4.38)
      paint.add(5.42*side,.002,z,.073,.004,4.5)
      if(i%2===0)led.add(6.32*side,3.98,z,.057,4.11,.136)
    }
  }
  for(let i=-15;i<=15;i++)rail.add(i*.54,3.4,24,.523,6.8,.13)
  for(const b of [grey,rail,led,paint,sodium])b.commit()
  // The pass beyond the portal has three ridges at different depths.
  const ridge=new T.PlaneGeometry(330,68,132,1)
  for(let layer=0;layer<3;layer++){
    const g=ridge.clone(),p=g.getAttribute('position')
    for(let i=0;i<=132;i++){
      const x=p.getX(i)+17*layer
      p.setY(i,3+layer*7+Math.abs(x)*.17+3.3*Math.sin(x*.15)+1.7*Math.sin(x*.49)+.8*Math.sin(x*1.4))
    }
    const horizon=new T.Mesh(g,new T.MeshBasicMaterial({color:0x807461}))
    horizon.position.z=-93-43*layer
    scene.add(horizon)
  }
  // Sanded concrete with a blurred, perspective-correct reflection.
  const target=new T.WebGLRenderTarget(960,540,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const transform=new T.Matrix4()
  const ground=maps.grit.clone()
  ground.repeat.set(3,18)
  const normalMap=maps.normal.clone()
  normalMap.repeat.copy(ground.repeat)
  const m=new T.MeshStandardMaterial({map:ground,normalMap,color:0x898d95,roughness:.51,metalness:.09,
    normalScale:new T.Vector2(.25,.25)})
  m.onBeforeCompile=shader=>{
    shader.uniforms.plate={value:target.texture}
    shader.uniforms.bounce={value:transform}
    shader.vertexShader='uniform mat4 bounce; varying vec4 floorUV;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nfloorUV=bounce*modelMatrix*vec4(position,1.);')
    shader.fragmentShader='uniform sampler2D plate; varying vec4 floorUV;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 coord=.5+.5*floorUV.xy/floorUV.w;
      float grit=texture2D(map,vMapUv).r;
      vec2 delta=(texture2D(normalMap,vNormalMapUv).xy-.5)*.038;
      vec3 top=textureLod(plate,coord+delta,3.1+2.*grit).rgb;
      outgoingLight+=top*(.034+.104*pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.));
      #include <opaque_fragment>`)
  }
  const floor=new T.Mesh(new T.PlaneGeometry(21,130).rotateX(-Math.PI/2),m)
  floor.receiveShadow=true
  floor.position.z=-32
  scene.add(floor)
  const reflect=new T.PerspectiveCamera()
  return (camera:T.PerspectiveCamera)=>{
    reflect.copy(camera)
    reflect.position.y*=-1
    const direction=camera.getWorldDirection(new T.Vector3())
    direction.y*=-1
    reflect.up.set(0,1,0)
    reflect.lookAt(direction.add(reflect.position))
    reflect.updateMatrixWorld()
    transform.multiplyMatrices(reflect.projectionMatrix,reflect.matrixWorldInverse)
    floor.visible=false
    renderer.setRenderTarget(target)
    renderer.render(scene,reflect)
    floor.visible=true
  }
}

function start(t:number,acc:number,limit:number){
  const u=Math.max(t,0),v=Math.min(u*acc,limit)
  return {s:v*(u-.5*v/acc),v}
}

export function launch(scene:T.Scene & {environmentIntensity:number},renderer:T.WebGLRenderer,
    camera:T.PerspectiveCamera,yellow:T.Group,blue:T.Group,maps:SetMaps,sun:T.DirectionalLight){
  const reflect=hangar(scene,maps,renderer)
  scene.background=new T.Color(2.08,1.76,1.38)
  scene.environmentIntensity=.13
  scene.fog=new T.FogExp2(0xe2d4b9,.0083)
  for(const lamp of scene.children)if(lamp instanceof T.Light)lamp.intensity*=.27
  sun.color.setHex(0xe9f4ff)
  sun.intensity=2.1
  sun.position.set(-2,5,-34)
  Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25})
  sun.shadow.camera.updateProjectionMatrix()
  const key=(x:number,y:number,z:number,power:number,color:number)=>{
    const lamp=new T.PointLight(color,power,13,2)
    lamp.position.set(x,y,z)
    scene.add(lamp)
    return lamp
  }
  key(3.28,5.44,-1.47,77,0xcee2fa)
  key(-3.3,5.42,6.54,84,0xd3e3ff)
  key(5.33,2.1,8,31,0xff6b2e)
  const red=key(1.47,.53,2.64,0,0xff1201)
  const white=key(-1.47,.61,5.05,0,0xccddff)
  const probe=()=>new T.CubeCamera(.05,160,new T.WebGLCubeRenderTarget(384,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}))
  const gold=probe(),steel=probe()
  const lead=roadster(scene,yellow,gold.renderTarget.texture,true,false,false)
  const follow=roadster(scene,blue,steel.renderTarget.texture,false,false,false)
  const driver=lookback(yellow,blue,gold.renderTarget.texture)
  function bulbs(car:T.Group,match:RegExp){
    const lamps=new Map<T.MeshStandardMaterial,number>()
    car.traverse(o=>{
      if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&match.test(o.material.name))
        lamps.set(o.material,o.material.emissiveIntensity)
    })
    return (gain:number)=>{for(const [lamp,v] of lamps)lamp.emissiveIntensity=v*gain}
  }
  const tail=bulbs(yellow,/Tail|runningY|highbeam/i)
  const head=bulbs(blue,/runningY|highbeam|taillight_top/i)
  const aim=(eye:T.Vector3,look:T.Vector3,fov:number,roll=0)=>{
    camera.position.copy(eye)
    camera.up.set(0,1,0)
    camera.lookAt(look)
    camera.rotateZ(roll)
    camera.fov=fov
    camera.near=.02
    camera.updateProjectionMatrix()
    return eye.distanceTo(look)
  }
  const layout=(t:number)=>{
    const n=Math.floor(t*24)
    const A=start(t-5.35,4.2,16),B=start(t-7.9,5.1,18)
    const a=A.s,b=B.s-8,da=1.47,db=-1.47
    const amber=ease(t,.43,.48),ice=ease(t,2.17,2.25)
    lead(a,da)
    follow(b,db)
    driver.pose(ease(t,5.2,6.6)*.8)
    tail(amber*1.68)
    head(ice*1.78)
    red.intensity=amber*4
    red.position.z=2.62-a
    white.intensity=ice*7.6
    white.position.z=-b-3.1
    const shot=n<45?'lampA':n<82?'lampB':n<126?'bay':n<156?'helmet':n<204?'wheel':'door'
    let focus=0
    if(shot==='lampA'){
      focus=aim(axis(a-2.84-.52*t,da+1.47-.41*t,.83+.066*t),axis(a-1.99,da+.636,.735),24.4,-.04)
    }else if(shot==='lampB'){
      const u=(t*24-45)/37
      focus=aim(axis(b+3.15+.25*u,db-1.69+1.35*u,.46+.18*u),axis(b+2,db-.71,.622),24,.017)
    }else if(shot==='bay'){
      const u=(t*24-82)/44
      focus=aim(axis(4.55-u*1.42,-5.6,5.62),axis(-3.6,-.16,.57),46,.03-.05*u)
    }else if(shot==='helmet'){
      focus=aim(axis(a+.39,da-1.58,1.04+.055*(t-5.25)),axis(a-.08,da-.35,1.03),20,-.033)-.077
    }else if(shot==='wheel'){
      focus=aim(axis(-6.76,-3.6,.23),axis(-6.64,db-.88,.36),33,.024)
    }else{
      focus=aim(axis(-3.88,-3.96,.65),axis(7,.14,1.21),38,-.011)
    }
    const sample:PassageSample={t,shot,a,b,da,db,v:A.v,w:B.v,camS:-camera.position.z,camX:camera.position.x,camY:camera.position.y}
    return {focus,sample}
  }
  const take=Array.from({length:274},(_,i)=>layout((i+.5)/24).sample)
  const move=(t:number,_update:boolean,step:number,count:number)=>{
    const {focus}=layout(t)
    aperture(camera,focus,step,count,Math.min(.016,.009*focus))
    if(step===0){
      for(const [car,eye] of [[yellow,gold],[blue,steel]] as const){
        car.visible=false
        eye.position.copy(car.position)
        eye.position.y+=.77
        eye.update(renderer,scene)
        renderer.shadowMap.autoUpdate=false
        car.visible=true
      }
    }
    renderer.shadowMap.autoUpdate=false
    reflect(camera)
    renderer.shadowMap.autoUpdate=true
  }
  return {take,move}
}
