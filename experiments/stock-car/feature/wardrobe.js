import * as T from 'three'
import palm from './palm.json'
import {mat,group,mesh,tube,line,PI,sin,cos,sat,smooth,canvas} from './unit.js'

// CC0 anatomical hand. Preserve the carpal surface while curving the metacarpals
// and finger joints towards the palm. Local +X is the direction of reaching.
export function palmMesh(parent,glove=false,bend=.19,sleeved=false){
 const data=[],col=[]
 const skin=new T.Color(glove?0x25282b:0xb57458),joint=new T.Color(glove?0x10131a:0x934832)
 for(let [x,y,z] of palm.v){
  const thumb=x>.046&&z>-.124&&(y>.013||x>.063||z>-.08)
  const dist=-z*.887,u=Math.max(dist-.075,0)
  let a=dist,h=-y*.77+.003,b=-x*.806
  if(thumb){
   const f=smooth((x-.043)*23);b+=.016*f
   a+=.009*f;h-=.007*f
  }else if(u>.0001){
   const radius=.12/bend,ang=u/radius
   a=.075+(radius+h)*sin(ang);h=(radius+h)*cos(ang)-radius
  }
  const weight=smooth((dist-.09)/.061)
  h+=weight*(.012+.144*(x-.012))
  b+=.001
  if(sleeved && a<.016) {
   const w=smooth((.016-a)/.052)
   a=Math.max(-.018,a)
   h-=.031*w*(bend<3?1:-.07)
   b+=.024*w*(bend>3?1:0)
   if(bend<3){b*=1-.57*w;h*=1-.55*w}
  }
  data.push(a,h,b)
  let f=.27*smooth((dist-.063)/.022)+.28*smooth((dist-.138)/.032)
  f+=.13*(sin(210*dist)+sin(98*dist+25*y))+.1*sin(177*x)
  col.push(...skin.clone().lerp(joint,sat(f)).toArray())
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(data,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
 geo.setIndex(palm.f);geo.computeVertexNormals()
 const surface=mat(0xffffff,glove?.61:.49,glove?.05:.01,{vertexColors:true,side:T.DoubleSide})
 textile(surface,glove?1:.26)
 const hand=mesh(parent,geo,surface)
 if(sleeved&&bend>3)hand.name='Shutter grip'
 if(sleeved&&bend<3)hand.name='Lens support'
 return hand
}

// In the camera frame the grip is on +Z and the lens points along +X.
// Wrap each digit's cross section about the rounded leading corner. The
// index needs a shorter radius so its pad lands on the shutter at (29,45,66) mm.
function shutterGrip(hand){
 const geometry=hand.geometry,pts=geometry.attributes.position
 hand.updateMatrix()
 for(let i=0;i<palm.v.length;i++){
  const [x,y,z]=palm.v[i],d=-z
  const thumb=smooth(d/.039)*smooth((x+.004-.45*d)/.026)
  const index=smooth((d-.096)/.037)*smooth((x-.022)/.009)
  const wrist=smooth((.026-d)/.061)
  const depth=.111-.006*smooth(d/.097)
  const finger=.025-.004*index
  const a=.81*Math.max(0,d-.104)/finger
  const natural=.011*smooth((d-.14)/.047)+.01*smooth((-x-.022)/.013)*smooth((d-.064)/.08)
  const radius=finger-.79*(y-natural)
  const u=.026+.77*Math.min(0,d-.104)+radius*sin(a)
  const v=.008+.79*x-.043*(1-smooth((d+.008)/.102))+.005*index-.007*index*smooth((d-.151)/.037)
  const w=depth+radius*cos(a)-finger
  // Bend the thumb behind the rear control wheel, with a separate
  // orientation from the fingers and a continuous transition at the web.
  const offset=x-.54*d-.027
  const tx=-.062-.87*(y-.022)+.81*Math.max(0,.086-d)
  const ty=.009+.43*(d-.095)+.87*offset
  const tz=.078-.72*(d-.095)+.56*offset
  pts.setXYZ(i,(1-wrist)*(u+(tx-u)*thumb)-.043*wrist,
   v+(ty-v)*thumb-.018*wrist+.006*smooth((-x-.023)/.016)*smooth((d-.1)/.049),w+(tz-w)*thumb)
 }
 // Relax the shared web only. Leave the shutter and rear dial contacts fixed.
 const web=new Map()
 for(const [i,[x,,z]] of palm.v.entries()){
  if(z>-.081&&x>.008&&x<.062)web.set(i,new Set())
 }
 for(let i=0;i<palm.f.length;i+=3){
  const face=palm.f.slice(i,i+3)
  for(const a of face)for(const b of face)if(a!==b)web.get(a)?.add(b)
 }
 for(let step=0;step<6;step++){
  const prev=pts.array.slice()
  for(const [i,neighbors] of web){
   if(!neighbors.size)continue
   for(let k=0;k<3;k++){
    let sum=0
    for(const j of neighbors)sum+=prev[3*j+k]
    pts.array[3*i+k]=.45*prev[3*i+k]+.55*sum/neighbors.size
   }
  }
 }
 hand.material.roughness=.61
 geometry.applyMatrix4(hand.matrix.clone().invert())
 geometry.computeVertexNormals()
}

// In camera space the lens runs along X. Keep the thumb on the near side
// and curl the other four fingers underneath and around the opposite side.
function supportLens(hand){
 const geo=hand.geometry,pts=geo.attributes.position
 hand.updateMatrix()
 for(let i=0;i<palm.v.length;i++){
  const [x,y,z]=palm.v[i]
  const d=Math.max(-.015,-z*.887)
  const thumb=smooth(d/.057)*smooth((x-.022-.023*smooth((d-.035)/.042))/.016)*(1-smooth((d-.104)/.027))
  // A separate rigid frame for the thumb preserves its cross section.
  // Folding it on the finger cylinder as well would flatten the tip.
  const tx=.09+.924*(x-.08)-.35*(z+.09)
  const ty=-.026-.924*(z+.09)-.35*(x-.08)
  const tz=-.058+.89*(y-.022)
  const u=(.055+.038*smooth(d/.112)+x*.76)*(1-thumb)+tx*thumb
  const angle=-.79+12.18*d+(.23+1.3*x)*smooth((d-.11)/.054)
  const barrel=.057+.006*smooth((u-.052)/.065)+.004*smooth((-x-.01)/.03)
  const thick=y-.003-.011*smooth((d-.114)/.049)
  const radius=barrel-.74*thick+.034*(1-smooth((d+.011)/.062))
  const surface=.044+.006*smooth((u-.061)/.01)+.004*smooth((u-.119)/.01)
  const v=-radius*cos(angle)*(1-thumb)+ty*thumb
  const w=radius*sin(angle)*(1-thumb)+tz*thumb
  const contact=Math.max(1,surface/Math.hypot(v,w))
  const wrist=smooth((z-.002)/.075)
  pts.setXYZ(i,u+(.064-u)*wrist,v*contact-.03*wrist,w*contact+.009*wrist)
 }
 geo.applyMatrix4(hand.matrix.clone().invert())
 geo.computeVertexNormals()
}
export function sleeve(p,dark=false){
 const g=group(p)
 palmMesh(g,dark,dark?.65:.25).position.x=-.084
 const cloth=mat(dark?0x111416:0x26232a,.78,.01)
 textile(cloth,.96)
 tube(g,cloth,[-.41,.013,0],[-.107,-.004,0],.071,.045,32)
 for(let i=0;i<5;i++)tube(g,cloth,[-.164+i*.011,.001,0],[-.154+i*.011,.001,0],.053,.051,32)
 return g
}
function textile(m,weight){
 m.customProgramCacheKey=()=> 'material-weave-v1-'+weight
 m.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 restCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n restCoord=position;')
  shader.fragmentShader='varying vec3 restCoord;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec3 w=restCoord;float freq=clamp(1.-length(fwidth(w))*214.,0.,1.);
    float weave=sin((w.x+w.z)*3477.+.41*sin(w.y*5623.))*cos(w.y*4027.);
    float grain=fract(sin(dot(floor(w*2600.),vec3(12.42,53.81,44.31)))*4925.45)-.5;
    diffuseColor.rgb*=1.+${weight.toFixed(3)}*(freq*(.16*weave+.38*grain)+.047*sin(w.y*198.+sin(w.x*38.+w.z*53.)*1.6)+.045*sin(w.z*97.+w.y*52.));`)
 }
}

// The moving strap has four vertices per transverse row, with the two
// narrow outer strips acting as the selvage. UVs stay fixed as it flexes.
function webbing(strap){
 const geo=strap.geometry
 const n=geo.attributes.position.count
 const uv=[]
 for(let i=0;i<n;i++)uv.push([0,.059,.941,1][i%4],Math.floor(i/4)/(n/4-1)*8)
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 const map=canvas(96,256,ctx=>{
  ctx.fillStyle='#b21e14';ctx.fillRect(0,0,96,256)
  for(let i=0;i<256;i+=4){
   ctx.fillStyle='#7b1610';ctx.fillRect(0,i,96,1)
   ctx.fillStyle='#da4331';ctx.fillRect(0,i+1,96,1)
  }
  for(const x of [0,89]){
   ctx.fillStyle='#4a1816';ctx.fillRect(x,0,7,256)
   ctx.fillStyle='#dc6640'
   for(let j=0;j<256;j+=12)ctx.fillRect(x+2,j,3,8)
  }
 })
 map.wrapT=T.RepeatWrapping
 strap.material=new T.MeshStandardMaterial({map,roughness:.74,side:T.DoubleSide})
}

function jacket(trunk){
 const seam=mat(0x2b2e32,.73,.015)
 for(const o of trunk.children){
  if(o.isMesh && o.material.vertexColors && o.material.side===T.DoubleSide){
   webbing(o)
  }else if(o.material?.color.getHex()===0xc6815f){
   // The moving head already includes the upper neck. Recess the fixed
   // insert so it cannot break through under the jaw during the turn.
   const p=o.geometry.attributes.position
   for(let i=0;i<p.count;i++){
    const y=p.getY(i),k=1-.55*smooth((y-.538)/.057)
    p.setXYZ(i,.022+(p.getX(i)-.022)*k,y,p.getZ(i)*k)
   }
   o.geometry.computeVertexNormals()
  }else if(o.isGroup && !o.name){
   const panel=o.children.find(m=>m.material?.color.getHex()===0x12151c)
   if(!panel)continue
   // The arm pattern in cast.js has twenty samples around each sleeve.
   const geo=panel.geometry,p=geo.attributes.position
   const rows=28,stride=20
   if(p.count<rows*stride || p.getY(0)>-.08 || p.getY((rows-1)*stride)<1)continue
   const side=Math.sign(o.position.z)
   const stitch=[]
   for(let i=0;i<rows*stride;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x)
    const fold=.096*sin(37*y+2.7*sin(a+.4))+.053*cos(24*y-3.7*cos(a*2))
    const w=1+fold*(.52+.48*cos(a+26*y))+.034*sin(6*a+6*y)
    p.setXYZ(i,x*w,y,z*w)
    if(i%stride===(side===1?4:16)&&y>.04&&y<.94)stitch.push([x*w*1.006,y,z*w*1.006])
   }
   geo.computeVertexNormals()
   if(stitch.length>2)line(o,seam,stitch,.00136)
  }
 }
}

function routeStrap(g,cam){
 const trunk=cam.parent,inv=new T.Matrix4(),p=new T.Vector3()
 const strap=trunk.children.find(o=>o.isMesh&&o.material.map&&o.geometry.attributes.position.count===148&&o.geometry.attributes.position.getZ(147)>0)
 if(!strap)return
 const buf=strap.geometry.attributes.position
 for(const action of ['act','kneel','walk']){
  const pose=g.userData[action]
  g.userData[action]=(...args)=>{
   pose(...args)
   cam.updateMatrix()
   inv.copy(cam.matrix).invert()
   // Keep the top edge by the eyelet, clear the thumb knuckle, then
   // let the lower length return to its animated drape over the sleeve.
   for(let j=36;j>=22;j--){
    const t=(36-j)/14,w=1-smooth((t-.55)/.45)
    for(let k=0;k<4;k++){
     const i=4*j+k,side=[-.01,-.0088,.0088,.01][k]
     p.fromBufferAttribute(buf,i).applyMatrix4(inv)
     const spread=smooth(12*t)
     p.x+=w*(-.046-.029*spread-.036*t+side*(.5+spread)-p.x)
     p.z+=w*(.092+.086*spread+.098*t+side*(.6-spread)-p.z)
     p.applyMatrix4(cam.matrix)
     buf.setXYZ(i,p.x,p.y,p.z)
    }
   }
   buf.needsUpdate=true
   strap.geometry.computeVertexNormals()
   strap.geometry.computeBoundingSphere()
  }
 }
}
export function fit(g){
 const reach=g.getObjectByName('Reaching hand')
 if(reach){
  const grip=g.getObjectByName('Shutter grip')
  if(grip)shutterGrip(grip)
  const support=g.getObjectByName('Lens support')
  if(support)supportLens(support)
  const camera=g.getObjectByName('Camera mount')
  if(camera){jacket(camera.parent);routeStrap(g,camera)}
  reach.clear()
  palmMesh(reach,false,.16)
  const cuff=mat(0x111214,.67,.07)
  for(let i=0;i<4;i++)tube(reach,cuff,[-.036+i*.008,.001,0],[-.028+i*.008,.001,0],.047,.048,28)
 }
 const items=new Map()
 g.traverse(o=>{
  if(!o.isMesh||!o.material?.color)return
  let m=o.material,key=m.color.getHex()
  if(![0x12151c,0x252d37,0x34383f,0xd62e1e,0xffb510,0xc6815f,0x202330].includes(key))return
  const shell=reach&&(key===0x12151c||key===0x202330)&&o.parent.name!=='Camera mount'
  const id=shell?key:m
  if(!items.has(id)){
   const skin=key===0xc6815f
   const sub=shell?new T.MeshPhysicalMaterial({color:0x171b21,sheen:.09,
      sheenColor:0x63798b,sheenRoughness:.68}):m.clone()
   sub.roughness=skin?.53:shell?.73:.71
   if(skin)sub.color.setHex(reach?0x774334:0xb57156)
   textile(sub,skin?.36:1);items.set(id,sub)
  }
  o.material=items.get(id)
 })
 return g
}
