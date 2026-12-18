import * as T from 'three'
import {buildGrid} from '../replay-cars'
import {finish} from '../race'
import {gloves} from './gloves'
import {wakeMist} from '../wake-mist'
import {chassisShadow} from '../relay'
import {crossing} from './embankment'

// Keep the same driver, number, tyres and livery between the circuit
// and the waterfront. Only his detailed car is attached to the street.
export function rival(scene:T.Scene,assets:[T.Group,Uint8Array],road:T.MeshStandardMaterial,car:T.Group){
  const cars=buildGrid(new T.Group(),...assets,false,undefined,undefined,true)
  const red=cars.grid.find(r=>r.c.number===16)!
  scene.add(red.root)
  red.lod(1,true,false)
  gloves(red.root)
  for(const model of [car,red.root]){
    for(const side of ['FL','FR','RL','RR']){
      const centre=model.getObjectByName('Wheel_'+side)!.getWorldPosition(new T.Vector3())
      model.worldToLocal(centre)
      const contact=chassisShadow(model)
      contact.position.set(centre.x,.008,centre.z)
      contact.scale.set(side[0]==='F'?.21:.245,.115,1)
    }
  }
  const hat=red.root.getObjectByName('Racing helmet')!
  const reach=new T.Scene()
  scene.add(reach)
  crossing(reach)
  const gapAt=(frame:number)=>18.1-3.42*T.MathUtils.smoothstep(frame,6,290)
  const laneAt=(frame:number)=>2.87+.34*Math.sin(.028*frame)
  let referenceFrame=0,referenceZ=0
  const emit=wakeMist(reach,t=>{
    // Both shots finish before braking begins. Rewind the tyre prints
    // from the real axle position at the current shutter sample.
    const f=t*24, s=(f-referenceFrame)*1.374-referenceZ
    return {a:s+gapAt(f),da:laneAt(f),b:s,db:0,v:33,w:33}
  })
  // Both spray materials share the road-space position p at projection.
  // The leader leaves the wet patch first, then the trailing spray clears.
  const mist=reach.getObjectByName('wake-mist')!
  mist.traverse(part=>{
    if(!(part instanceof T.Points||part instanceof T.Mesh))return
    const material:T.ShaderMaterial=part.material
    material.vertexShader=material.vertexShader.replace('gl_Position =',
      'gain *= smoothstep(186.,255.,p.z); gl_Position =')
  })
  return (frame:number,z:number)=>{
    const gap=gapAt(frame)
    const x=laneAt(frame)
    reach.visible=frame<156
    mist.visible=frame<96
    if(mist.visible){
      referenceFrame=frame
      referenceZ=z
      emit(frame/24)
    }
    road.roughness=.23+.41*T.MathUtils.smoothstep(frame,18,83)
    if(scene.fog instanceof T.FogExp2)scene.fog.density=.00187+.045*(1-T.MathUtils.smoothstep(frame,5,23))
    red.root.position.set(x,.002,z-gap)
    red.root.rotation.y=.008*Math.cos(frame*.029)
    red.state.s=finish+330-z+gap
    red.lod(1,true,false)
    hat.rotation.y=.153*Math.exp(-(((frame-36)/7)**2))+.016*Math.sin(.62*frame)
    hat.rotation.x=.012*Math.sin(z*1.39)
    return red.root.position
  }
}
