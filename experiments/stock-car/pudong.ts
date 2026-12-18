import * as T from 'three'
import { batch, label, pick, rng, solid, type SetMaps } from './crosscut-set'

// Compressed view from across the Huangpu. The waterfront is at x=-156
// and the camera looks down -X, so positive Z is screen left.
export function pudong(scene:T.Scene,maps:SetMaps):void {
  const {sin,cos,hypot,PI}=Math
  const rand=rng(199405)
  const box=new T.BoxGeometry()
  const stone=batch(scene,box,solid(0xffffff,.78,.06,maps.wall),false)
  const trim=batch(scene,box,solid(0xffffff,.38,.5),false)
  const tubes=batch(scene,new T.CylinderGeometry(.5,.5,1,12),solid(0xffffff,.35,.34),false)
  const globes=batch(scene,new T.SphereGeometry(.5,40,26),solid(0xffffff,.21,.63),false)
  const lamps=batch(scene,box,new T.MeshBasicMaterial({color:new T.Color(4.1,3.1,2.6)}),false)
  const white=0xdedacf, zinc=0x899299, slate=0x1d303f, ruby=0xe13a66
  type P=[number,number,number]
  function beam([x,y,z]:P,[X,Y,Z]:P,d:number,tint:number){
    const r=hypot(X-x,Z-z)
    tubes.add((x+X)/2,(y+Y)/2,(z+Z)/2,d,hypot(r,Y-y),d,tint,
      -Math.atan2(Z-z,X-x),0,-Math.atan2(r,Y-y))
  }
  function beacon(x:number,y:number,z:number) {
    lamps.add(x,y,z,.21,.23,.21,0xff260d)
  }

  // A single curtain wall atlas. Keep the frame and the interior light on
  // separate maps so a floor can be illuminated on the shadow side too.
  const offices=label(512,1024,g=>{
    g.fillStyle='#000'
    g.fillRect(0,0,512,1024)
    for(let y=0;y<1024;y+=16){
      let colour='#000'
      for(let x=0;x<512;x+=16){
        if(rand()<.48)colour=rand()<.23?pick(rand,['#edaa72','#ac7f55','#74675a','#92a6af']):'#000'
        g.fillStyle=colour
        g.globalAlpha=.36+rand()*.64
        g.fillRect(x+1,y+2,14,7+rand()*5)
      }
    }
  })
  const glass=label(512,1024,g=>{
    g.fillStyle='#434e60'
    g.fillRect(0,0,512,1024)
    for(let y=0;y<1024;y+=16){
      const c=rand()*28+166
      for(let x=0;x<512;x+=16){
        const value=c+rand()*57
        g.fillStyle='rgb('+value+','+value+','+(value+6)+')'
        g.fillRect(x+1,y+1,15,13)
      }
    }
  })
  for(const m of [glass,offices])m.wrapS=m.wrapT=T.RepeatWrapping
  const xyz:number[]=[],uv:number[]=[],colour:number[]=[],indices:number[]=[]
  function facade(rows:P[][],tint:number,scale=.65){
    const base=xyz.length/3
    const n=rows[0].length
    const rgb=new T.Color(tint)
    const u=rand(),v=rand()
    let s=0
    for(let i=0;i<=n;i++){
      if(i){
        const [x,y,z]=rows[0][i-1], [X,Y,Z]=rows[0][i%n]
        s+=hypot(x-X,y-Y,z-Z)
      }
      for(let j=0;j<rows.length;j++){
        const [x,y,z]=rows[j][i%n]
        const k=base+i*rows.length+j
        xyz.push(x,y,z)
        colour.push(rgb.r,rgb.g,rgb.b)
        uv.push(u+s/(scale*26),v+y/(scale*64))
        if(i<n&&j<rows.length-1){
          const next=k+rows.length
          indices.push(k,k+1,next,next,k+1,next+1)
        }
      }
    }
  }
  const ring=(x:number,y:number,z:number,w:number,d:number,yaw=0):P[]=>
    [[w,-d],[w,d],[-w,d],[-w,-d]].map(([a,b])=>[x+a*cos(yaw)+b*sin(yaw),y,z+b*cos(yaw)-a*sin(yaw)])

  // Oriental Pearl. The three raked legs, the open space between shafts
  // and the concentric viewing decks survive even a very wide tracking lens.
  const px=-190,pz=25
  tubes.add(px,1,pz,22,2,22,slate)
  tubes.add(px,2,pz,22.4,.31,22.4,white)
  for(let k=0;k<3;k++){
    const a=2*PI*k/3+.28
    const pt=(r:number,y:number):P=>[px+r*cos(a),y,pz+r*sin(a)]
    beam(pt(10.6,1),pt(1.55,17.3),2.03,white)
    beam(pt(1.55,14),pt(1.55,44),1.39,white)
    beam(pt(2.25,21),pt(2.25,41),.18,slate)
    for(let i=0;i<2;i++){
      const p=pt(1.55,27+k*1.5+i*5)
      globes.add(...p,1.95,1.73,1.95,0xb84b62)
      tubes.add(...p,1.98,.35,1.98,slate)
    }
  }
  for(const y of [24,31.7,38.6]){
    tubes.add(px,y,pz,4.1,.63,4.1,zinc)
    tubes.add(px,y+.34,pz,4.14,.1,4.14,white)
  }
  for(const [y,r] of [[18.1,4.6],[43.9,3.93],[56.4,1.55]]){
    globes.add(px,y,pz,2*r,2*r,2*r,ruby)
    for(const f of [-.26,-.09,.08,.25]){
      const d=2*r*Math.sqrt(1-f*f)
      tubes.add(px,y+r*f,pz,d+.18,r*.151,d+.18,slate)
      tubes.add(px,y+r*(f+.07),pz,d+.24,r*.034,d+.24,white)
      for(let k=0;k<36;k++){
        const a=2*PI*k/36
        if(rand()<.54) lamps.add(px+d*.51*cos(a),y+r*f,pz+d*.51*sin(a),.16,.078*r,.17,0xff9f67)
      }
    }
    for(const f of [-.57,.57])tubes.add(px,y+r*f,pz,r*1.71,.17,r*1.71,white)
  }
  tubes.add(px,50.9,pz,1.65,9,1.65,white)
  for(let k=0;k<11;k++){
    const d=1.12-.085*k
    tubes.add(px,58.35+k*1.49,pz,d,1.5,d,k%2?white:ruby)
  }
  beacon(px,74,pz)

  // Shanghai Tower. A rounded, tapered triangle swept around the core.
  // Each of its three recessed seams turns by a third of a revolution.
  const sx=-212,sz=-71
  function spiral(t:number,k:number):P {
    const a=2*PI*k/72
    const r=(10.85-4.36*t)*(1+.091*cos(3*a)-.078*Math.exp(-((k%24)**2)/3))
    const bearing=a+2.09*t-1.18
    return [sx+r*cos(bearing),t*(98.5+1.26*cos(a)),sz+r*sin(bearing)]
  }
  const skin=Array.from({length:61},(_,j)=>Array.from({length:72},(_,i)=>spiral(j/60,i)))
  facade(skin,0x80a1ad)
  for(let k=0;k<72;k++){
    const edge=k%24===0
    if(edge||k%6===0)for(let j=0;j<60;j+=3)
      beam(skin[j][k],skin[j+3][k],edge?.48:.088,edge?white:zinc)
    for(const j of [12,22,31,39,46,52,57,60])
      beam(skin[j][k],skin[j][(k+1)%72],j===60?.48:.24,j===60?white:slate)
    if(edge)beacon(...skin[60][k])
  }
  tubes.add(sx,96,sz,10.86,2.6,10.86,zinc)

  // Financial Center: a real opening through the crown, including the
  // soffit of the observation deck and the sloped sides of the aperture.
  const fx=-235,fz=-53
  const shoulder=ring(fx,70,fz,2.45,6.53)
  facade([ring(fx,0,fz,8.8,8.4),shoulder],0x7191ab)
  trim.add(fx,70,fz,5,.45,13.15,white)
  for(const q of [-1,1]){
    facade([ring(fx,70,fz+q*4.475,2.45,2.055),ring(fx,81,fz+q*5.04,1.55,.99)],0x7094ab)
    for(const side of [-1,1]){
      const p:P=[fx+2.45*side,70,fz+q*6.53],end:P=[fx+1.55*side,81,fz+q*6.03]
      beam([fx+8.8*side,0,fz+q*8.4],p,.45,white)
      beam(p,end,.45,white)
      beam([fx+2.45*side,70,fz+q*2.42],[fx+1.55*side,81,fz+q*4.05],.38,white)
    }
    beacon(fx,82.8,fz+q*5.83)
  }
  trim.add(fx,81.67,fz,3.16,1.67,12.28,slate)
  for(const h of [80.94,82.42])trim.add(fx,h,fz,3.48,.24,12.66,white)
  lamps.add(fx+1.61,81.77,fz,.05,.23,12.17,0xffd6ab)

  // Jin Mao: eight radial buttresses, narrowing setbacks and a lit spire.
  const jx=-217,jz=-28
  let low=0
  for(const [h,r] of [[24,7.6],[12,7.1],[8,6.55],[5,5.9],[4,5.3],[3,4.57],[2.5,3.7],[2,2.8],[1.5,1.9]]){
    const tier=(y:number):P[]=>Array.from({length:8},(_,k)=>[jx+r*cos(k*PI/4),y,jz+r*sin(k*PI/4)])
    const a=tier(low),b=tier(low+h)
    facade([a,b],0x536278)
    for(let i=0;i<8;i++){
      beam(a[i],b[i],.56,white)
      beam(b[i],b[(i+1)%8],.48,white)
      const p=i*PI/4
      trim.add(jx+r*cos(p),low+h*.5,jz+r*sin(p),1.13,h+.64,.65,zinc,-p)
    }
    tubes.add(jx,low+h-.21,jz,1.88*r,.42,r*1.88,slate)
    low+=h
  }
  tubes.add(jx,63.5,jz,1.28,3,1.28,zinc)
  tubes.add(jx,65,jz,.35,4,.35,white)
  beacon(jx,67,jz)

  // A staggered skyline with a low foreground under the Pearl, leaving
  // the characteristic gap between its observation decks unobstructed.
  for(let row=0;row<4;row++){
    for(let i=-25;i<=25;i++){
      const x=[-169,-193,-258,-337][row]-rand()*5
      const z=(i+rand()*.35)*(14+3*row)
      if(row===1&&(Math.abs(z-pz)<21||z<0&&z>-99))continue
      const w=3.3+rand()*2.3,d=3.1+rand()*2.54
      const h=Math.min(row===0&&Math.abs(z-pz)<32?7.2:99,
        (4+rand()**1.6*[11,32,41,47][row])*(Math.abs(z)<135?1:.76))
      const yaw=rand()*.87-.46
      const tint=pick(rand,[0x4e6676,0x5e727d,0x38516a,0x858580,0x495961,0x53646c])
      const cap=pick(rand,[white,zinc,slate])
      facade([ring(x,0,z,w,d,yaw),ring(x,h,z,w,d,yaw)],tint,.68)
      trim.add(x,h,z,w*2+.14,.38,d*2+.14,cap,yaw)
      trim.add(x,h+.64,z,w*1.05,1.31,d*1.4,zinc,yaw)
      if(i%3===0){
        tubes.add(x,h+2.29,z,.13,2,.13,white)
        beacon(x,h+3.3,z)
      }
      for(const p of ring(x,0,z,w,d,yaw))
        trim.add(p[0],h*.5,p[2],.25,h,.27,cap,yaw)
      if(i%2===0)trim.add(x,.73*h,z,2*w+.11,.72,2*d+.11,cap,yaw)
    }
  }
  const wall=new T.BufferGeometry()
  wall.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  wall.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  wall.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  wall.setIndex(indices)
  wall.computeVertexNormals()
  const towers=new T.Mesh(wall,new T.MeshStandardMaterial({
    map:glass,emissiveMap:offices,emissive:0xffe9d1,emissiveIntensity:1.04,
    vertexColors:true,roughness:.26,metalness:.56,flatShading:true
  }))
  towers.name='Pudong · curtain walls'
  scene.add(towers)
  const trees=batch(scene,new T.IcosahedronGeometry(.5,1),solid(0xffffff,.84),false)
  stone.add(-262,-3.52,0,211,7.1,983,0x968b82)
  trim.add(-156.5,-.17,0,.81,.7,983,0xc7b89d)
  for(let i=-143;i<=143;i++){
    const z=i*3.37
    trim.add(-156.25,-2.84,z,.38,5.7,.52,slate)
    lamps.add(-156.13,.57,z,.12,.21,.34,0xf49848)
    const h=.92+rand()*1.63
    trees.add(-159-rand()*2,h*.69,z,h*2.14,h*1.43,h*2.12,rand()<.5?0x394233:0x54523a)
    if(i%4===0){
      tubes.add(-157.8,1.31,z,.12,2.62,.12,zinc)
      lamps.add(-157.8,2.62,z,.28,.38,.28,0xffbe79)
    }
  }
  for(const part of [stone,trim,tubes,globes,lamps,trees])part.commit()
}
