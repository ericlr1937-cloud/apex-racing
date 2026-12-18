import * as T from 'three'
import { mirror } from './crosscut-rig'
import { chassisShadow } from './relay'
import { spiderDriver } from './driver'
import { roadHelmet } from './racing-helmet'
import { car as state, course } from './race'
import { setRoadPose } from './pose'
import { brakeDetail, lampOptics, loadedTyre, wheelSpray } from './close-detail'
import { wetClearcoat } from './wet-finish'

// A few drops clinging to the street camera's front element. The refraction
// uses the resolved HDR mip pyramid so highlights bleed through the meniscus.
export const rainGlass=`
  float scatter(vec2 cell){
    vec3 p=fract(cell.xyx*vec3(.1231,.2461,.1345));
    p+=dot(p,p.yzx+31.32);
    return fract((p.x+p.y)*p.z);
  }
  vec3 droplets(vec3 rgb,vec2 uv){
    if(frame<218.)return rgb;
    vec2 pt=uv*vec2(16.,9.)*1.82;
    vec2 cell=floor(pt);
    float size=scatter(cell+31.);
    vec2 mid=.24+.52*vec2(scatter(cell),scatter(cell+8.));
    vec2 p=fract(pt)-mid;
    p.y+=.076*pow(size,4.)*smoothstep(218.,286.,frame);
    p.y*=max(.74,.94-1.7*p.y);
    float radius=.034+.123*pow(size,4.);
    float weight=1.-smoothstep(radius*.31,radius+.047,length(p));
    weight*=smoothstep(.58,.93,scatter(cell+19.));
    if(weight<.001)return rgb;
    vec2 norm=p/radius;
    vec3 bead=textureLod(source,uv-norm*vec2(.015,.026),3.8).rgb;
    bead*=1.-.42*norm.y;
    return mix(rgb,bead,.61*weight);
  }
`

// Both hero rigs are baked by the garage adapters in metres, nose toward -Z.
export function roadster(scene:T.Scene,car:T.Group,cube:T.Texture,spider:boolean,harbour=false,wet=!harbour) {
  car.traverse(mesh=>{
    if(!(mesh instanceof T.Mesh))return
    const m=mesh.material as T.MeshStandardMaterial
    if(m.name==='paint' && m instanceof T.MeshPhysicalMaterial){
      m.color.setHex(spider?0xffbb09:0x4585ad)
      m.metalness=spider?.36:.59
      m.roughness=.24
      m.clearcoat=.99
      m.clearcoatRoughness=.088
    }else if(!spider&&m.name.startsWith('amdb11_caliper')){
      m.color.setHex(0x9d1309)
      m.metalness=.41
      m.roughness=.235
    }else if(!spider&&m.name.startsWith('amdb11_brake')){
      m.color.setHex(0x807b75)
      m.metalness=.8
      m.roughness=.39
    }else if(!spider&&mesh.name.includes('_wheels_enkeif')){
      m.metalness=.76
      m.color.setHex(0x535557)
      m.roughness=.38
    }else if(m.name==='Rubber' && !harbour && m instanceof T.MeshPhysicalMaterial){
      m.roughness=.49
      m.specularIntensity=.73
      if(!spider)loadedTyre(m)
    }else if(m.name==='glass'){
      m.color.setHex(0x263945)
      m.opacity=spider?.35:.61
      m.roughness=.067
      m.metalness=.42
      m.depthWrite=false
    }else if(m.name==='Tail'||m.name.includes('taillight_top')){
      m.emissive.setHex(0xff1704)
      m.emissiveIntensity=harbour?1.1:2.35
    }else if(/runningY|highbeam/.test(m.name)){
      m.emissive.setHex(m.name.includes('running')?0xffb63c:0xd6efff)
      m.emissiveIntensity=harbour?1.8:5
    }
    if(m.roughness<.4)mirror(m,cube)
    if(wet&&!spider&&m.name==='paint'&&m instanceof T.MeshPhysicalMaterial)wetClearcoat(m,{value:1})
    mesh.castShadow=!m.transparent
    mesh.receiveShadow=true
  })
  const driver=spider?spiderDriver():roadHelmet(false)
  if(spider&&!harbour)lampOptics(car,cube)
  if(!spider&&!harbour)brakeDetail(car,cube)
  if(!spider)driver.position.set(-.36,1.035,.01)
  car.getObjectByName('Chassis')!.add(driver)
  chassisShadow(car).scale.set(.86,.86,1)
  scene.add(car)
  const wheels=['FL','FR','RL','RR'].map(side=>{
    const wheel=car.getObjectByName('Wheel_'+side)!
    const pivot=wheel.parent!
    if(!spider&&!harbour)pivot.position.y=.341
    const contact=chassisShadow(car)
    contact.scale.set(.17,.089,1)
    contact.position.set(pivot.position.x,.009,pivot.position.z)
    return {wheel,pivot,pose:wheel.quaternion.clone()}
  })
  const pose=state(0,0,0)
  return (s:number,d=0)=>{
    let turn=0
    if(harbour){
      pose.s=s
      pose.d=d
      setRoadPose(car,pose)
      turn=Math.atan(2.67/course(s).bendRadius)
    }else{
      car.position.set(d,.001,-s)
    }
    for(const {wheel,pivot,pose:base} of wheels){
      if(pivot.position.z<0)pivot.rotation.y=turn
      wheel.quaternion.copy(base)
      wheel.rotateX(-s/pivot.position.y)
    }
  }
}

// One world-space volume. Wrap along the avenue outside the visible foreground,
// never in screen space. Rain falls between the pavement and the eaves.
export function squall(scene:T.Scene,car:T.Group,airOnly=false,rainStart=-1e4){
  const sprayDetail=airOnly?undefined:wheelSpray(car)
  const pavement=scene.getObjectByName('road') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const material=pavement.material
  material.roughness=.57
  material.defines={...material.defines,RAIN_STREET:1}
  const n=34000,positions=new Float32Array(n*6)
  let seed=75
  function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  for(let i=0;i<n;i++){
    const x=22*rnd()-11,y=22*rnd(),z=126*rnd()-63
    positions.set([x,y,z,x-.017,y+.084,z+.012],i*6)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(positions,3))
  const time={value:0},along={value:0}
  const drops=new T.LineSegments(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time,along,rainStart:{value:rainStart}},
    vertexShader:`
      uniform float time,along,rainStart;
      varying float gain;
      void main(){
        vec3 p=position;
        float tip=mod(float(gl_VertexID),2.);
        p.y=mod(p.y-.084*tip-11.3*time,22.)+.084*tip;
        p.x-=p.y*.202-.017*tip;
        p.z=mod(p.z+along+63.-.012*tip,126.)-63.-along+.012*tip;
        vec4 v=modelViewMatrix*vec4(p,1.);
        gain=.45*smoothstep(.8,3.,-v.z)*(1.-smoothstep(12.,42.,-v.z));
        gain*=smoothstep(rainStart,rainStart+42.,-p.z);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`varying float gain;void main(){gl_FragColor=vec4(.57,.71,.83,gain);}`
  }))
  drops.frustumCulled=false
  scene.add(drops)
  if(!sprayDetail)return (t:number,s:number)=>{time.value=t; along.value=s}
  // Spray leaves the contact patches, expands, then fades in the slipstream.
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')!
  const grad=ctx.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'#fff')
  grad.addColorStop(1,'#fff0')
  ctx.fillStyle=grad
  ctx.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(canvas)
  const plumes=Array.from({length:64},(_,i)=>{
    const spray=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,color:0xb4c5d3}))
    car.add(spray)
    return {spray,side:i%2?1:-1,start:rnd(),drift:rnd(),height:rnd()}
  })
  return (t:number,s:number)=>{
    sprayDetail(t)
    time.value=t
    along.value=s
    for(const {spray,side,start,drift,height} of plumes){
      const a=(start+t*1.79)%1
      spray.position.set(side*(.735+a*(.22+drift)),.064+a*height*.68,1.47+a*6)
      spray.scale.set(.18+1.54*a,.15+a*1.07,1)
      spray.material.opacity=.129*(1-a)**1.67
    }
  }
}
