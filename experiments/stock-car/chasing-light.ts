import * as T from 'three'
import reel from './chasing-light.json'
import tour from './grand-tour.json'
import wind from './crosswind.json'
import { roadster, squall } from './crosswind'
import { elapsed } from './weather'
import { batch, solid, type SetMaps } from './crosscut-set'
import { evening } from './sunset'
import { aperture, buildRoad, chassisShadow, distance, dolly, rallyInsert, ramp, stanchion } from './relay'
import { alley, type Masonry } from './relay-alley'
import { rig, surface } from './crosscut-rig'
import { gravel, mountain, rallyAxles } from './crosscut-mountain'
import { raceUnit } from './chasing-light-race'
import { point } from './track'
import { course, finish, setChassis, turbo, car as state } from './race'
import { setRoadPose } from './pose'
import { gallery } from './light-gallery'
import { riveGauche } from './rive-gauche'
import { alpineExpress, expressNose } from './alpine-express'

export const sequence={...reel,...tour,...wind}
type Chapter=keyof typeof sequence
type World=T.Scene & {environmentIntensity:number,environmentRotation:T.Euler,backgroundRotation:T.Euler}
type XYZ=[number,number,number]
export function isChasingLight(name:string|null):name is Chapter {
  return !!name && Object.hasOwn(sequence,name)
}
const smooth=T.MathUtils.smoothstep
const signature=typeof location!=='undefined'&&new URLSearchParams(location.search).get('signature')==='1'

// Incoming key, negative fill and aerial perspective vary between locations.
// The disc stays at one world-space bearing for the duration of a take.
export function light(name:Chapter,scene:World,sky:T.Texture,sun:T.DirectionalLight,skyPitch?:number,skyYaw?:number){
  const [pitch,yaw,ambient,key,haze,density,size]={
    grid:     [.18,2.41,.41,4.37,0xf4c596,.00255,34],
    shophouse:[.066,2.22,.18,4.23,0xffc485,.0094,18],
    gallery:  [.104,3.28,.25,5.4,0xf4c799,.0041,28],
    coast31:  [.104,3.28,.27,5.4,0xf4c799,.0041,28],
    sprint31: [.078,2.91,.37,4.42,0xedba94,.00295,36],
    rain31:   [.014,2.37,.48,.78,0x889fb6,.0096,34],
    bay:      [.071,2.91,.34,4.62,0xf2b781,.00246,33],
    paris:    [.221,2.367,.288,4.55,0xf3cba3,.0051,33],
    arches:   [.062,2.234,.157,4.3,0xffbb84,.0088,18],
    ascent:   [.22,2.88,.31,4.18,0xdab18a,.00317,30],
    alpine:   [.22,2.88,.32,4.18,0xe8bf96,.00317,47],
    crest:    [.12,2.435,.265,4.27,0xe3b992,.00358,22],
    divide:   [.12,2.435,.265,4.27,0xe3b992,.00358,22],
    flare:    [-.018,2.25,.46,4.4,0xedbf95,.0021,25],
    apex:     [.04,2.25,.46,4.4,0xf1c7a3,.00257,42],
    lights:   [-.164,2.29,.235,1.81,0x777e98,.00384,44]
  }[name]
  scene.backgroundRotation.set(skyPitch??pitch,skyYaw??yaw,0)
  scene.environmentRotation.copy(scene.backgroundRotation)
  scene.environmentIntensity=ambient
  scene.fog=new T.FogExp2(haze,density)
  sun.intensity=key
  sun.color.setHex(name==='lights'?0xb8ccff:name==='gallery'||name==='paris'?0xffc374:0xffad65)
  Object.assign(sun.shadow.camera,{left:-size,right:size,top:size,bottom:-size,near:.24,far:205})
  sun.shadow.camera.updateProjectionMatrix()
  if(name==='rain31'){
    sun.color.setHex(0xc9e3ff)
    scene.backgroundIntensity=.59
    scene.traverse(o=>{
      if(o instanceof T.HemisphereLight){
        o.color.setHex(0xd0e5ff)
        o.groundColor.setHex(0x958781)
        o.intensity=.64
      }else if(o instanceof T.DirectionalLight&&o!==sun){
        o.color.setHex(0xffdeb2)
        o.intensity=.32
      }
    })
    return new T.Vector3(.36,.88,.23).normalize()
  }
  if(name==='lights'){
    scene.traverse(o=>{
      if(o instanceof T.HemisphereLight){
        o.color.setHex(0x8db6ff)
        o.groundColor.setHex(0x665868)
        o.intensity=.62
      }else if(o instanceof T.DirectionalLight && o!==sun){
        o.color.setHex(0x98c9ff)
        o.intensity=.32
      }
    })
    const keyLight=new T.DirectionalLight(0xffe1b0,1.58)
    keyLight.position.set(1,1.65,.29)
    scene.add(keyLight)
  }
  return evening(scene,sky,scene.backgroundRotation)
}

function frame(camera:T.PerspectiveCamera,subject:T.Group){
  const world=(v:XYZ)=>new T.Vector3(...v).applyQuaternion(subject.quaternion).add(subject.position)
  const aim=(eye:T.Vector3,look:T.Vector3,fov:number,roll=0)=>{
    camera.position.copy(eye)
    camera.up.set(0,1,0)
    camera.lookAt(look)
    camera.rotateZ(roll)
    camera.fov=fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return camera.position.distanceTo(look)
  }
  const mounted=(eye:XYZ,look:XYZ,fov:number,roll=0)=>aim(world(eye),world(look),fov,roll)
  const rail=(eye:XYZ,look:XYZ,fov:number,roll=0)=>{
    const toPoint=([x,y,z]:XYZ)=>point(finish-z,x,y)
    return aim(toPoint(eye),toPoint(look),fov,roll)
  }
  const follow=(eye:T.Vector3,look:XYZ,fov:number,roll=0)=>aim(eye,world(look),fov,roll)
  return {mounted,rail,follow,world,aim}
}

function cut(name:Chapter,t:number){
  const {cuts,end}=sequence[name]
  const shot=cuts.findIndex((_,i)=>t*24<(cuts[i+1]??end))
  const u=(t*24-cuts[shot])/((cuts[shot+1]??end)-cuts[shot])
  return {shot,u,v:.66*u+.34*u*u*(3-2*u)}
}

async function race(name:Chapter, scene:World,maps:SetMaps,car:T.Group,template:T.Group,data:Uint8Array,
  camera:T.PerspectiveCamera,solar:T.Vector3){
  const unit=await raceUnit(scene,maps,car,template,data,name==='lights')
  const leader=unit.grid[0].root
  const challenger=unit.grid.findIndex(r=>r.c.number===16)
  const entry=dolly('pit',leader)
  const escape=dolly('flyby',leader,solar)
  let post:T.Group|undefined
  if(name==='grid'){
    unit.move(14.25)
    post=stanchion(leader,true,true)
    scene.add(post)
    camera.layers.enable(1)
  }
  return (t:number)=>{
    const {shot,v}=cut(name,t)
    unit.move(t)
    const index=name==='grid' && shot===4?2:name==='apex' && shot===3?challenger:0
    const root=unit.grid[index].root
    const {mounted,rail,follow}=frame(camera,root)
    if(post)post.visible=t>14.11
    const angle=()=>{
      if(name==='grid'){
        if(signature&&t*24>=54&&t*24<108){
          const q=(t*24-54)/54
          const drop=smooth(q,.21,.84)
          return mounted([-1.27-.16*q,1.24-.424*drop,-.21-.39*q],[0,.799-.081*drop,.009],
            16.6+3*q,-.043+.057*q)
        }
        if(shot===0) return rail([21-22*v,68-42*v,159-106*v],[-2,.6,38-29*v],39-3*v,.065*(1-v))
        if(shot===1) return mounted([-1.76+.43*v,1.1+.07*v,-1.29+.79*v],[0,.754,-.1],25)
        if(shot===2) return rail([.11,3.68-.19*v,38-2.6*v],[0,2.94-.55*v,0],18.91)
        if(shot===3) return mounted([2.63+2.81*v,1.41-.87*v,-16+7.6*v],[2.4-1.92*v,.53,2.4-3*v],29)
        if(shot===4) return mounted([.11,1.24,.67],[.02,.46,-7.4],63)
        return entry(t-10.5,camera)
      }
      if(name==='flare') return escape(t-37.5,camera)
      if(name==='apex'){
        if(signature&&shot===3)return mounted([1.64-.54*v,.91+.09*v,-.44-.34*v],[.017,.751,-.031],18.8,-.023*v)
        if(shot===0) return follow(point(676,-11.4,2.6+1.62*v),[.7,.77,15-7*v],10+9*v)
        if(shot===1) return mounted([-2.6+.56*v,1.07+.34*v,-7.2-1.8*v],[-.68,.58,1.2],34)
        if(shot===2) return follow(point(720,44+22*v,56-14*v),[0,.23,16],38,-.076+.043*v)
        return mounted([2.13-.79*v,1.17-.14*v,-1.74+1.11*v],[.03,.78,-.03],25-.83*v,-.016*v)
      }
      if(shot===0) return mounted([-4.34-2.75*v,1.24-.87*v,-10.8+5.41*v],[-1.09,.49,.86],31,.016)
      return rail([6.82+2.4*v,4.6+39*v,-60+2.4*v],[0,.6,-98-191*v],33+13*v,-.036*v)
    }
    return {root,focus:angle(),reflect:()=>unit.show(camera,index)}
  }
}

// In the city the Porsche travels on the actual boulevard spline. Use the
// same rolling circumference and steering pivots as on the wet paving.
export async function quay(scene:World,maps:SetMaps,car:T.Group,cube:T.Texture,rival?:T.Group,passCube?:T.Texture){
  setChassis(turbo)
  const show=await buildRoad(scene,maps,'harbour')
  // Mooring fingers in the foreground make the speed of the shoreline
  // legible from above. The outer fairway stays clear of the harbour wheel.
  const deck=batch(scene,new T.BoxGeometry(),solid(0xffffff,.58,.18))
  const poles=batch(scene,new T.CylinderGeometry(.5,.5,1,10),solid(0xffffff,.43,.46))
  const hull=batch(scene,new T.SphereGeometry(.5,22,9),solid(0xffffff,.36,.28))
  const brass=0xa58b6b, white=0xe8e6db, glass=0x364958
  for(const [z,n] of [[-93,2],[-164,3],[-237,2],[-288,3]]){
    deck.add(-32,-.67,z,17,.56,3.78,brass)
    deck.add(-40,-.68,z,2.35,.46,n*9+6,brass)
    for(let j=0;j<=n;j++){
      const p=z+9*(j-n/2)
      deck.add(-33.6,-.75,p,11.9,.39,1,0x716254)
      for(const x of [-39.4,-28]){
        poles.add(x,-.51,p,.32,2.44,.32,glass)
        poles.add(x,.68,p,.33,.17,.33,white)
      }
      if(j===n||z===-164&&j===1)continue
      const c=p+4.5
      hull.add(-33,-.93,c,11.01,2.39,3.83,j%2?white:0x385066)
      hull.add(-33,-.59,c,10.69,2.27,3.77,white)
      deck.add(-34.2,.47,c,4.6,1.07,2.78,glass)
      deck.add(-34.25,1.06,c,4.85,.177,2.93,white)
      if(scene.userData.impulseMarina&&j===0){
        deck.add(-34,1.35,c,3.31,.73,2.12,glass)
        deck.add(-34,1.76,c,3.76,.13,2.39,white)
      }
      poles.add(-33.18,2.03,c,.111,3.11,.111,white)
      deck.add(-33.18,2.82,c,.28,.22,1.43,white)
    }
  }
  for(const b of [deck,poles,hull])b.commit()
  if(rival){
    const first=roadster(scene,car,cube,true,true)
    const pass=roadster(scene,rival,passCube!,false,true)
    return {show,pair:(a:number,b:number,da=-1.61,db=1.61)=>{ first(a,da); pass(b,db) },drive:(s:number)=>{
      first(s,-1.61)
      pass(s+.132*(s-310),1.61)
    }}
  }
  const carState=state(0,0,0)
  surface(car,false,cube)
  const shadow=chassisShadow(car)
  shadow.scale.set(.85,.77,1)
  scene.add(car)
  const wheels=['FL','FR','RL','RR'].map(side=>{
    const wheel=car.getObjectByName('Wheel_'+side)!
    return {wheel,pose:wheel.quaternion.clone(),pivot:car.getObjectByName('Steer_'+side)!}
  })
  function drive(s:number){
    carState.s=s
    carState.d=-1.02
    setRoadPose(car,carState)
    for(const {wheel,pose,pivot} of wheels){
      wheel.quaternion.copy(pose)
      wheel.rotateX(-s/turbo.radius)
      if(pivot.position.z<0)pivot.rotation.y=Math.atan(2.31/course(s).bendRadius)
    }
  }
  return {show,drive}
}

// Both takes use the same distance curve. Their local clocks overlap so
// the second unit can retain its original lens and solar-transition timings.
export function stageDistance(t:number){
  return 3+14.4*(t-36)-5.17*ramp(t,38.58,40.98)+5.78*ramp(t,42.17,44.55)
    -5*ramp(t,44,46)+7*ramp(t,52,54)-3*ramp(t,56.79,57.38)
}

// A vibration-isolated reference for the film lenses only. Sample the same
// axle stations as the chassis at each shutter time, including after a seek.
function rallyMount(mount:T.Group,car:T.Group){
  const base=rallyAxles.z-rallyAxles.y
  const yaw=car.rotation.y,ds=.5*base*Math.cos(yaw),s=-car.position.z
  const front=gravel(s+ds,.08),rear=gravel(s-ds,.08)
  mount.position.copy(car.position)
  mount.position.y+=.5*(front+rear-gravel(s+ds)-gravel(s-ds))
  mount.rotation.set(Math.atan2(front-rear,base),yaw,0,'YXZ')
}

async function roads(name:Chapter,scene:World,renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,car:T.Group,
  maps:SetMaps,masonry:Masonry[],solar:T.Vector3,parked?:T.Group[]){
  const hill=sequence[name].location==='mountain'
  const optical=name==='rain31'||name==='coast31'
  const target=new T.WebGLCubeRenderTarget(optical?512:256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const probe=new T.CubeCamera(.1,499,target)
  const rival=name==='sprint31'?parked![0]:undefined
  const passProbe=rival?new T.CubeCamera(.1,499,new T.WebGLCubeRenderTarget(256,
    {type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})):undefined
  const bay=name==='bay'||rival?await quay(scene,maps,car,target.texture,rival,passProbe?.renderTarget.texture):undefined
  const fog=hill?mountain(scene,maps,true,true):undefined
  const train=signature&&name==='alpine'?alpineExpress(scene,maps):undefined
  if(name==='gallery'||name==='coast31')gallery(scene,maps)
  const puddles=name==='paris'||name==='rain31'?await riveGauche(scene,renderer,maps,masonry[1],parked!)
    :sequence[name].location==='alley'?await alley(scene,renderer,car,maps,masonry,true):undefined
  const drive=bay?.drive??(name==='coast31'||name==='rain31'?roadster(scene,car,target.texture,name==='coast31')
    :rig(scene,car,hill,target.texture,s=>.18*Math.sin(.083*(s-15))))
  const rain=name==='rain31'?squall(scene,car):undefined
  if(hill)rallyInsert(car)
  const street=dolly('arcade',car)
  const mount=hill?new T.Group():car
  const pass=dolly('ridge',mount,solar)
  const travel=(t:number)=>{
    if(name==='shophouse')return distance(t-10.5,'arcade')
    if(name==='gallery'||name==='coast31')return 29+25*(t-20.5)+1.37*(t-20.5)**2
    if(name==='bay'||name==='sprint31')return 175+30*(t-24.5)+.8*(t-24.5)**2
    // Match both the position and velocity of the M4 in sprint.run(0,true).
    if(car.userData.approach)return 22.761+(t-4.5)*(13.6214+.208*(t-4.5))
    if(name==='paris'||name==='rain31')return 11+11.75*t+.16*t*t
    if(name==='alpine'||name==='crest')return stageDistance(t+(name==='crest'?5:0))
    if(name==='arches')return distance(t-25.5,'arcade')+48
    if(name==='ascent')return 3+14.4*(t-36)-5.17*ramp(t,38.58,40.98)+5.78*ramp(t,42.17,44.55)
    return 18+18.2*(t-37.5-10.5)+3.3*ramp(t-37.5,10.63,11.86)-4.3*ramp(t-37.5,14.29,14.88)
  }
  let post:T.Group|undefined
  if(name==='shophouse'){
    drive(travel(14.25))
    post=stanchion(car,false,true)
    scene.add(post)
    camera.layers.enable(1)
  }
  const {mounted,follow,aim,world}=frame(camera,mount)
  const challenger=rival?frame(camera,rival):undefined
  const angle=(t:number)=>{
    const {shot,v}=cut(name,t)
    if(name==='shophouse'){
      if(shot===0)return street(t-10.5,camera)
      if(shot===1)return mounted([-.91-v*.83,.22+.12*v,-6.9+2.2*v],[-.21,.52,-.68],31)
      return mounted([1.62-.5*v,.72-.21*v,-3.28+.59*v],[.53,.636,-1.92],28.2)
    }
    if(name==='coast31'){
      if(shot===0){
        const dolly=.14*v+.86*v*v
        return mounted([.935+3.245*dolly,.656+.274*dolly,-2.445+1.395*dolly],
          [.68-.46*dolly,.613,-1.845+1.685*dolly],19+18*v,-.03)
      }
      return mounted([2.94-2*v,.47+1.79*v,4.31+4.86*v],[.18,.67,.57-1.86*v],37+5*v)
    }
    if(name==='sprint31'){
      if(shot===0)return follow(point(150+42*v,-57+11*v,36-11*v),[.1,.24,7-3*v],36-6*v,-.037)
      if(shot===1)return follow(point(270,-12.05,1.66),[1.36,.67,1.85-1.47*v+6*smooth(v,.76,1)],23+10*Math.sin(Math.PI*v)**4,.023-.045*v)
      if(shot===2)return mounted([1.04,.83-.34*v,.93-1.75*v],[3.2,.62,1.26-5.99*v],51,-.046)
      return challenger!.mounted([-4.2+3.24*v,3.95-2.43*v,9.87-2.44*v],[-.65+.72*v,1.35+.13*v,.13-1.08*v],39-5*v)
    }
    if(name==='rain31'){
      if(shot===0)return mounted([-.96+1.72*v,1.52+1.89*v,7.43+4.24*v],[.07,1.48+.34*v,-.95-1.97*v],34-3*v)
      if(shot===1){
        const reach=1-(1-v)**2
        return mounted([1.77-.49*reach,.52-.228*v,2.68-1.52*reach],
          [.825,.392-.038*v,1.3+.103*v],31-6*v,.016-.039*v)
      }
      if(shot===2)return mounted([-2.64+1.19*v,.97-.65*v,-9.7+4.32*v],[.16,.66,-.52],31.3+.8*v)
      if(shot===3)return mounted([5.57-2.99*v,11.5+3*v,-2.02+6.15*v],[0,.21,-1.73],39,-.13+.14*v)
      return follow(new T.Vector3(4.85,1.48,-157),[.09,.64,-.61+1.03*v+6.3*smooth(v,.74,1)],
        27+22.4*Math.sin(Math.PI*v)**6,.022-.046*v)
    }
    if(name==='gallery'){
      if(shot===0)return mounted([1.12+2.6*v,.51+.18*v,-2.69+2.28*v],[.53-.34*v,.636,-1.92+1.52*v],28.2+9*v)
      return mounted([2.73-1.95*v,.36+1.36*v,4.23+4.86*v],[.18,.67,.57-1.86*v],37+5*v)
    }
    if(name==='bay'){
      if(shot===0)return mounted([2.86+1.92*v,1.08-.71*v,8.4-3.48*v],[.01,1.54-.9*v,-1.6+2.06*v],49-11*v)
      if(shot===1)return follow(new T.Vector3(-56+16*v,39-13*v,-208-38*v),[0,.13,-5+7*v],35-5*v,-.044)
      return mounted([-4.89+2.06*v,.46+.41*v,-4.36-4.32*v],[-.2,.7,-.6],31.4+4.3*v)
    }
    if(name==='arches'){
      if(shot===0)return mounted([-1.79+.67*v,.83-.39*v,-8.22+3.82*v],[-.16,.78,-.59],36-3*v)
      return street(t-25.5,camera)
    }
    if(name==='paris'){
      if(signature&&shot===0)return mounted([.15-.63*v,2.16-.85*v,13.6-6.4*v],[0,1.73+.56*v,-2.1],24.6+7*v,-.009*(1-v))
      if(shot===0)return mounted([-1.41+1.23*v,1.23+1.37*v,7.41+2.78*v],[.07,1.66-.12*v,-.95-1.24*v],34-3*v,-.013*(1-v))
      if(shot===1)return mounted([2.04-.55*v,.45+.41*v,3.13-.89*v],[.66,.59,1.61-.96*v],35)
      if(shot===2)return mounted([-2.31+.76*v,1.06-.67*v,-9.32+4.29*v],[.21,.79,-.37],30+.8*v)
      if(shot===3)return mounted([5.23-2.73*v,10.8+3*v,-1.96+6.15*v],[0,.21,-1.73],39,-.13+.14*v)
      return follow(new T.Vector3(4.22,.93-.45*v,-148-6.65*v),[.09,.64,-.61+1.03*v],
        30+11.4*Math.sin(Math.PI*v),.022-.046*v)
    }
    if(name==='ascent'||name==='alpine'){
      if(train && t>=43.5 && t<50.5){
        const nose=expressNose(t)
        const p=(t-43.5)/2
        // Pull ahead until the cab lines up with the first visible arch
        // in the wide. Both shots stay on this side of the tracks.
        if(t<45.5)return aim(nose.clone().add(new T.Vector3(15,3-2*p,34-5*p)),
          nose.add(new T.Vector3(-8+12.55*smooth(p,0,1),-1,-2+3*p)),21.5,-.022)
        if(t<47.5){
          const q=(t-45.5)/2
          return aim(new T.Vector3(19-9*q,16-6*q,-79-9*q),new T.Vector3(-6,13-1.41*q,-137),34.5,.015-.03*q)
        }
        if(t<48.63)return aim(new T.Vector3(-4,52,-136-6*(t-47.5)),
          new T.Vector3(-4,8,-141-6*(t-47.5)),36,.27)
        const q=(t-48.63)/1.87
        return aim(new T.Vector3(1-4*q,7+12*q,-191-15*q),world([0,9.2,6]),37+11*q,.013)
      }
      if(shot===0)return pass(t-25.5,camera)
      if(shot===1)return mounted([2.88+.39*v,.62-.06*v,3.5-2.57*v],[.65,.52,1.32-.96*v],30.6)
      if(shot===2)return mounted([1.82-3.03*v,1.62-.74*v,-11.41+4.1*v],[.09,.89,-.12],28,-.022)
      if(name==='alpine'&&shot===3){
        const rise=.36*v+.64*v*v*(3-2*v)
        const eye=mount.position.clone().add(new T.Vector3(8+48*rise,5.4+43*rise,
          12+39*v-16*v*v+9*Math.sin(v*Math.PI)))
        return follow(eye,[0,1.02+1.67*v,-2.35-6.1*v],34+6*rise,-.043*Math.sin(Math.PI*v))
      }
      if(name==='alpine')return mounted([.31-.82*v,2.28+.27*v,1.39],[0,1.23,-8.6],54)
      if(shot===3)return follow(new T.Vector3(33-10*v,27-12*v,-110-19*v),[0,.8,.14],28,.045-.063*v)
      return mounted([.72-.85*v,2.13+.53*v,1.27],[0,1.15,-8],53)
    }
    if(shot===0)return mounted([2.88-.32*v,.48+.21*v,-5.68-.64*v],[.2,.8,-.67],31)
    return pass(t-37.5,camera)
  }
  function reflect(update:boolean){
    bay?.show(camera)
    if(update){
      car.visible=false
      probe.position.copy(car.position)
      probe.position.y+=.94
      if(name==='rain31'&&camera.position.distanceTo(car.position)<3.6){
        probe.position.set(.845,.51,1.27).add(car.position)
      }
      renderer.shadowMap.autoUpdate=!sunReady
      probe.update(renderer,scene)
      sunReady=true
      car.visible=true
      // Each car renders into a separate target. The other car can remain
      // in the capture without sampling the target currently being written.
      if(rival&&passProbe){
        rival.visible=false
        passProbe.position.copy(rival.position)
        passProbe.position.y+=.96
        renderer.shadowMap.autoUpdate=false
        passProbe.update(renderer,scene)
        rival.visible=true
      }
    }
    renderer.shadowMap.autoUpdate=false
    puddles?.(camera)
    renderer.shadowMap.autoUpdate=true
  }
  let sunReady=false
  return (t:number)=>{
    if(name==='sprint31')elapsed.value=t
    drive(travel(t))
    if(car.userData.approach)car.position.x=1.136*smooth(t,0,3.85)
    train?.(t)
    if(hill)rallyMount(mount,car)
    rain?.(t,travel(t))
    if(car.userData.approach)for(const p of car.children)if(p instanceof T.Sprite)p.material.opacity*=1.59
    fog?.(t,travel)
    if(post)post.visible=t<14.39
    return {root:car,focus:angle(t),reflect}
  }
}

export async function chasingLight(name:Chapter,scene:World,renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,
  car:T.Group,maps:SetMaps,masonry:Masonry[],sun:T.DirectionalLight,sky:T.Texture,rivals?:[T.Group,Uint8Array],parked?:T.Group[]){
  const solar=light(name,scene,sky,sun)
  const place=rivals?await race(name,scene,maps,car,rivals[0],rivals[1],camera,solar)
    :await roads(name,scene,renderer,camera,car,maps,masonry,solar,parked)
  return (t:number,update:boolean,step:number,count:number)=>{
    const {root,focus,reflect}=place(t)
    if(!Number.isFinite(focus)||focus<.1)throw Error('Bad focal distance at '+t)
    aperture(camera,focus-1.16*smooth(focus,2.8,7),step,count)
    sun.target.position.copy(root.position)
    sun.position.copy(root.position).addScaledVector(solar,92)
    reflect(update)
  }
}
