import * as T from 'three'
import { light } from './chasing-light'
import { bend, gravel, mountain, rallyGround } from './crosscut-mountain'
import { type SetMaps } from './crosscut-set'
import { roadster } from './crosswind'
import { aperture } from './relay'
import { elapsed } from './weather'

const { sin, cos, atan, hypot, exp } = Math
const { lerp } = T.MathUtils
const heading = (s:number) => -atan((bend(s + 1) - bend(s - 1)) / 2)
const path = (s:number) => new T.Vector3(bend(s), gravel(s, 0), -s)

// Ease off before either tight bend, recover on the exit. The second car
// reaches the same braking zones later. The gap closes from 39 to ~12 m.
function station(t:number, chasing:boolean){
  const lift = (dt:number) => dt * exp(-.5 * (dt / .85) ** 2)
  return 21 + 15.5*t + .02*t*t + (chasing ? 1.9*t - 39 : 0)
    - (chasing ? 4.1 : 2.35) * (lift(t - (chasing ? 7.67 : 6.2)) + lift(t - (chasing ? 12.8 : 11.7)))
}
const first = (t:number) => station(t, false)
const second = (t:number) => station(t, true)
const speed = (f:(t:number)=>number, t:number) => path(f(t-.01)).distanceTo(path(f(t+.01))) * 50

function runningGear(car:T.Group, ground:NonNullable<ReturnType<typeof rallyGround>>){
  const body = car.getObjectByName('Chassis')!
  const wheels = ['FL','FR','RL','RR'].map(id=>{
    const wheel = car.getObjectByName('Wheel_'+id)!
    const pivot = wheel.parent!
    return {pivot, wheel, radius:pivot.position.y, base:wheel.quaternion.clone()}
  })
  const base = wheels[2].pivot.position.z - wheels[0].pivot.position.z
  const track = Math.abs(wheels[1].pivot.position.x - wheels[0].pivot.position.x)
  const point = new T.Vector3()
  const length = [0]
  for(let i=1;i<=2800;i++)length.push(length[i-1]+path((i-1)/8-60).distanceTo(path(i/8-60)))
  // Conform the stock roadster contact cards to the actual gravel mesh.
  const cards = car.children.filter((o):o is T.Mesh<T.PlaneGeometry> =>
    o instanceof T.Mesh && o.geometry instanceof T.PlaneGeometry)
  for(const card of cards){
    const {width,height} = card.geometry.parameters
    card.geometry.dispose()
    card.geometry = new T.PlaneGeometry(width,height,card.scale.x>.5?8:2,card.scale.x>.5?14:2)
  }
  return (s:number) => {
    const yaw = heading(s), dz = .5 * base * cos(yaw)
    const turn = heading(s+dz)-heading(s-dz)
    const front = gravel(s+dz,.11), rear = gravel(s-dz,.11)
    const pitch = atan((front-rear)/base)
    car.position.set(bend(s), .5*(front+rear), -s)
    car.rotation.set(pitch,yaw,0,'YXZ')
    car.updateMatrixWorld(true)
    const k=(s+60)*8, i=Math.floor(k), distance=lerp(length[i],length[i+1],k-i)
    const offsets = wheels.map(({pivot,wheel,radius,base})=>{
      const {x,z} = pivot.position
      pivot.rotation.y = z<0 ? turn : 0
      let travel = -Infinity
      for(const dx of [-.052,0,.052]){
        for(const dz of [-.042,0,.042]){
          point.set(x+dx,.001*(dx/.052)**2+dz*dz/(2*radius),z+dz).applyMatrix4(car.matrixWorld)
          travel=Math.max(travel,ground(point.x,-point.z)-point.y)
        }
      }
      const offset = (travel-.0025)/cos(pitch)
      pivot.position.y = radius+offset
      wheel.quaternion.copy(base)
      wheel.rotateX(-(distance+x*(yaw-heading(0)))/radius)
      return offset
    })
    const [fl,fr,rl,rr]=offsets
    body.position.y=.009+.16*(fl+fr+rl+rr)
    body.rotation.x=.27*(rl+rr-fl-fr)/base
    body.rotation.z=.27*(fr+rr-fl-rl)/track-.23*turn
    for(const card of cards){
      const p=card.geometry.attributes.position
      for(let j=0;j<p.count;j++){
        point.set(p.getX(j),p.getY(j),0).applyMatrix4(card.matrixWorld)
        p.setZ(j,(ground(point.x,-point.z)-point.y+.006)/cos(pitch))
      }
      p.needsUpdate=true
    }
  }
}

const cuts=[0,66,114,153,201,253,281,336]
const shots=['ridge','bonnet','mirror','climb','mirror','wheel','sweep']
function lens(t:number,camera:T.PerspectiveCamera,yellow:T.Group,blue:T.Group){
  const index=cuts.findIndex((_,i)=>t*24<cuts[i+1])
  const u=(t*24-cuts[index])/(cuts[index+1]-cuts[index])
  const shot=shots[index], a=-yellow.position.z,b=-blue.position.z
  const local=(car:T.Group,x:number,y:number,z:number)=>
    new T.Vector3(x,y,z).applyQuaternion(car.quaternion).add(car.position)
  function aim(eye:T.Vector3,look:T.Vector3,fov:number,roll=0){
    camera.position.copy(eye)
    camera.up.set(0,1,0)
    camera.lookAt(look)
    camera.rotateZ(roll)
    camera.fov=fov
    camera.near=.045
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return {shot,focus:eye.distanceTo(look)}
  }
  if(index===0){
    const eye=new T.Vector3(52-19*u,52-18*u,-a+46-18*u)
    return aim(eye,path(a+9+2*u),35,-.024+.04*u)
  }
  if(index===1){
    return aim(local(yellow,.53-.24*u,1.87,.95),local(yellow,-.14,.9,-5.5),52)
  }
  if(shot==='mirror'){
    // The same hard mount twice. The blue car now occupies the road
    // glimpsed over the driver's shoulder on the first pass.
    const view=aim(local(yellow,1.24,1.07,-1.14),local(yellow,1.06,.96,4.7),29,-.012)
    view.focus=index===2 ? 1.75+2.6*u : 10+5*u
    return view
  }
  if(index===3){
    const eye=path(b+8+1.4*u)
    eye.x+=2.05-1.45*u
    eye.y+=.58+.81*u
    return aim(eye,local(blue,0,.74,-.65),22+.6*u,.014-.016*u)
  }
  if(index===5){
    return aim(local(blue,1.65+.26*u,.38+.105*u,-2.44+.57*u),local(blue,.69,.334,-1.43),37,-.045)
  }
  const s=.5*(a+b)
  const eye=path(s)
  eye.x+=23+12*u
  eye.y+=19+17*u
  eye.z+=16-27*u
  return aim(eye,path(s+1.7),32-.6*u,.042-.07*u)
}

export async function passageRidge(scene:Parameters<typeof light>[1],renderer:T.WebGLRenderer,
    camera:T.PerspectiveCamera,yellow:T.Group,blue:T.Group,maps:SetMaps,sun:T.DirectionalLight,sky:T.Texture){
  const solar=light('alpine',scene,sky,sun)
  const leadDust=mountain(scene,maps,true,true)
  const ground=rallyGround(scene)!
  // Reuse the mountain set's dust stock, with a second, sparser plume.
  const particles=scene.children.filter((o):o is T.Sprite=>o instanceof T.Sprite)
  const trail=particles.filter((_,i)=>i%3!==0).map((source,i)=>{
    const sprite=new T.Sprite(source.material.clone())
    scene.add(sprite)
    return {sprite,side:i%2?1:-1,phase:i*1.618%1}
  })
  function dust(t:number){
    leadDust(t,first)
    for(const p of particles)p.material.opacity*=.47
    for(const {sprite,side,phase} of trail){
      const age=(t+phase*2.3)%2.3
      const station=second(t-age), yaw=heading(station)
      const s=station-1.25*cos(yaw)+.74*side*sin(yaw)+age*2.8
      const x=bend(station)+1.25*sin(yaw)+side*.74*cos(yaw)+age*(.8+side*(.36+phase*1.4))
      const size=.42+age**.74*(2.73+phase)
      sprite.position.set(x,ground(x,s)+.09+age*(.44+.45*phase),-s)
      sprite.scale.set(size,size*.67,1)
      sprite.material.rotation=phase*6.28+age*.42
      sprite.material.opacity=.138*T.MathUtils.smoothstep(age,0,.048)*(1-T.MathUtils.smoothstep(age,.16,2.3))
    }
  }
  const probe=()=>new T.CubeCamera(.1,530,new T.WebGLCubeRenderTarget(128,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}))
  const gold=probe(),steel=probe()
  // Choose the dry finish. The mountain pose below replaces the harbour driver.
  roadster(scene,yellow,gold.renderTarget.texture,true,true)
  roadster(scene,blue,steel.renderTarget.texture,false,true)
  const lead=runningGear(yellow,ground), chase=runningGear(blue,ground)
  function stage(t:number){
    elapsed.value=t
    lead(first(t))
    chase(second(t))
    return lens(t,camera,yellow,blue)
  }
  const take=Array.from({length:336},(_,frame)=>{
    const t=(frame+.5)/24,{shot}=stage(t)
    return {t,shot,a:first(t),b:second(t),da:yellow.position.x,db:blue.position.x,
      v:speed(first,t),w:speed(second,t),camS:-camera.position.z,camX:camera.position.x,camY:camera.position.y}
  })
  const move=(t:number,update:boolean,step:number,count:number)=>{
    const {focus}=stage(t)
    dust(t)
    sun.target.position.lerpVectors(yellow.position,blue.position,.5)
    sun.position.copy(sun.target.position).addScaledVector(solar,92)
    if(update && step===0){
      for(const [car,capture] of [[yellow,gold],[blue,steel]] as const){
        car.visible=false
        capture.position.copy(car.position)
        capture.position.y+=.96
        capture.update(renderer,scene)
        renderer.shadowMap.autoUpdate=false
        car.visible=true
      }
      renderer.shadowMap.autoUpdate=true
    }
    aperture(camera,focus,step,count,Math.min(.019,.006*focus))
  }
  return {move,take}
}
