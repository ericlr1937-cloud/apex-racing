import * as T from 'three'
import { light } from '../chasing-light'
import { blocking, raceUnit } from '../chasing-light-race'
import { field } from '../replay-timing'
import { gloves } from './gloves'
import { aperture,dolly,stanchion } from '../relay'
import type { SetMaps } from '../crosscut-set'

const smooth=T.MathUtils.smoothstep
const order=[81,16,63,1,12,44,4,14,23,55,6,22,30,31,87,27,5,18,10,7]

// Look out of the chasing car first. It splits the two front cars while
// there is still a full lane between them. The right lane only opens
// after the back of the red car is clear of the silver nose.
function staging(t:number,i:number){
  const f=t*24, k=order.indexOf(field[i].number)
  const pole=blocking(8+t,0)
  if(k<0)throw Error('Unknown race number')
  if(!k)return pole
  if(k===1){
    const over=-23.6+.247*f+4.72*smooth(f,63,107)-3.6*smooth(f,114,151)
    return {s:pole.s+over,d:.06+1.87*smooth(f,76,120)}
  }
  if(k===2)return {s:pole.s-7.9-10.7*smooth(f,2,83),d:3.05-.19*smooth(f,14,81)}
  return {s:pole.s-14.4-8.25*(k-3)-7*smooth(f,4,99),
    d:(k%2?-1:1)*(3.18-1.07*smooth(f,31,124))+.14*Math.sin(t+1.17*k)}
}

export async function start(scene:Parameters<typeof light>[1],camera:T.PerspectiveCamera,car:T.Group,
    maps:SetMaps,sun:T.DirectionalLight,sky:T.Texture,rivals:[T.Group,Uint8Array]){
  const solar=light('grid',scene,sky,sun)
  const unit=await raceUnit(scene,maps,car,...rivals,false,staging)
  const leader=unit.grid[0].root
  const challenger=unit.grid.find(r=>r.c.number===16)!.root
  const push=dolly('pit',leader)
  unit.move(6.25)
  const post=stanchion(leader,true,true)
  scene.add(post)
  camera.layers.enable(1)
  const carSpace=(car:T.Group,x:number,y:number,z:number)=>
    new T.Vector3(x,y,z).applyQuaternion(car.quaternion).add(car.position)
  return (t:number,_update:boolean,step:number,count:number)=>{
    const f=t*24
    unit.move(t)
    post.visible=f>146.64
    let focus=1
    if(f<32){
      const u=f/32
      const eye=carSpace(challenger,1.535+.34*u,1.12-.18*u,-.68+.94*u)
      const target=carSpace(challenger,.008,.762,-.06-.06*u)
      camera.position.copy(eye)
      camera.near=.04
      camera.fov=21.8+2.25*u
      camera.lookAt(target)
      camera.rotateZ(.027-.042*u)
      camera.updateProjectionMatrix()
      focus=eye.distanceTo(target)
    }else if(f<60){
      const u=(f-32)/28
      const eye=carSpace(challenger,.08,1.24,.67)
      const target=carSpace(challenger,-.08,.5,-7.9)
      camera.position.copy(eye)
      camera.fov=62-3*u
      camera.near=.04
      camera.lookAt(target)
      camera.updateProjectionMatrix()
      focus=eye.distanceTo(target)
    }else if(f<111){
      const u=(f-60)/51
      const eye=carSpace(leader,-2.65+1.78*u,2.02-.67*u,10.5-3.3*u)
      const target=carSpace(leader,1.49,.61,-.85-2.14*u)
      camera.position.copy(eye)
      camera.fov=32+10*u
      camera.near=.04
      camera.lookAt(target)
      camera.rotateZ(-.032+.052*u)
      camera.updateProjectionMatrix()
      focus=eye.distanceTo(target)
    }else focus=push(t-2.5,camera)
    aperture(camera,focus,step,count,f<111?.006:.009)
    sun.target.position.copy(f<60?challenger.position:leader.position)
    sun.position.copy(sun.target.position).addScaledVector(solar,94)
    unit.show(camera,f<60?unit.grid.findIndex(r=>r.c.number===16):0)
    if(f<60){
      gloves(challenger)
      const helmet=challenger.getObjectByName('Racing helmet')
      if(helmet){
        helmet.rotation.y=.132*Math.exp(-(((f-12)/7)**2))+.012*Math.sin(.56*f)
        helmet.rotation.z=.011*Math.sin(.87*f)
      }
    }
  }
}
