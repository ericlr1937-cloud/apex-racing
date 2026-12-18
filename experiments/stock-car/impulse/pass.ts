import * as T from 'three'
import { light, quay } from '../chasing-light'
import { batch,rng,solid,type SetMaps } from '../crosscut-set'
import { aperture,chassisShadow } from '../relay'
import { car as state } from '../race'
import { setRoadPose } from '../pose'
import { point, stamp } from '../track'
import { crowdMaterial,crowdSection } from '../shanghai-crowd'
import { pavementShade } from '../quays-arcade'
import { preparePortrait } from '../mclaren'
import { fitFormulaHelmet,removeBakedHelmet } from '../racing-helmet'
import { elapsed } from '../weather'
import { buildGrid } from '../replay-cars'
import { finish } from '../race'

// Event-day access behind the permanent safety wall. Work in metres from
// the centre of the cross street, leaving the zebra crossing and trees clear.
function junction(scene:T.Scene,fabric:ReturnType<typeof crowdMaterial>,shirts:string[],skin:string[]){
  const at=point(214,0)
  const structure=batch(scene,new T.BoxGeometry(),solid(0xffffff,.62,.21))
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,roll=0)=>
    structure.add(at.x+x,y,at.z+z,w,h,d,tint,0,0,roll)
  const ivory=0xe1d8bd,steel=0x42464a,rail=0x948e82,teal=0x214449
  const people=crowdSection(1403)
  const shade=pavementShade()
  shade.add(point(229.7,20.15),5.03,16.47,1.84,.68)
  const random=rng(1735)
  const choose=(items:string[])=>items[Math.floor(random()*items.length)]
  const fan=(x:number,y:number,z:number,standing:boolean,marshal=false)=>{
    people.seat({standing,offset:0,height:.92+.16*random(),hair:choose(['#1d1716','#563722','#99714e']),
      skin:choose(skin),cap:random()<.4,shirt:marshal?'#fd5916':choose(shirts),cheer:marshal?.81:random()},
      -at.x-x,y,-at.z-z,!standing)
  }
  // An open stair between two sections. Only the rear rows are in shade.
  for(let row=0;row<6;row++){
    const x=18.03+row*.85,y=.29+.365*row
    box(x,y-.08,-15.7,.854,.16,16.6,rail)
    box(x-.4,y-.225,-15.7,.074,.37,16.6,steel)
    box(x-.43,y-.09,-15.7,.36,.18,1.02,0xbca272)
    for(let i=0;i<24;i++){
      if(i===11||i===12||random()<.14)continue
      const z=-8.23-.648*i+(random()-.5)*.105
      fan(x+.11,y,z,row===5||random()<.15)
    }
  }
  for(const z of [-7.44,-11.58,-15.72,-19.86,-24]){
    box(22.69,2.15,z,.096,4.49,.096,rail)
    box(19.58,2.01,z,.068,4.16,.068,rail)
    box(21.1,4.21,z,4.26,.087,.105,steel,.103)
    box(20.15,.81,z,5.53,.092,.085,steel,.398)
    if(z===-7.44||z===-24){
      for(const y of [.44,1.02])box(20.13,1.23+y,z,5.41,.061,.068,rail,.398)
      for(let i=0;i<6;i++)box(18.02+.85*i,.74+.365*i,z,.062,1.1,.061,rail)
    }
  }
  box(21.1,4.29,-15.72,4.35,.086,16.91,ivory,.103)
  box(18.94,3.93,-15.72,.081,.31,16.89,teal)
  box(22.69,2.68,-15.72,.065,.99,16.56,teal)
  for(const z of [-7.95,-11.58,-15.72,-19.86,-23.5])box(18.94,3.91,z,.098,.071,1.81,ivory)
  // Removable chicane at the service entrance, behind the bollards.
  for(const [x,z] of [[21,-2.1],[21,.04],[23.3,2.55]]){
    for(const dz of [-.79,.79]){
      box(x,.02,z+dz,.74,.112,.21,steel)
      box(x,.47,z+dz,.081,1.03,.081,rail)
    }
    box(x,.73,z,.112,.37,2.08,ivory)
    for(let j=-2;j<=2;j++)structure.add(at.x+x-.065,.73,at.z+z+.395*j,.032,.369,.165,0xc83e25,0,.42)
  }
  for(const [x,z] of [[16.54,3.48],[17.35,3.74],[19.25,-3.46],[22.82,.33]])fan(x,-.043,z,true,true)
  for(let i=0;i<23;i++){
    const z=-8.07-i*.656
    if(Math.abs(z+12)<.7||random()<.14)continue
    const x=13.11+random()*.86
    fan(x,-.08,z,true)
    shade.add(point(214-z,x-.25),.35,.36,.48,.56)
  }
  const spectators=people.build(fabric)
  spectators.rotation.y=Math.PI
  spectators.visible=true
  scene.add(spectators)
  structure.commit()
  shade.commit(scene)
}

// Gather people by the parasols and at the corner. Leave a clear path
// through the crossing and past the curbside lamps.
function corner(scene:T.Scene){
  const fabric=crowdMaterial()
  const colors=['#ecd3a6','#513222','#d78d58','#854329','#aa6146']
  const shirts=['#1e2629','#935348','#f48a13','#f4e2cf','#28556b','#29656a','#ff6d18']
  junction(scene,fabric,shirts,colors)
  const poles=new T.MeshStandardMaterial({color:0xb6ab99,metalness:.65,roughness:.38})
  const banners:T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>[]=[]
  for(const side of [-1,1]){
    const fans=crowdSection(9179+side)
    const groups=side===1?[[179,7],[194,13],[241,14],[262,7],[280,16],
      [322,4],[338,11],[364,8],[389,3]]:[[161,13],[186,8],[198,6],[231,15],[283,5],[319,9]]
    for(const [s,n] of groups){
      for(let j=0;j<n;j++){
        const next=s+.75*j+.16*Math.sin(s*.3+j*4)
        if(Math.abs(Math.sin((next-136)*Math.PI/18))<.105)continue
        const back=(j%3===1?.75:0)+.12*Math.cos(8*j+s)
        const p=point(next,side*(13.35+back))
        const k=j+s
        fans.seat({offset:0,standing:true,height:.93+.091*Math.sin(.64*k),
          cap:k%3===0,shirt:shirts[(5*k+j*j)%shirts.length],
          hair:k%2?'#1d1b1c':'#604133',skin:colors[3*k%5],cheer:(k*31%37)/37},
          -side*p.x,-.08,-side*p.z,false)
      }
      if(n<11)continue
      const spot=point(s+1.22,side*14.45)
      const pole=new T.Mesh(new T.CylinderGeometry(.022,.032,4.25,10),poles)
      pole.position.copy(spot)
      pole.position.y=2.07
      scene.add(pole)
      const flag=new T.Mesh(new T.PlaneGeometry(1.66,.92,20,10),
        new T.MeshStandardMaterial({color:s%2?0xca2531:0xfd7810,roughness:.81,side:T.DoubleSide}))
      flag.rotation.y=-1.12
      flag.position.copy(spot)
      flag.position.y=3.62
      flag.castShadow=true
      scene.add(flag)
      banners.push(flag)
    }
    const group=fans.build(fabric)
    group.rotation.y=side===1?Math.PI:0
    group.visible=true
    scene.add(group)
  }
  return (t:number)=>{
    for(const flag of banners){
      const pos=flag.geometry.attributes.position,uv=flag.geometry.attributes.uv
      for(let i=0;i<pos.count;i++){
        const u=uv.getX(i),v=uv.getY(i),wave=u*11-8.4*t+flag.position.z+v*.9
        pos.setXYZ(i,u*(1.49+.04*Math.cos(wave)),(v-.5)*.92-.245*u+.072*u*Math.sin(wave),
          (.22*Math.sin(wave)+.046*Math.sin(1.8*wave+v*2))*u)
      }
      pos.needsUpdate=true
      flag.geometry.computeVertexNormals()
    }
  }
}

// A temporary viewing deck between the marina and the shopfronts. The
// camera comes off the engine cover and passes under the steel stringers.
function marina(scene:T.Scene){
  const at=point(364.5,0)
  const steel=batch(scene,new T.BoxGeometry(),solid(0xffffff,.46,.35))
  const foot=batch(scene,new T.BoxGeometry(),solid(0xffffff,.82,.05))
  const ink=0x243139,zinc=0x8b9292,ivory=0xe2ded2,coral=0xda4827
  const beam=(x:number,y:number,z:number,w:number,h:number,l:number,c:number,r=0)=>
    steel.add(at.x+x,y,at.z+z,w,h,l,c,0,0,r)
  for(const side of [-1,1]){
    const x=side*13.63
    foot.add(at.x+x,.36,at.z,2.45,.81,4.4,0xa8a092)
    for(const z of [-1.59,1.59]){
      beam(x,.85,z,1.34,.16,.74,zinc)
      beam(x,3.55,z,.65,5.41,.51,ink)
      beam(x-1.08*side,4.86,z,.36,3.37,.42,ink,side*.821)
      beam(x,1.32,z,.66,.25,.52,coral)
      for(const pad of [-.51,.51])beam(x+pad,.95,z,.115,.18,.18,ink)
      beam(0,5.92,z,30.45,.55,.2,ink)
      for(const y of [5.62,6.18])beam(0,y,z,30.52,.075,.46,zinc)
      for(let i=-20;i<=20;i++)beam(i*.741,5.92,z,.05,.53,.33,ink)
    }
    beam(x,5.49,0,1.05,.22,4.1,ink)
    // Enclosed steel stair tower, with landings on alternate sides.
    for(const z of [-1.88,1.88])for(const dx of [.92,4.34])
      beam(x+side*dx,4.06,z,.152,8.23,.152,zinc)
    for(let k=0;k<4;k++){
      const h=1.6*k,dir=k%2?1:-1
      beam(x+side*2.63,h+1.53,dir*1.45,3.66,.14,1,ink)
      for(let i=0;i<9;i++)
        beam(x+side*(dir<0?1.71:3.55),h+.178*(i+1),dir*(i-4)*.244,1.74,.074,.262,zinc)
      for(const dx of [1.08,4.22]){
        steel.add(at.x+x+side*dx,h+.817,at.z,.119,.14,4.04,zinc,0,dir*.42)
        beam(x+side*dx,h+1.02,0,.081,.052,3.78,zinc)
      }
    }
    beam(x+side*2.63,8.22,0,3.82,.17,4.2,ivory)
    for(const z of [-1.75,1.75]){
      const p=side*15.3
      beam(p,6.76,z,5.3,.83,.12,ink)
      beam(p,7.3,z,5.32,.058,.14,zinc)
    }
  }
  beam(0,6.29,0,30.64,.23,3.86,0x898981)
  for(let k=-11;k<=11;k++){
    beam(k*1.36,6,0,.113,.35,3.2,zinc)
    for(const side of [-1,1])beam(k*1.36,6.94,side*1.88,.053,1.26,.068,zinc)
  }
  for(const side of [-1,1]){
    beam(0,7.54,side*1.88,30.16,.071,.081,zinc)
    beam(0,7.33,side*1.88,30.16,.027,.04,zinc)
  }
  // Keep the sign clear of the handrail and the spectators' shoulders.
  const canvas=stamp(3072,192,g=>{
    g.fillStyle='#10252e'
    g.fillRect(0,0,3072,192)
    g.transform(1,0,-.25,1,24,0)
    g.font='900 135px "Arial Black",Arial,sans-serif'
    g.textAlign='center'
    g.fillStyle='#ede8d9'
    g.fillText('APEX RACING',1536,146)
    for(let i=0;i<16;i++){
      g.fillStyle=i<4?'#f45b21':i<7?'#ad4430':i<10?'#614040':'#26363d'
      for(const side of [-1,1])g.fillRect(1516+side*(1518-i*51),0,38,192)
    }
  })
  const banner=new T.Mesh(new T.PlaneGeometry(29.5,1.62),new T.MeshStandardMaterial({map:canvas,roughness:.83}))
  banner.position.set(at.x,6.365,at.z+1.96)
  banner.receiveShadow=true
  scene.add(banner)
  const deck=crowdSection(6344),random=rng(915)
  const clothes=['#b84333','#e87420','#eee7de','#132838','#5f747d','#f4be7b','#261d17']
  for(let i=-21;i<=21;i++){
    if(random()<.24)continue
    deck.seat({offset:0,standing:true,height:.91+random()*.16,
      hair:random()>.27?'#211c19':'#ac733f',skin:random()>.5?'#db955d':'#a86943',
      shirt:clothes[Math.floor(random()*7)],cap:random()<.47,cheer:random()},
      1.18-random()*.23,6.407,-.658*i,false)
  }
  const spectators=deck.build(crowdMaterial())
  spectators.rotation.y=-Math.PI/2
  spectators.position.copy(at)
  spectators.visible=true
  scene.add(spectators)
  // Orange and white markings follow the walls. Avoid the open junction.
  for(const [side,start,len] of [[-1,306,22],[1,329,14],[-1,348,12],[1,392,27],[-1,414,9]]){
    for(let i=0;i<len;i++){
      const p=point(start+i,11.42*side)
      foot.add(p.x,.409,p.z,.08,.72,.983,i%7===0?ivory:i<4?coral:ink)
    }
  }
  // Leave gaps for the crossings and the camera at the quay.
  for(const [start,n] of [[152,14],[181,12],[222,16],[278,12],[309,14],[370,7]]){
    for(let j=0;j<n;j++){
      const p=point(start+j*2.12,-11.79)
      steel.add(p.x,.6,p.z,.066,1.27,.066,zinc)
      if(j===n-1)continue
      for(const y of [.23,.77,1.19])steel.add(p.x,y,p.z-1.06,.068,.073,2.13,y===1.19?ivory:ink)
      for(let bar=1;bar<10;bar++)steel.add(p.x,.5,p.z-.212*bar,.022,.53,.022,ink)
    }
  }
  foot.commit()
  steel.commit()
}

function capture() {
  return new T.CubeCamera(.1,499,new T.WebGLCubeRenderTarget(384,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  }))
}

export async function pass(scene:Parameters<typeof light>[1],renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,
  orange:T.Group,car:T.Group,partner:T.Group,maps:SetMaps,sun:T.DirectionalLight,sky:T.Texture,rivals:[T.Group,Uint8Array]) {
  const solar=light('sprint31',scene,sky,sun)
  const ferrari=capture(),bmw=capture()
  let warm=false
  scene.userData.impulseMarina=true
  const road=await quay(scene,maps,car,ferrari.renderTarget.texture,partner,bmw.renderTarget.texture)
  const wind=corner(scene)
  marina(scene)
  const leader=buildGrid(new T.Group(),...rivals,false,undefined,undefined,true).grid.find(r=>r.c.number===16)!
  scene.add(leader.root)
  leader.lod(1,true,false)
  const leading=state(0,-1.63,0)
  const roll=preparePortrait(orange,[])
  const driver=orange.getObjectByName('Driver')!
  removeBakedHelmet(driver)
  fitFormulaHelmet(driver,81,[0xff7205,0x101216,0x292d32,0x16181c],false)
  chassisShadow(orange)
  scene.add(orange)
  const pose=state(0,-1.6,0)
  const at=(subject:T.Group,x:number,y:number,z:number)=>
    new T.Vector3(x,y,z).applyQuaternion(subject.quaternion).add(subject.position)
  const expose=(subject:T.Group,probe:T.CubeCamera)=>{
    subject.visible=false
    probe.position.copy(subject.position)
    probe.position.y+=.95
    probe.update(renderer,scene)
    subject.visible=true
  }
  return (t:number,update:boolean,step:number,count:number)=>{
    // A single running order from gallery exit to rain street. The blue
    // car is already in front. Let the yellow roadster drop away behind 81.
    elapsed.value=24.5+t
    wind(t)
    const f=t*24, s=175+30*t+.8*t*t
    const gap=23-1.79*t
    pose.s=s
    leading.s=s+31.75+.38*t
    // Drift to the right beyond the deck, well clear of the blue car.
    // The following lens loses 16 behind the roof as we match to Paris.
    const line=(frame:number)=>T.MathUtils.lerp(-1.86-.44*Math.sin(.97*frame/24),
      5.02,T.MathUtils.smoothstep(frame,102,163))
    leading.d=line(f)
    setRoadPose(leader.root,leading)
    const ds=(30.38+1.6*t)/24
    const arc=(line(f+1)-2*line(f)+line(f-1))/(ds*ds)
    leader.root.rotateY(-Math.atan2(line(f+1)-line(f-1),2*ds))
    leader.state.s=finish+leading.s
    leader.lod(1,true,false)
    setRoadPose(orange,pose)
    roll(0,s,0)
    orange.position.y+=.003+.0014*Math.sin(3.2*s)
    road.pair!(s-12.9-3.42*t,s+gap,1.61,1.61)
    for(const name of ['Steer_FL','Steer_FR']){
      const upright=leader.root.getObjectByName(name)!
      upright.rotation.y=-Math.atan2(3.56*arc,1-upright.position.x*arc)
    }
    const O=(x:number,y:number,z:number)=>at(orange,x,y,z)
    function view(eye:T.Vector3,aim:T.Vector3,angle:number,roll:number,focus=0){
      camera.position.copy(eye)
      camera.up.set(0,1,0)
      camera.lookAt(aim)
      camera.rotateZ(roll)
      camera.fov=angle
      camera.updateProjectionMatrix()
      aperture(camera,focus||eye.distanceTo(aim),step,count,.012)
    }
    if(f<45){
      const u=f/45
      view(point(132+65*u,-54+14*u,37-9*u),O(.32,.5,-7.3),35-4*u,-.035+.056*u)
    }else if(f<93){
      const u=(f-45)/48
      view(point(263,-12.08,1.05+.64*u),O(.22,.55,1.28-3.26*u),
        21+7.5*Math.sin(Math.PI*u)**4,.027-.052*u)
    }else{
      // Get over the tail and find the blue car before cutting on motion
      // to its identical silhouette on the wet avenue.
      const u=(f-93)/75
      const w=T.MathUtils.smoothstep(u,.31,1)
      const eye=O(-2.26+2.1*u,1.16+3.19*u,7.45-5.08*u)
        .lerp(at(partner,-.96,1.38,7.43),w)
      const aim=O(.38+1.05*u,.75,-1.78-5*u).lerp(at(partner,.07,1.42,-.95),w)
      view(eye,aim,36+7.5*Math.sin(Math.PI*u)-2*u,-.028*(1-u))
    }
    sun.target.position.copy(orange.position)
    sun.position.copy(orange.position).addScaledVector(solar,92)
    road.show(camera)
    if(update){
      renderer.shadowMap.autoUpdate=!warm
      expose(car,ferrari)
      warm=true
      renderer.shadowMap.autoUpdate=false
      expose(partner,bmw)
    }
    renderer.shadowMap.autoUpdate=true
  }
}
