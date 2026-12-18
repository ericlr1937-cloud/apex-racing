import * as T from 'three'
import { course, finish } from './race'
import { point } from './track'
import { field, sample } from './replay-timing'
import { apex } from './replay-path'
import { buildGrid } from './replay-cars'
import { illuminateGrid, updateShanghai } from './shanghai'
import { circuitEvening } from './circuit-evening'
import { buildRoad, ramp } from './relay'
import type { SetMaps } from './crosscut-set'

const smooth = T.MathUtils.smoothstep
// Scripted positions for this film, in metres along and across the circuit.
// Use the launch model until the camera starts to overcrank at the wheel.
// The same time map applies to every car, even those behind the camera.
const order = [81,16,63,4,1,44,12,14,23,55,6,22,30,31,87,27,5,18,10,7]
export function blocking(t:number, i:number,end=t>=65.5){
  if(t<15){
    const age = t-5.5
    const clock = Math.max(0,age-.908*ramp(age,6.12,8.49))
    // The timing data assumes a different line and a pit-lane start for
    // the last car. Give it the last slot, then meter each file separately.
    let s = finish+sample(field[Math.min(18,i)],clock*1000).travel-(i===19?8:0)
    if(i>=2){
      const ahead=finish+sample(field[i-2],clock*1000).travel
      const gap=ahead-s
      if(gap<12)s=ahead-(8+Math.max(0,gap-4)**2/16)
    }
    const d = (i%2 ? 1 : -1)*(3.25-1.2*smooth(clock,3.4,7))+.17*Math.sin(i*3.4+clock)*smooth(clock,1,3)
    return {s,d}
  }
  const k = order.indexOf(field[i].number)
  const u=t-(end?65.5:52.5)
  // A second run down the straight at dusk. Hold the leaders in separate
  // lanes until the rear axle has passed the rival's nose.
  const front=end ? 12+65*u : 171+53*u+14*ramp(u,.03,1.27)
      -19*ramp(u,5.38,7.52)-15*ramp(u,9.2,11.9)
  const duel = end ? 4.2-11.6*smooth(u,0,4.9) : 12-21.6*smooth(u,1.13,6.68)
  const slot=front-19.4-8.05*(k-2)
  const spread=1.13-.63*smooth(slot,430,577)
  const gap=k===0?0:k===1?duel:slot-front+spread*Math.sin(.78*u+k*4.1)
  const s=front+gap
  const side=k%2?-1:1
  const racingLine=apex(s-finish)
  const stagger=side*(1.8+.36*Math.sin(k*4.7+u*.68))
  const share=k<2 ? (end?0:smooth(u,6.48,7.64)) : smooth(s,418,605)
  const d=T.MathUtils.lerp(stagger,racingLine+.48*side,share)
  return {s,d}
}

export async function raceUnit(scene:T.Scene,maps:SetMaps,car:T.Group,template:T.Group,data:Uint8Array,twilight:boolean,position:typeof blocking=blocking){
  const show=await buildRoad(scene,maps,'track')
  circuitEvening(scene,twilight)
  const group=new T.Group()
  scene.add(group)
  const {grid,submit}=buildGrid(group,template,data,false,undefined,car,true)
  const samplePoint=(t:number,i:number)=>{
    const {s,d}=position(t,i,twilight)
    return point(s,d)
  }
  function move(t:number){
    illuminateGrid(position!==blocking?0:t<.5||t>=5.5?0:1+Math.floor(t-.5))
    for(const rig of grid){
      const i=rig.c.grid
      const {s,d}=position(t,i)
      if(!Number.isFinite(s+d) || Math.abs(d)>Math.min(course(s).left,course(s).right)-1)
        throw Error('Race line outside asphalt at '+t+' / '+i)
      rig.root.visible=true
      rig.move(s-finish,d,(i+1)%2,samplePoint(t-.155,i),samplePoint(t+.155,i))
    }
  }
  return {grid,move,show(camera:T.PerspectiveCamera,index:number){
    show(camera)
    updateShanghai(camera.position)
    // Keep the hero's silhouette consistent throughout each tracking shot.
    // Other cars share two instanced batches as details fall away.
    submit(camera,grid[index],1.14,index===0,Infinity)
  }}
}
