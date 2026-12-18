import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { stamp } from './track'

// A strip of team fabric caught on the near edge of the marshal's opening.
// It crosses the line of sight when the photographer picks up the car.
export function streamer(scene:T.Scene){
  const weave=stamp(960,300,c=>{
    c.fillStyle='#11234b'; c.fillRect(0,0,960,300)
    for(const [i,color] of ['#279ada','#204dd6','#d33132'].entries()){
      c.fillStyle=color
      for(const l of [0,900]) c.fillRect(l,100*i,60,100)
    }
    c.fillStyle='#dbe1e8'
    c.font='italic 900 192px Arial'
    c.fillText('M4',325,218)
    c.font='italic bold 46px Arial'
    c.fillText('RACING',616,188)
    c.fillRect(620,119,227,9)
    c.strokeStyle='#b7c4cb';c.lineWidth=3;c.setLineDash([7,6])
    for(const y of [10,290]){
      c.beginPath(); c.moveTo(0,y); c.lineTo(960,y); c.stroke()
    }
    for(let i=0;i<960;i+=3){
      c.fillStyle='rgba(0,0,0,.15)'; c.fillRect(i,0,1,300)
    }
  })
  const mesh=new T.PlaneGeometry(.53,.166,48,12)
  const ribbon=new T.Mesh(mesh,new T.MeshStandardMaterial({map:weave,roughness:.9,side:T.DoubleSide}))
  const pole=new T.Mesh(new T.CylinderGeometry(.012,.012,2.7,16),new T.MeshStandardMaterial({color:0x44444d,metalness:.6}))
  pole.position.set(10.40,1.35,-270.16)
  ribbon.rotation.y=Math.PI-.14
  ribbon.position.set(10.139,2.596,-270.20)
  const pos=mesh.getAttribute('position'),uv=mesh.getAttribute('uv')
  scene.add(ribbon,pole)
  return (t:number)=>{
    for(let i=0;i<pos.count;i++){
      const u=uv.getX(i),v=uv.getY(i)
      const q=u*11-t*12+v*.6
      pos.setZ(i,u*(.036*Math.sin(q)+.025*Math.cos(q*1.65)))
      pos.setY(i,(v-.5)*.166+u*(.055*Math.sin(5.8*t-u*3)+.009*Math.cos(q)-.049))
    }
    pos.needsUpdate=true
    mesh.computeVertexNormals()
  }
}

// Model-space units are millimetres. The rear monitor takes a linear scene
// exposure straight from the trackside camera, before the video overlay.
export function stills(scene:T.Scene, negative:T.Texture, passage=false, live=false, panShutter?:number){
  const body=new T.Group()
  scene.add(body)
  body.scale.setScalar(.001)
  body.rotation.order='YXZ'
  const grain=stamp(256,256,c=>{
    const a=c.getImageData(0,0,256,256)
    let seed=378
    for(let k=0;k<a.data.length;k+=4){
      seed=(seed*16807)%2147483647
      a.data[k]=a.data[k+1]=a.data[k+2]=seed%254
      a.data[k+3]=255
    }
    c.putImageData(a,0,0)
  })
  grain.colorSpace=T.NoColorSpace
  const steel=(color:number,metalness=.45,roughness=.46)=>
    new T.MeshStandardMaterial({color,metalness,roughness,bumpMap:grain,bumpScale:.18})
  const cast=steel(0x333539), knurl=steel(0x202025,.18,.67), ring=steel(0x63636b,.72,.27)
  const gum=steel(0x15161b,.06,.75),contact=steel(0x0b0d10,.14,.35)
  const place=(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number)=>{
    const o=new T.Mesh(g,m)
    body.add(o)
    o.position.set(x,y,z)
    return o
  }
  const block=(x:number,y:number,z:number,w:number,h:number,d:number,r:number,m:T.Material)=>
    place(new RoundedBoxGeometry(w,h,d,3,r),m,x,y,z)
  const disc=(x:number,y:number,z:number,r:number,d:number,m:T.Material)=>{
    const o=place(new T.CylinderGeometry(r,r,d,64),m,x,y,z)
    o.rotation.x=Math.PI*.5
    return o
  }
  const label=(x:number,y:number,z:number,w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void)=>{
    const map=stamp(Math.round(w*15),Math.round(h*15),c=>{c.scale(15,15); draw(c)})
    return place(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,y,z)
  }
  const lettering=(word:string,x:number,y:number,z:number,height=2.5)=>{
    const w=word.length*height
    return label(x,y,z,w,height*1.6,c=>{
      c.font='bold '+height+'px Arial'
      c.fillStyle='#c6c6c7'
      c.textAlign='center'
      c.fillText(word,w/2,1.14*height)
    })
  }
  block(8,1,-24,148,87,44,7,cast)
  block(-1,35,-29,62,48,52,8,knurl)
  block(-1,40,0,48,31,18,8,gum)
  block(-1,40,7,36,23,8,4,contact)
  block(-1,40,11,29,17,1,1,ring)
  block(60,-5,-28,44,75,70,12,knurl)
  for(const z of [-64,-91,-122,-161])disc(-2,4,z,41,32,z===-91?knurl:cast)
  for(const z of [-52,-81,-86,-99,-137,-155])disc(-2,4,z,41.3,.92,ring)
  block(-9,-6,1,97,65,9,2,contact)
  block(-9,-6,5,95,63,3,1,ring)
  block(-9,-6,6.2,94.3,62.4,1.2,.55,gum)
  block(-9,-5,6.9,88,56,.6,.22,contact)
  const display=place(new T.PlaneGeometry(79.5,53),new T.MeshBasicMaterial({map:negative,color:0xffffff}),-9,-5,7.35)
  const status=(review:boolean)=>label(-9,-5,7.48,80,54,c=>{
    if(!review){
      const g=c.createLinearGradient(0,0,46,60)
      g.addColorStop(0,'#242931')
      g.addColorStop(.48,'#121922')
      g.addColorStop(1,'#06080d')
      c.fillStyle=g
      c.fillRect(0,0,80,54)
    }else{
      c.fillStyle='rgba(2,5,9,.72)'
      c.fillRect(0,0,80,6.6)
      c.fillRect(0,47.5,80,6.5)
    }
    c.fillStyle='#e6edf2'
    c.font='bold 3.4px Arial'
    c.fillText(review&&!live?'▶   100 – 0471':'M    •    AF-C',2,4.7)
    c.font='bold 3px Arial'
    c.fillText('RAW',47,4.6)
    c.strokeStyle='#dae0e7'
    c.lineWidth=.31
    c.strokeRect(59,1.9,6,2.85)
    c.fillRect(59.55,2.35,3.9,1.95)
    c.fillRect(65.38,2.75,.43,1.1)
    c.fillStyle='#ff9447'
    c.fillText(review&&!live?'[ 0 ]':'[ 1 ]',70,4.6)
    if(live&&review){
      c.strokeStyle='rgba(244,248,251,.78)'
      c.lineWidth=.28
      for(const x of [-1,1])for(const y of [-1,1]){
        c.beginPath()
        c.moveTo(40+x*4,27+y*3)
        c.lineTo(40+x*6,27+y*3)
        c.lineTo(40+x*6,27+y*1.5)
        c.stroke()
      }
    }
    if(!review){
      c.strokeStyle='#69737e'
      for(const y of [7,46.7]){
        c.beginPath(); c.moveTo(1.5,y); c.lineTo(78.5,y); c.stroke()
      }
      c.strokeStyle='#ff9447'
      c.lineWidth=.7
      c.beginPath()
      c.moveTo(12,15); c.lineTo(22,15); c.lineTo(26,19); c.lineTo(26,34); c.lineTo(12,34); c.closePath(); c.stroke()
      for(let x=14;x<21;x+=2)c.fillRect(x,16.7,1.1,3.7)
      c.font='bold 4.3px Arial'
      c.fillText(passage?'FRAME LEFT':'SHOTS LEFT',32,40.8)
      c.fillStyle='#f5f2e6'
      c.font='bold 26px Arial'
      c.fillText('1',38,33.5)
      c.fillStyle='#92a2b3'
      c.font='bold 2.5px Arial'
      c.fillText('SD',17,31)
    }
    c.fillStyle='#e1e7f3'
    c.font='bold 3.62px Arial'
    c.fillText(panShutter && review ? '1/'+panShutter+'         F5.6        ±0.0        ISO 250'
      : '1/2000       F2.8        ±0.0        ISO 640',3,52.2)
  })
  const ready=status(false),review=status(true)
  lettering('APEX',-9,-35.06,6.95,2.53)
  for(const [x,y,r,name] of [[-48,32,4,'MENU'],[-33,32,4,'C1'],[33,33,4.7,'AF-ON'],[47,12,4,'Fn'],[46,-29,4,'▶'],[64,-29,4,'C2']] as const){
    disc(x,y,4,r+1,7,contact)
    disc(x,y,7.65,r,2,cast)
    lettering(name,x,y,8.71,name.length>3?2.17:2.78)
  }
  disc(56,-8,6,14.6,4,contact)
  disc(56,-8,8,13.5,2.8,ring)
  disc(56,-8,9.3,13.1,2.3,cast)
  disc(56,-8,11,5.9,2,contact)
  disc(56,-8,12,5.2,2,cast)
  lettering('SET',56,-8,13.1,2.4)
  lettering('DISP',56,.98,10.61,2.18)
  for(let i=0;i<88;i++){
    const a=i*2*Math.PI/88
    block(56+13.44*Math.sin(a),-8+13.44*Math.cos(a),9.68,.66,1.72,2,.19,knurl).rotation.z=-a
  }
  for(const x of [54,-41]){
    const dial=place(new T.CylinderGeometry(14,14,9,66),cast,x,46,-14)
    for(let i=0;i<70;i++){
      const a=i*2*Math.PI/70
      block(x+14*Math.sin(a),46,-14+14*Math.cos(a),.82,7.6,1,.28,knurl).rotation.y=a
    }
    dial.rotation.y=.4
  }
  for(const x of [-60,76])for(const y of [24,-30]){
    disc(x,y,3,1.7,1,ring)
    for(const a of [.65,2.22])block(x,y,3.5,.4,2,.31,.1,gum).rotation.z=a
  }
  // A battered, slightly crooked piece of team tape gives the owner away.
  const tape=label(46,24,9.1,28,10,c=>{
    c.fillStyle='#e7e2cd'
    c.fillRect(.3,.3,27.4,9.4)
    c.transform(1,0,-.33,1,4,0)
    for(const [i,col] of ['#4cb0ed','#14357a','#c63437'].entries()){
      c.fillStyle=col; c.fillRect(2.52*i,1.1,2.52,7.8)
    }
    c.font='1000 9px Arial'
    c.fillStyle='#11151f'; c.fillText('M4',8.5,8.35)
  })
  tape.rotation.z=.099
  tape.visible=!passage
  const strap=block(86,-36,-4,16,120,4,1,steel(0x1c4970,.07,.73))
  strap.rotation.z=.09
  const edge=block(79.6,-36,-1.8,.96,117,.45,.18,steel(0x9d3447))
  edge.rotation.z=.09
  const cloth=steel(0x22232b,.12,.81)
  const thumb=block(86,10,15,26,57,23,11,cloth)
  const index=block(77,41,-42,23,20,60,9.9,cloth)
  index.rotation.z=.22
  const bounce=new T.PointLight(0xffd9b6,.027,.36,2)
  body.add(bounce)
  bounce.position.set(-70,105,72)
  return {body,pose:(t:number,camera:T.PerspectiveCamera,anchor?:T.Vector3,bearing?:number)=>{
    const end=t>14, u=end?T.MathUtils.smoothstep(t,14.5,18):T.MathUtils.smoothstep(t,0,2.25)
    ready.visible=!end
    display.visible=review.visible=end
    body.position.set(10.4,2.65,passage?14:-274.2)
    if(anchor)body.position.copy(anchor)
    body.rotation.set(-.13+.035*u,(bearing??(passage?2.59:2.39))+.022*Math.sin(t*3),-.05+.037*u,'YXZ')
    thumb.rotation.z=.43+.18*u
    thumb.position.x=81-7*u
    body.updateMatrixWorld()
    const local=(x:number,y:number,z:number)=>body.localToWorld(new T.Vector3(x,y,z))
    const look=local(end?-10:23-34*u,end?-5:13-15*u,7)
    camera.position.copy(end?local(-43+36*u,19-17*u,198-75*u):local(106-80*u,59-39*u,146+41*u))
    camera.lookAt(look)
    camera.rotateZ(end?.03*(1-u):-.085+.07*u)
    camera.fov=end?26.5-1*u:26.8
    camera.updateProjectionMatrix()
    const focus=end?look:local(48-56*u,24-26*u,8)
    return camera.position.distanceTo(focus)
  }}
}
