import * as T from 'three'
import { batch, label, rng, solid } from './crosscut-set'

const ink=0x19212a, steel=0x38444d, alloy=0x889297, ember=0xe94b20
const zLine=-36

// One opaque transfer covers the original 45 cm chequer strip on Quays.
// Keep the road grain and the four worn wheel tracks in the same decal.
function paint(scene:T.Scene) {
  const map=label(3200,200,g=>{
    g.fillStyle='#eeeade'
    g.fillRect(0,0,3200,200)
    g.fillStyle='#1b1e20'
    for(let i=0;i<80;i++) for(const v of [0,120])
      g.fillRect(i*40,v+40*(i%2),40,40)
    g.fillRect(0,80,3200,5)
    g.fillRect(0,115,3200,5)
    const rand=rng(9347)
    for(let i=0;i<31000;i++){
      g.fillStyle=i%5?'#231e182c':'#d0bfa53c'
      g.fillRect(rand()*3200,rand()*200,1+rand()*3,rand()*5)
    }
    for(const lane of [-1.61,1.61]) for(const tyre of [-.81,.81]){
      const centre=1600+(lane+tyre)*3200/15
      for(let i=0;i<97;i++){
        g.fillStyle=i%7?'#17161612':'#453c3440'
        g.fillRect(centre+36*(rand()+rand()-1),rand()*270-150,1+rand()*3,40+220*rand())
      }
    }
  })
  map.anisotropy=16
  const mat=solid(0xffffff,.87,0,map)
  Object.assign(mat,{polygonOffset:true,polygonOffsetFactor:-1.2,polygonOffsetUnits:-3})
  const line=new T.Mesh(new T.PlaneGeometry(15,.9375).rotateX(-Math.PI/2),mat)
  line.position.set(0,.0075,zLine)
  line.receiveShadow=true
  scene.add(line)
}

// Both faces have their own reading direction. Cut letters and the
// tapered outer checks are drawn without a font or an external image.
function fascia(scene:T.Scene) {
  const map=label(2048,320,g=>{
    const base=g.createLinearGradient(0,0,0,320)
    base.addColorStop(0,'#253039')
    base.addColorStop(1,'#0e141a')
    g.fillStyle=base
    g.fillRect(0,0,2048,320)
    g.transform(1,0,-.245,1,39,0)
    for(const k of [-1,1]) {
      g.fillStyle='#f05223'
      g.fillRect(1024+k*670-23,0,46,320)
      g.fillRect(1024+k*708-5,0,10,320)
      for(let i=0;i<7;i++) for(let j=0;j<5;j++){
        if((i+j)%2)continue
        g.fillStyle=['#afbabd','#96a0a5','#71828b','#52636d','#3a474e','#303b42','#242d36'][i]
        g.fillRect(1024+k*(763+i*64)-32,64*j,64,64)
      }
    }
    g.translate(498,64)
    g.fillStyle='#fff5e1'
    g.fill(new Path2D('M0 192L111 0H190L297 192H223L148 50L74 192Z'))
    g.fillStyle='#ff5725'
    g.fill(new Path2D('M105 192L148 113L190 192Z'))
    g.fillStyle='#fff5e1'
    g.fill(new Path2D('M312 192V0H500Q555 0 555 56V83Q555 137 500 137H378V192Z M378 45V92H470Q489 92 489 72V62Q489 45 470 45Z'),'evenodd')
    g.fill(new Path2D('M578 0H792V44H645V74H774V116H645V148H792V192H578Z'))
    g.fill(new Path2D('M808 0H894L946 60L1000 0H1081L990 93L1087 192H999L944 129L889 192H802L901 94Z'))
  })
  const mat=solid(0xffffff,.45,.08,map)
  mat.emissive.setRGB(.58,.52,.47)
  mat.emissiveMap=map
  const plane=new T.PlaneGeometry(10.24,1.6)
  for(const side of [-1,1]){
    const face=new T.Mesh(plane,mat)
    face.position.set(0,6.79,zLine+side*.592)
    face.rotation.y=side>0?0:Math.PI
    scene.add(face)
  }
}

// A mechanically operated flag on the right-hand timing mast. The
// swivel parks parallel to the barrier until the finishing pass.
function chequer(scene:T.Scene) {
  const joint=new T.Group()
  joint.position.set(11.41,3.22,zLine+1.22)
  scene.add(joint)
  const shaft=new T.Mesh(new T.CylinderGeometry(.036,.036,2.61,12).rotateZ(Math.PI/2),
    solid(0xbbbdba,.34,.61))
  shaft.position.x=-1.28
  const cloth=new T.PlaneGeometry(1,1,30,16)
  const silk=label(768,512,g=>{
    g.fillStyle='#fffbec'
    g.fillRect(0,0,768,512)
    g.fillStyle='#10151b'
    for(let i=0;i<6;i++) for(let j=0;j<4;j++) if((i+j)%2===0)
      g.fillRect(i*128,j*128,128,128)
    g.strokeStyle='#837b6e'
    g.lineWidth=2
    g.setLineDash([5,3])
    g.strokeRect(6,6,756,500)
  })
  const fabric=solid(0xffffff,.87,0,silk)
  fabric.side=T.DoubleSide
  fabric.emissiveMap=silk
  fabric.emissive.setScalar(.27)
  const flag=new T.Mesh(cloth,fabric)
  joint.add(shaft,flag)
  joint.rotation.order='YXZ'
  cloth.boundingSphere=new T.Sphere(new T.Vector3(-1.71,-.48,0),1.56)
  const {position,uv}=cloth.attributes
  if(position instanceof T.BufferAttribute)position.setUsage(T.DynamicDrawUsage)
  const smooth=T.MathUtils.smoothstep
  let previous=NaN
  return (t:number,finishTime:number)=>{
    // Deterministic under arbitrary shutter subsamples, cuts and rewinds.
    const time=T.MathUtils.clamp(t-finishTime,-.52,5)
    if(time===previous)return
    previous=time
    const lift=smooth(time,-.52,-.06)*(1-smooth(time,4.31,5))
    const unfurl=smooth(lift,.16,.91)
    const phase=time*8.62+.32*Math.sin(time*3.23)
    joint.rotation.y=(1-lift)*1.54+lift*.18*Math.cos(phase)
    joint.rotation.z=lift*(.41*Math.sin(phase)-.09)
    flag.visible=unfurl>0
    if(!flag.visible)return
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i), v=(1-uv.getY(i))*unfurl
      const ripple=10*u-14*time+3*v
      const stroke=Math.sin(phase-2.5*v+.4*u)
      position.setXYZ(i,-.96-u*1.56+lift*.16*v*stroke,
        -.033-v*(1.04-lift*(.16+.1*stroke+.043*Math.sin(ripple))),
        v*(.04*Math.sin(17*u)+lift*(.39*stroke+.1*Math.sin(ripple))))
    }
    position.needsUpdate=true
    cloth.computeVertexNormals()
  }
}

export function timingLine(scene:T.Scene):(t:number,finishTime:number)=>void {
  paint(scene)
  fascia(scene)
  const frame=batch(scene,new T.BoxGeometry(),solid(0xffffff,.46,.39))
  const tubes=batch(scene,new T.CylinderGeometry(.5,.5,1,8),solid(0xffffff,.38,.47))
  const lamps=batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(4,3.4,2.7)}),false)
  const box=frame.add
  const span=12.3, low=6.08, high=7.5
  for(const side of [-1,1]){
    const x=side*span
    box(x,.26,zLine,.93,.69,1.5,0x857f75)
    box(x,.64,zLine,.89,.095,1.41,steel)
    for(const s of [-1,1]){
      const z=zLine+s*.48
      for(const offset of [-.32,.32]){
        box(x+offset,4.12,z,.13,6.91,.13,steel)
        box(x+offset,.78,z,.23,.21,.23,alloy)
      }
      for(let i=0;i<6;i++){
        box(x,1.26+1.13*i,z,.073,1.302,.069,steel,0,0,(i%2?1:-1)*.516)
        box(x,1.82+1.13*i,z,.72,.074,.11,ink)
        box(x+.32*s,1.26+1.13*i,zLine,.072,1.48,.072,steel,0,(i%2?1:-1)*.705)
      }
      box(x,2.7,z+s*.086,.73,2.82,.076,ink)
      for(const y of [1.58,1.88,2.18])box(x,y,z+s*.13,.752,.166,.035,ember,0,0,-side*.31)
    }
    // Narrow floodlights, a festoon cable and down-facing timing heads.
    for(const dir of [-1,1]){
      const z=zLine+.49*dir
      let h=low
      for(let i=0;i<14;i++){
        const next=low-.21*Math.sin(Math.PI*(i+1)/14)
        const dx=side*7.1/14
        box(side*5.2+dx*(i+.5),(h+next)/2,z,.515,.026,.026,ink,0,0,Math.atan((next-h)/dx))
        h=next
      }
      for(const d of [5.59,8.2,10.94]){
        const px=d*side
        box(px,5.93,z,.1,.31,.1,alloy)
        box(px,5.75,z,.71,.18,.32,ink,0,-.26*dir)
        lamps.add(px,5.66,z+.05*dir,.62,.041,.23,0xffe5bb,0,-.26*dir)
      }
    }
    const z=zLine+.49*side
    for(const y of [low,high])box(0,y,z,25.32,.126,.128,steel)
    for(let i=0;i<20;i++){
      const px=(i-9.5)*1.23
      tubes.add(px,6.79,z,.086,1.88,.086,steel,0,0,(i%2?1:-1)*.714)
    }
    box(0,6.79,zLine+.55*side,10.34,1.69,.052,ink)
    for(const y of [5.94,7.64])box(0,y,zLine+.573*side,10.37,.042,.094,alloy)
    for(const end of [-1,1]){
      box(end*5.15,6.79,zLine+.574*side,.059,1.67,.079,steel)
      for(const y of [low,high]){
        box(end*span,y,z+.071*side,.83,.29,.044,steel)
        for(const dx of [-.32,.32])for(const dy of [-.081,.081])
          tubes.add(end*span+dx,y+dy,z+.1*side,.044,.034,.044,alloy,0,Math.PI/2)
      }
    }
    // Tie the two truss faces together. Clear the existing street lamps
    // at x=±13.22 and leave the crown open to the sky.
    for(let j=0;j<=20;j++){
      const px=(j-10)*1.23
      box(px,side===1?low:high,zLine,.092,.096,1.05,steel)
    }
    box(side*1.61,6.01,zLine,.18,.18,1,steel)
    box(side*1.61,5.79,zLine,.38,.39,.43,ink)
    tubes.add(side*1.61,5.54,zLine,.21,.16,.21,steel)
    lamps.add(side*1.61,5.61,zLine+.22,.049,.021,.02,0xff6319)
  }
  box(12.02,3.21,zLine+.89,.15,.17,.92,steel)
  box(11.76,3.21,zLine+1.22,.68,.32,.39,ink)
  tubes.add(11.42,3.21,zLine+1.22,.27,.39,.27,ember)
  for(const set of [frame,tubes,lamps])set.commit()
  const update=chequer(scene)
  update(0,Infinity)
  return update
}
