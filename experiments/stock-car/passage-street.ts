import * as T from 'three'
import { light } from './chasing-light'
import { roadster, squall } from './crosswind'
import { cabin } from './last-frame-cabin'
import { gallery } from './light-gallery'
import { riveGauche } from './rive-gauche'
import { wakeMist } from './wake-mist'
import { wetClearcoat } from './wet-finish'
import { aperture } from './relay'
import { batch, solid, type SetMaps } from './crosscut-set'
import type { Masonry } from './relay-alley'

export type PassageSample = {
  t:number,shot:string,a:number,b:number,da:number,db:number,v:number,w:number,
  camS:number,camX:number,camY:number
}
const ease=T.MathUtils.smootherstep
const point=(s:number,x:number,y:number)=>new T.Vector3(x,y,-s)

function street(t:number){
  const a=18*t+.285*t*t,v=18+.57*t
  const b=a-12.4+1.8*t+1.9/3*Math.log1p(Math.exp(3*(t-4.4)))
  const db=1.55-3.1*(ease(t,2.4,4.65)-ease(t,6.98,9.25))
  return {a,b,da:1.55,db,v,w:v+1.8+1.9/(1+Math.exp(-3*(t-4.4)))}
}

function bridge(t:number){
  // The pressure changes sides under the roof, without a change of leader.
  const a=7+17*t+.26*t*t,v=17+.52*t
  const gap=12.8-6.4*Math.sin(t*Math.PI/12)**2
  return {a,b:a-gap,da:.52+.95*ease(t,8,12),
    db:.52-1.87*(ease(t,1.6,4.8)-ease(t,7,10))+.95*ease(t,8.5,12),
    v,w:v+6.4*Math.PI/12*Math.sin(t*Math.PI/6)}
}

// Two refracting scales attached to the glass. The faster sheet drains from
// the driver's line of sight before the last isolated beads start to run.
export const windscreen=`
  float rnd2(vec2 p) {
    vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  vec3 wetLayer(vec3 rgb,vec2 uv,float freq,float amount,float t){
    vec2 st=uv*vec2(1.77778,1.)*freq;
    vec2 cell=floor(st);
    float k=rnd2(cell+55.);
    float r=.048+.127*k*k;
    vec2 d=fract(st)-.27-.46*vec2(rnd2(cell),rnd2(cell+19.));
    d.y-=.091*k*smoothstep(1.95,3.95,t);
    d.x+=.11*d.y;
    d.y*=.94-.56*d.y;
    float w=(1.-smoothstep(.29*r,r+.052,length(d)))*smoothstep(.0,.13,amount-rnd2(cell+13.));
    vec2 n=clamp(d/r,-1.,1.);
    vec3 lens=textureLod(source,uv-n*vec2(.014,.024),3.4).rgb*(1.-.51*n.y);
    return mix(rgb,lens+.036*max(-n.y,0.),w*.71);
  }
  vec3 sprayOnGlass(vec3 rgb,vec2 uv){
    if(frame<40.||frame>=96.)return rgb;
    float t=(frame+.5)/24.;
    float surge=smoothstep(1.81,2.42,t)*(1.-smoothstep(2.65,3.6,t));
    float mask=smoothstep(.565,.681,uv.y+.075*abs(uv.x-.5))*(1.-smoothstep(.915,1.,uv.y));
    float water=.15+.43*surge+.21*smoothstep(2.,2.5,t);
    vec3 w=mix(rgb,textureLod(source,uv,3.2).rgb,.34*surge);
    w=wetLayer(w,uv,25.,water,t);
    w=wetLayer(w,uv,77.,water*.76,t);
    return mix(rgb,w,mask);
  }
`

// The squall moves in over the far end of the bridge. Both axles reach the
// same boundary in world space, a fraction of a second apart.
function overWater(scene:Parameters<typeof light>[1],sun:T.DirectionalLight){
  const road=scene.getObjectByName('road') as T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>
  const surface=road.material, base=surface.onBeforeCompile
  surface.onBeforeCompile=function(s,r){
    base.call(this,s,r)
    s.fragmentShader=s.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      float film=smoothstep(168.,214.,deck.y+lane*15.-66.);
      diffuseColor.rgb*=1.-.49*film;
      roughnessFactor=mix(roughnessFactor,.225+fine*.22,film);
      metalnessFactor+=.1*film;
    `)
  }
  const rib=batch(scene,new T.BoxGeometry(),solid(0xffffff,.43,.59))
  const glow=batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(3.8,2.7,1.72)}),false)
  for(let z=-157;z>-317;z-=13.44){
    for(const k of [-1,1]){
      const x=k*5.99
      for(const dz of [-.24,.24]){
        rib.add(x,2.24,z+dz,.62,11.2,.075,0x384147)
        rib.add(0,7.54,z+dz,12.41,.61,.075,0x404850)
      }
      rib.add(x,2.24,z,.19,11.2,.49,0x64696a)
      rib.add(x,7.43,z-6.72,.29,.39,13.44,0x424c52)
      rib.add(k*4.96,6.54,z,.38,2.97,.41,0x455159,0,0,-k*.785)
      rib.add(x,3.69,z-6.72,.18,15.06,.23,0x4b5156,0,k*1.103)
      rib.add(x,.49,z,.91,1.1,.98,0x606364)
      for(let h=0;h<3;h++)glow.add(k*5.65,1.32+h*.24,z+.29,.064,.114,.05)
      glow.add(k*2.4,7.19,z,.88,.084,.24)
    }
    rib.add(0,7.55,z,12.38,.13,.48,0x596774)
  }
  // Close the gap under the skyline with the mouth of a second gallery.
  rib.add(0,3.19,-344,26,9.2,5,0x141823)
  rib.add(0,9.51,-322,39,5.4,10,0x676b6f)
  for(const k of [-1,1])rib.add(k*11.65,2.1,-322,12,9.6,10,0x48515a)
  for(let i=0;i<14;i++){
    const h=9+Math.sin(2*i)*3.5+i%3*1.9
    const x=(i-6.5)*12.36,z=-357-3*Math.cos(1.8*i)
    rib.add(x,h*.5,z,12.23,h,12,0x465564)
    for(let j=1;j<=h/2.8;j++)rib.add(x,j*2.8,z,12.33,.43,12.45,0xb0a69d)
  }
  rib.commit()
  glow.commit()
  const fog=scene.fog as T.FogExp2
  const mist=new T.Color(0x91a6b9),cold=new T.Color(0xc9e3ff)
  return (s:number)=>{
    const u=ease(s,136,218)
    fog.color.setHex(0xe9c098).lerp(mist,u)
    fog.density=.0031+.0077*u
    sun.intensity=5.4-4.62*u
    sun.color.setHex(0xffad65).lerp(cold,u)
    scene.environmentIntensity=.27+.12*u
  }
}

export async function passageStreet(wet:boolean,scene:Parameters<typeof light>[1],renderer:T.WebGLRenderer,
    camera:T.PerspectiveCamera,yellow:T.Group,blue:T.Group,maps:SetMaps,stone:Masonry,sun:T.DirectionalLight,sky:T.Texture){
  const solar=light(wet?'rain31':'coast31',scene,sky,sun)
  if(!wet)gallery(scene,maps)
  const mirror=wet?await riveGauche(scene,renderer,maps,stone,[]):undefined
  const probe=()=>new T.CubeCamera(.1,480,new T.WebGLCubeRenderTarget(256,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}))
  const gold=probe(),steel=probe()
  const lead=roadster(scene,yellow,gold.renderTarget.texture,true)
  const follow=roadster(scene,blue,steel.renderTarget.texture,false,false,wet)
  const chassis=blue.getObjectByName('Chassis')!
  const helmet=chassis.children[chassis.children.length-1]
  const glass:T.Mesh[]=[]
  blue.traverse(o=>{if(o instanceof T.Mesh&&o.material.name==='glass')glass.push(o)})
  if(wet)yellow.traverse(o=>{
    if(o instanceof T.Mesh&&o.material instanceof T.MeshPhysicalMaterial&&o.material.name==='paint')
      wetClearcoat(o.material,{value:1})
  })
  const hands=cabin(blue)
  const rim=blue.getObjectByName('Last Frame · cockpit')!
  const wheel=new T.Group()
  wheel.position.copy(rim.position)
  blue.add(wheel)
  const trim:T.Mesh[]=[]
  blue.traverse(o=>{if(o instanceof T.Mesh&&o.name.startsWith('M4xNME_steer_'))trim.push(o)})
  for(const m of trim)wheel.attach(m)
  const front=wet?undefined:overWater(scene,sun)
  const rain=squall(scene,blue,true,wet?-1e4:165)
  const spray=wakeMist(scene,wet?street:bridge,wet?-1e4:178)
  const mist=scene.getObjectByName('wake-mist')
  const pose=wet?street:bridge
  const take:PassageSample[]=[]
  const aim=(eye:T.Vector3,target:T.Vector3,fov:number,roll=0)=>{
    camera.position.copy(eye)
    camera.lookAt(target)
    camera.rotateZ(roll)
    camera.fov=fov
    camera.updateProjectionMatrix()
    return eye.distanceTo(target)
  }
  const layout=(t:number)=>{
    const {a,b,da,db,v,w}=pose(t)
    const n=Math.floor(t*24),p=pose(t-.025),q=pose(t+.025)
    const yawA=-Math.atan2(q.da-p.da,.05*v),yawB=-Math.atan2(q.db-p.db,.05*w)
    const steer=-Math.atan(2.8*(q.db-2*db+p.db)/(.025*w)**2)
    lead(a,da)
    follow(b,db)
    yellow.rotation.y=yawA
    blue.rotation.y=yawB
    for(const side of ['FL','FR'])blue.getObjectByName('Wheel_'+side)!.parent!.rotation.y=steer
    chassis.rotation.z=steer*.051
    chassis.position.y=.0019*Math.sin(1.13*b)+.0011*Math.cos(2.67*b)
    const shot=wet?(n<24?'chase':n<40?'wheel':n<96?'cabin':n<134?'side':n<175?'top':'pass'):
      n<48?'lamp':n<84?'driver':n<126?'reverse':n<168?'pillar':n<216?'tow':'exit'
    const inside=shot==='cabin'
    helmet.visible=!inside
    for(const m of glass)m.visible=!inside
    camera.near=.012
    camera.up.set(0,1,0)
    const readout=pose((n+.5)/24)
    let focus=hands(inside?4.5+(t-40/24)*.7:0,camera,readout.w*3.6,readout.w*204,3,0)
    rim.rotation.z=wheel.rotation.z=steer*10.5
    const jitter=.003*Math.sin(t*42)+.001*Math.sin(t*83)
    switch(shot){
      case 'chase':
        focus=aim(point(b-8.8+1.35*t,-1.41+.52*t,3.7-.51*t),point(b+2.3,.98,.71),30,-.021)
        break
      case 'wheel':
        focus=aim(point(a-2.31+.66*(t-1),da-1.57,.165+.035*(t-1)),point(a-1.41,da-.91,.178),37,.039)
        break
      case 'cabin':
        camera.rotateX(.088+jitter*.3)
        camera.rotateY(-.09-.067*ease(t,2.7,3.74))
        camera.rotateZ(-yawB*.053)
        break
      case 'side': {
        const u=(t-4)*24/38
        focus=aim(point(b+5.8-1.72*u,-4.18,.47+.19*u+jitter),point(b+.85+.77*u,-.27,.69),28+5*u,.036-.05*u)
        break
      }
      case 'top': {
        const u=(t*24-134)/41
        camera.up.set(1,0,-.06)
        focus=aim(point((a+b)/2-1.2,-.81+.86*u,11+3*u),point((a+b)/2,0,.42),37,.037*u)
        break
      }
      case 'pass':
        aim(point(178,-3.47,.31),point(165,1.21,.74),34,-.021)
        focus=6.1+9.2*(1-ease(t,7.38,8.32))
        break
      case 'lamp':
        focus=aim(point(a+2.84+.46*t,da-1.05-.63*t,.48+.121*t+jitter),point(a+1.59-.27*t,da-.68,.58),23+3*t,-.063+.026*t)
        break
      case 'driver':
        focus=aim(point(a-1.32,da+.65,1.68+jitter),point(a+3.1,da-.68,.82),46,-.021)
        break
      case 'reverse':
        focus=aim(point(a-.94,da-1.18,.84+jitter),point(b+.8,db+.39,.65),27,.015)
        break
      case 'pillar': {
        const u=(t-5.25)/1.75
        focus=aim(point(a-1.5-3.8*u,-9.92,1.75+1.25*u),point(a-2.7,-.1,.73),32,-.02)
        break
      }
      case 'tow': {
        const u=(t-7)/2
        focus=aim(point(b+1.74,db-1.54,.51+.28*u+jitter),point(a-.69,da-.46,.79),35+.9*u,.039-.044*u)
        break
      }
      case 'exit': {
        const u=(t-9)/3
        focus=aim(point(b-7-1.8*u,db-2.79-.17*u,1.26+2.44*u*u),point(b+3-.7*u,.76+.22*u,.74),32-2*u,-.025+.004*u)
        break
      }
    }
    return {focus,sample:{t,shot,a,b,da,db,v,w,camS:-camera.position.z,camX:camera.position.x,camY:camera.position.y}}
  }
  for(let i=0;i<(wet?222:288);i++)take.push(layout((i+.5)/24).sample)
  const move=(t:number,_update:boolean,step:number,count:number)=>{
    const {focus,sample}=layout(t)
    const {a,b,shot}=sample
    front?.(b)
    rain(t,b)
    spray(t)
    sun.target.position.set(0,0,-(a+b)/2)
    sun.position.copy(sun.target.position).addScaledVector(solar,92)
    aperture(camera,focus,step,count,shot==='cabin'?.0011:shot==='wheel'?.008:shot==='pass'?.014:undefined)
    if(!step){
      if(mist)mist.visible=false
      for(const [car,capture] of [[yellow,gold],[blue,steel]] as const){
        car.visible=false
        capture.position.copy(car.position)
        capture.position.y+=.92
        capture.update(renderer,scene)
        renderer.shadowMap.autoUpdate=false
        car.visible=true
      }
      if(mist)mist.visible=true
    }
    renderer.shadowMap.autoUpdate=false
    mirror?.(camera)
    renderer.shadowMap.autoUpdate=true
  }
  return {take,move}
}
