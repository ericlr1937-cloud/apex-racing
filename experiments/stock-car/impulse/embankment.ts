import * as T from 'three'
import {batch,solid} from '../crosscut-set'

// Only the two moving shots look far enough along the river to see these spans.
export function crossing(scene:T.Scene){
  const box=new T.BoxGeometry()
  const stone=batch(scene,box,solid(0xffffff,.69,.07),false)
  const steel=batch(scene,box,solid(0xffffff,.46,.32),false)
  const lights=batch(scene,box,new T.MeshBasicMaterial({color:new T.Color(4.7,2.6,1.38)}),false)
  // A raised pavement supports the row of offices at the edge of the viaduct.
  stone.add(16,-2,0,12,4.4,735,0x938e85)
  for(let z=-126;z<356;z+=6){
    stone.add(11.25,.22,z,2.4,.095,5.96,0xb8ad9e)
    steel.add(8.43,.62,z,.13,.07,5.99,0x8d8983)
    steel.add(8.44,.5,z,.06,.22,.085,0x606568)
    for(let k=-1;k<=1;k++){
      steel.add(8.04,.003,z+2*k,.23,.005,.024,0x3f4145)
      steel.add(8.04,.003,z+2*k,.075,.005,2,0x23252c)
    }
  }
  // A lighter single-pylon crossing recedes behind the pursuing car.
  for(const z of [342,-202]){
    stone.add(-75,8.8,z,248,1.45,8,0x5d6372)
    steel.add(-75,9.74,z,248,.44,8.1,0xadb2b0)
    for(let x=-188;x<47;x+=5)lights.add(x,9.98,z,.2,.23,8.16,0xffba72)
    for(const x of z>0?[-71]:[-132,-27]){
      stone.add(x,1,z,6,15,7.6,0x5a6168)
      for(const side of [-1,1]){
        const edge=z+side*3.66
        stone.add(x,23,edge,1.17,30,1.18,0xadb2b5)
        lights.add(x,38.1,edge,.32,.34,.32,0xff431a)
        for(let i=1;i<=12;i++){
          const rise=12+i*1.25, run=i*(z>0?7.22:4.23)
          for(const sign of [-1,1]){
            steel.add(x+sign*run/2,10+rise/2,edge,.104,Math.hypot(run,rise),.104,
              0xb6bab9,0,0,Math.atan2(sign*run,rise))
          }
        }
      }
      stone.add(x,36.5,z,1.16,.94,7.5,0x9e9fa2)
    }
  }
  for(const b of [stone,steel,lights])b.commit()
}
