import * as T from 'three'
import { batch, label, pick, rng, solid, type SetMaps } from '../crosscut-set'

// The gallery opens onto a short cable-stayed crossing, followed by a lower
// quay. The reverse angle looks back through the first bore of the sea wall.
export function harbour(scene:T.Scene,maps:SetMaps):void {
  const random=rng(67143)
  const box=new T.BoxGeometry()
  const cast=batch(scene,box,solid(0xffffff,.79,.015,maps.wall),false)
  const steel=batch(scene,box,solid(0xffffff,.41,.26),false)
  const lit=batch(scene,box,new T.MeshBasicMaterial({color:new T.Color(3.2,2.6,2.1)}),false)
  const ash=0x5d6367,tar=0x212931,cream=0xbeb6a4
  if(scene.fog instanceof T.FogExp2)scene.fog.density=.00269
  const curtain=label(512,1024,g=>{
    g.fillStyle='#48555b'
    g.fillRect(0,0,512,1024)
    for(let j=0;j<16;j++){
      const y=j*64
      g.fillStyle='#192631'
      g.fillRect(0,y+2,512,14)
      g.fillStyle='#aca9a0'
      g.fillRect(0,y,512,4)
      for(let i=0;i<16;i++){
        const x=i*32
        g.fillStyle=random()<.09?'#fdd285':pick(random,['#516169','#41444d','#364455','#292b36','#19242b'])
        g.fillRect(x,y+17,29,45)
        if(random()<.24){
          g.fillStyle='#827e74'
          g.fillRect(x,y+17,29,5+28*random())
        }
        if(i%4===0){
          g.fillStyle='#bfb6a3'
          g.fillRect(x,y,4,64)
        }
      }
    }
  })
  const tower=batch(scene,box,solid(0xffffff,.29,.26,curtain),false)
  for(const side of [-1,1]){
    // Vary setbacks at the foot of the glass towers. Both ends of the
    // tunnel remain open to traffic. The structures span the road at height.
    const end=side<0?-280:76
    for(let n=0;n<16;n++){
      const x=(n-7.5)*19+Math.sign(n-7.5)*4
      const h=11+random()*random()*(side<0?29:51)
      const w=13+random()*5,z=end-side*random()*16
      if((n===7||n===8)&&side<0)continue
      cast.add(x,-4,z,w+3,8,24,ash)
      tower.add(x,h*.5,z,w,h,16,pick(random,[0xa6acaa,0xd4b6a0,0xe6dace,0xbacfe6]))
      steel.add(x,h,z,w+.5,.43,16.46,tar)
      for(const sign of [-1,1]){
        const edge=x+sign*(w*.5-.26)
        steel.add(edge,h*.5,z-side*8.04,.33,h+.87,.44,ash)
        cast.add(edge-sign*2.83,h*.5,z-side*8.17,.24,h-.49,.62,cream)
      }
      cast.add(x-w*.23,h+1.03,z,w*.36,2,8,cream)
      for(let k=0;k<4;k++){
        const top=h+random()*2.8
        steel.add(x+w*.12+k*1.22,top-1,z,.64,2,.83,ash)
      }
      if(n%3===0)steel.add(x-2,h+2.8,z,.12,8,.12,tar)
    }
    const viaduct=side===1?51:-254
    cast.add(0,6.44,viaduct,266,1.74,10.45,ash)
    cast.add(0,7.72,viaduct,265,1,10.7,cream)
    for(const q of [-1,1]){
      steel.add(0,7.21,viaduct+5.42*q,265,.22,.26,tar)
      steel.add(0,8.47,viaduct+5.33*q,265,.14,.12,ash)
      for(let i=0;i<6;i++){
        const x=q*(8.17+20*i)
        cast.add(x,.18,viaduct,2.22,12,7.5,ash)
        cast.add(x,5.25,viaduct,5.39,1.06,8,cream)
        steel.add(x,10.23,viaduct+4.6,.093,5.25,.093,tar)
        lit.add(x,12.81,viaduct+4.6,.64,.082,.16,0xffdca1)
      }
    }
  }
  // Continue the asphalt into the reverse-angle underpass. Concrete joints
  // and the overhead markers keep the vanishing point grounded.
  cast.add(0,-.75,114,17,1.49,100,tar)
  cast.add(0,9.64,105,24,8,76,ash)
  tower.add(0,12.3,194,21,25,19,0xe6caa7)
  for(const side of [-1,1]){
    cast.add(side*5.49,2.9,105,.88,5.89,76,ash)
    for(let j=0;j<10;j++){
      lit.add(side*2.35,5.49,68+7.21*j,.4,.18,3.46,0xffdb98)
      steel.add(side*5.1,2.91,68+7.21*j,.32,5.85,.33,tar)
    }
    steel.add(side*2.36,6.51,66.8,2.57,1.52,.52,tar)
    lit.add(side*2.36,6.52,66.5,.32,.64,.1,0x22f278)
    for(const k of [-1,1])lit.add(side*2.36+.21*k,6.31,66.52,.19,.65,.15,0x22f278,0,0,-.82*k)
  }
  // Splayed stays, base plates and individual saddles are visible through
  // the side openings as well as in the wake camera.
  for(const side of [-1,1]){
    const x=side*6.88
    const z=-216
    cast.add(x,10,z,1.45,33,2.62,cream)
    steel.add(x+side*.117,12,z,1.06,28.6,2.68,ash)
    cast.add(x,-2.76,z,3.4,6.21,5.43,ash)
    lit.add(x,26.56,z,.2,.34,.2,0xff3408)
    for(const dir of [-1,1]){
      for(let k=0;k<11;k++){
        const h=10+k*1.5,span=dir*(8+4.72*k)
        const line=Math.hypot(h,span)
        steel.add(x,h*.5+.52,z+span*.5,.111,line,.111,0x3d4347,0,Math.atan2(span,h))
        steel.add(x,.65,z+span,.48,.92,.6,ash)
        lit.add(x-side*.26,.69,z+span,.039,.098,.18,0xf0b253)
      }
    }
    steel.add(x,-.285,z,.83,.73,124,tar)
  }
  cast.add(0,9,-216,14.5,.975,2.3,cream)
  steel.add(0,8.5,-216,13,.16,2.41,ash)
  // Terminal apron, rubber fenders, high mast lights and marshalling sheds.
  for(const side of [-1,1]){
    const x=side*70
    cast.add(x,-3.23,-250,105,4.99,64,ash)
    steel.add(x,-.58,-218,105,.32,.32,0x786656)
    for(let i=0;i<32;i++){
      const q=side*(18.5+3.25*i)
      steel.add(q,-3.08,-217.66,.52,4.35,.7,tar)
      if(i%3)continue
      steel.add(q,-.36,-219,.65,.61,.65,0xb88131)
      const palette=[0x823c2f,0x32464d,0xb9b6a1,0x3c4859]
      for(let j=0;j<3;j++){
        const colour=pick(random,palette)
        const sx=q+(j-1)*2.51
        steel.add(sx,.43,-229,2.45,2.31,6.06,colour)
        for(const k of [-1,1]){
          steel.add(sx+k*.52,.43,-225.93,.048,2.26,.084,ash)
          steel.add(sx+k*1.18,.43,-225.91,.083,2.36,.092,tar)
        }
        if(random()<.26)steel.add(sx,2.81,-229,2.45,2.31,6.06,pick(random,palette))
      }
      if(i%6)continue
      steel.add(q,4.56,-222,.16,10.78,.16,ash)
      steel.add(q,9.91,-222,1.89,.21,.39,tar)
      for(const k of [-1,0,1])lit.add(q+k*.56,9.78,-221.74,.38,.18,.14,0xffe2ab)
    }
  }
  // Harbour jib, hoist and walkways, separated in depth from the viaduct.
  const rust=0x914430
  for(const cx of [-34.6,-71.2]){
    const z=-225
    for(const s of [-1,1])steel.add(cx+s*1.32,5.36,z,.63,12.33,1.4,rust,0,0,s*.143)
    steel.add(cx,11.38,z,5.78,1.22,3.61,rust)
    steel.add(cx+1.62,12.98,z+.76,2.36,2.12,2.36,cream)
    steel.add(cx+1.62,13.13,z+1.97,2.22,1.36,.14,tar)
    steel.add(cx,16.49,z,.42,9.51,.64,rust)
    for(const y of [13.24,14.43])steel.add(cx-1.74,y,z,21,.22,.53,rust,0,0,.37)
    for(let i=-10;i<10;i++)
      steel.add(cx-1.74+i*.959,13.85+i*.373,z,.116,1.48,.32,rust,0,0,i%2?.91:-.47)
    for(const sx of [-11.31,7.72]){
      const sy=14.43+(sx+1.74)*Math.tan(.37)
      const dy=21.18-sy
      steel.add(cx+sx*.5,sy+.5*dy,z,.079,Math.hypot(sx,dy),.17,tar,0,0,Math.atan2(sx,dy))
    }
    steel.add(cx-10.56,9.12,z,2.12,2.17,1.41,ash)
    for(const s of [-1,1])
      steel.add(cx+7.72+s*.19,11.74,z,.061,11.46,.061,tar)
    steel.add(cx+7.72,6.08,z,1.71,.38,.84,tar)
  }
  for(let j=-2;j<=2;j++){
    steel.add(2.42*j,5.25,-248.5,2.32,.57,.94,tar)
    for(const k of [-1,1])lit.add(j*2.42+k*.19,5.19,-248,.52,.11,.12,
      Math.abs(j)===2?0xff4514:0x33ff9a,0,0,k*(Math.abs(j)===2?.67:.38))
  }
  // Keep the thin strip below the quay out of specular clipping.
  for(const item of scene.children){
    if(item instanceof T.Mesh && item.geometry instanceof T.PlaneGeometry && item.position.y===-5){
      const sea=item.material as T.MeshStandardMaterial
      sea.roughness=.39
      sea.metalness=.2
      sea.envMapIntensity=.56
      sea.normalScale.set(1.99,1.74)
      sea.color.setHex(0x264450)
    }
  }
  for(const group of [cast,steel,tower,lit])group.commit()
}
