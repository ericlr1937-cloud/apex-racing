import * as T from 'three'
import { light, quay } from './chasing-light'
import { aperture, ramp } from './relay'
import { elapsed, wet } from './weather'
import { type SetMaps } from './crosscut-set'
import { cabin } from './last-frame-cabin'
import { gulls } from './last-frame-gulls'
import { stills,streamer } from './last-frame-camera'
import { flyingLap } from './flying-lap'
import { lookback } from './flying-lap-lookback'
import { point as roadPoint } from './track'
import { clock as pickupTime, retake, runoff } from './passage-pickups'
import { wetClearcoat } from './wet-finish'

const {smoothstep:smooth,lerp}=T.MathUtils
const shutter=13.25
const spot=(s:number,x:number,h:number)=>new T.Vector3(x,h,100-s)
function run(t:number){
  const u=t-2, dt=t-shutter
  const a=32+22*u+.63*u*u
  const b=a+2.95*dt+.115*dt*dt+.44*(t-6.8-ramp(t,6.71,6.89))
  const v=22+1.26*u,w=v+2.95+.23*dt+.44*(1-smooth(t,6.71,6.89))
  const tau=Math.max(0,t-6.75)
  const kick=1.54*Math.exp(-tau*8.3)*Math.sin(tau*21)
  const rpm=w*lerp(7200/29.88,5000/29.6635,smooth(t,6.75,6.9))
  return {a,b,v,w,kick,rpm}
}

function titles(camera:T.PerspectiveCamera,continuous:boolean){
  const plate=document.createElement('canvas')
  plate.width=1920; plate.height=1080
  const c=plate.getContext('2d')!
  const type=(str:string,x:number,y:number,size:number,weight=600,color='#f6f5ef')=>{
    c.font='italic '+weight+' '+size+'px Arial'
    c.fillStyle=color
    c.fillText(str,x,y)
  }
  return (canvas:HTMLCanvasElement,frame:number)=>{
    const t=(frame+.5)/24
    if(continuous&&(t<11.25||t>=13.25))return canvas
    if(t<2.25||t>=4.5&&t<11.25||t>=13.5)return canvas
    c.drawImage(canvas,0,0)
    c.save()
    if(t<4.5){
      const {a,b,v,w}=run(t)
      const mark=(s:number,x:number,speed:number,id:string,number:string,color:string,offset:number)=>{
        const p=spot(s,x,1.3).project(camera)
        const px=(1+p.x)*960,py=(1-p.y)*540
        c.save()
        c.translate(px,py)
        const progress=smooth(t,2.47+offset,2.92+offset)
        c.globalAlpha=progress*(1-smooth(t,4.12,4.46))
        c.shadowColor='rgba(9,10,12,.85)'; c.shadowBlur=9; c.shadowOffsetY=2
        c.lineWidth=2; c.strokeStyle='rgba(255,255,255,.9)'
        c.beginPath(); c.moveTo(0,-8); c.lineTo(0,-57*progress); c.lineTo(33*progress,-90*progress); c.stroke()
        c.fillStyle=color
        c.beginPath(); c.arc(0,-5,5,0,2*Math.PI); c.fill()
        c.translate(42,-84*progress)
        type('P'+number,0,0,27,900,color)
        type(id,47,0,26)
        type(String(Math.round(speed*3.6)),0,-33,58,900)
        type('km/h',108,-35,21)
        c.restore()
      }
      mark(a,-1.61,v,'458','1','#ffca50',0)
      mark(b,1.61,w,'M4','2','#92dcff',.17)
    }else if(t<shutter){
      c.shadowColor='#090909'; c.shadowBlur=4
      c.globalAlpha=.87
      if(continuous)c.globalAlpha*=1-smooth(t,12.66,13.21)
      const lock=smooth(t,11.49,11.94)
      const visor=spot(run(t).b,1.61-.36,1.035).project(camera)
      const x0=lerp(499,(1+visor.x)*960,lock),y0=lerp(521,(1-visor.y)*540,lock)
      const size=lerp(1.17,.67,lock)
      c.save()
      c.translate(x0,y0)
      c.scale(size,size)
      c.lineWidth=3/size
      c.strokeStyle=t>=11.94?'#90f699':'white'
      for(const x of [-1,1])for(const y of [-1,1]){
        c.beginPath(); c.moveTo(x*65,y*62)
        c.lineTo(x*97,y*62)
        c.lineTo(x*97,y*32); c.stroke()
      }
      c.restore()
      if(!continuous){
        type('M     1/2000     F2.8',105,990,33)
        type('AF-C',105,110,32)
        type('ISO 640',1662,990,32)
        type('RAW',1594,110,32)
        type('[ 1 ]',1716,110,34,700,'#ffb25a')
      }
    }else{
      c.fillStyle='#07080a'; c.fillRect(0,0,1920,1080)
    }
    c.restore()
    return plate
  }
}

export async function lastFrame(scene:Parameters<typeof light>[1],renderer:T.WebGLRenderer,
    camera:T.PerspectiveCamera,yellow:T.Group,blue:T.Group,maps:SetMaps,sun:T.DirectionalLight,sky:T.Texture,
    continuous=false,finishRoll=false,pickups=false){
  const solar=light('sprint31',scene,sky,sun)
  scene.fog=new T.FogExp2(0xc99e88,.00161)
  const probe=()=>new T.CubeCamera(.1,499,new T.WebGLCubeRenderTarget(256,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}))
  const gold=probe(),steel=probe()
  const bay=await quay(scene,maps,yellow,gold.renderTarget.texture,blue,steel.renderTarget.texture)
  const water={value:0}
  const key=sun.intensity,tint=sun.color.clone()
  if(pickups){
    const paint=new Set<T.MeshPhysicalMaterial>()
    blue.traverse(o=>{
      if(o instanceof T.Mesh&&o.material instanceof T.MeshPhysicalMaterial&&o.material.name==='paint')
        paint.add(o.material)
    })
    for(const panel of paint)wetClearcoat(panel,water)
  }
  const chassis=blue.getObjectByName('Chassis')!
  const helmet=chassis.children[chassis.children.length-1]
  const glass:T.Mesh[]=[]
  blue.traverse(o=>{if(o instanceof T.Mesh&&o.material.name==='glass')glass.push(o)})
  const hands=cabin(blue)
  const birds=gulls(scene)
  const pennant=streamer(scene)
  const negative=new T.WebGLRenderTarget(2400,1600,{type:T.HalfFloatType,depthBuffer:false})
  const prop=stills(scene,negative.texture,finishRoll||pickups)
  const take=new T.PerspectiveCamera(18,1.5,.06,624)
  const aim=(c:T.PerspectiveCamera,eye:T.Vector3,look:T.Vector3,fov:number,roll=0)=>{
    c.position.copy(eye); c.lookAt(look); c.rotateZ(roll)
    c.fov=fov
    c.updateProjectionMatrix(); c.updateMatrixWorld()
    return eye.distanceTo(look)
  }
  const lap=continuous?flyingLap(scene,camera,yellow,blue,bay.pair!,aim):undefined
  const draining=pickups?runoff(blue):undefined
  const reverse=lap&&(pickups||new URLSearchParams(location.search).get('lookback')==='1')
    ?lookback(yellow,blue,gold.renderTarget.texture):undefined
  const pan=(c:T.PerspectiveCamera,t:number)=>{
    const {a,b}=lap?.motion(t)??run(t)
    if(finishRoll){
      const eye=spot(86,10.4,2.65)
      const subject=roadPoint((a+b)/2,.06,.72)
      const span=3.17+.51*smooth(t,1882/24,1896/24)
      const focal=2*Math.atan(span/eye.distanceTo(subject))*180/Math.PI
      const d=aim(c,eye,subject,focal,-.012)
      return 1/lerp(1/9,1/d,smooth(t,1852/24,1859/24))
    }
    const eye=spot(374.2,10.4,2.65)
    const subject=spot((a+b)/2,.16,.69)
    const near=smooth(t,11.25,13.25)
    const distance=aim(c,eye,subject,lerp(5.4,16.6,near**3)+(continuous?12*smooth(t,13.25,13.54):0),-.017)
    return 1/lerp(1/4.02,1/distance,smooth(t,11.39,11.94))
  }
  const stage=(t:number)=>{
    const shot=lap?.place(t)
    reverse?.pose(pickups?0:shot?.id==='bonnet'?shot.u:undefined)
    const beat=shot??run(t)
    const atMonitor=shot?shot.id==='print'||(finishRoll&&shot.id==='opening')||(pickups&&shot.id==='sprint'):t<2.25||t>=14.5
    const chase=shot?.id==='charge'
    const onboard=t>=4.5&&t<7.5||chase
    elapsed.value=t
    prop.body.visible=atMonitor
    birds(t)
    pennant(t)
    helmet.visible=!onboard
    for(const m of glass)m.visible=!onboard
    if(!shot){
      bay.pair!(beat.a,beat.b)
      chassis.rotation.x=.0016-.009*beat.kick
    }
    const time=(Math.floor(t*24)+.5)/24
    const readout=lap?.motion(time)
    const focus=hands(chase?4.5+1.72*shot.u:t,camera,(readout?.w??run(time).w)*3.6,
      readout?.rpmB??run(time).rpm,readout?.gearB??(t<6.75?2:3),beat.kick)
    yellow.visible=blue.visible=!atMonitor
    sun.target.position.copy(atMonitor?spot(finishRoll||pickups?86:370,10.4,1.5):blue.position)
    sun.position.copy(sun.target.position).addScaledVector(solar,92)
    return {focus,shot,...beat}
  }
  const reflections=(c:T.PerspectiveCamera,update:boolean)=>{
    bay.show(c)
    if(!update||prop.body.visible)return
    for(const [car,capture] of [[yellow,gold],[blue,steel]] as const){
      car.visible=false
      capture.position.copy(car.position); capture.position.y+=.94
      renderer.shadowMap.autoUpdate=!sun.shadow.map
      capture.update(renderer,scene)
      car.visible=true
    }
    renderer.shadowMap.autoUpdate=true
  }
  // The single exposure and the moving viewfinder share the same lens axis,
  // road coordinates and exact time. No captions are burned into the photo.
  function develop(){
    const size=renderer.getSize(new T.Vector2())
    const {width,height}=negative
    const sample=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,samples:4})
    const lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
    const n=36
    const emulsion=new T.MeshBasicMaterial({map:sample.texture,transparent:true,opacity:1/n,
      blending:T.AdditiveBlending,depthTest:false,depthWrite:false})
    const screen=new T.Mesh(new T.PlaneGeometry(2,2),emulsion)
    renderer.setRenderTarget(negative)
    renderer.clear()
    for(let i=0;i<n;i++){
      const t=(finishRoll?1883/24:shutter)+((i+.5)/n-.5)/2000
      stage(t)
      const distance=pan(take,t)
      aperture(take,distance-.59,i,n)
      reflections(take,i===0)
      renderer.setRenderTarget(sample)
      renderer.render(scene,take)
      renderer.setRenderTarget(negative)
      renderer.autoClear=false
      renderer.render(screen,lens)
      renderer.autoClear=true
    }
    renderer.setRenderTarget(null)
    renderer.setSize(width,height,false)
    emulsion.map=negative.texture
    emulsion.opacity=1
    emulsion.blending=T.NoBlending
    renderer.render(screen,lens)
    const photo=renderer.domElement.toDataURL('image/jpeg',.99).split(',')[1]
    renderer.setSize(size.x,size.y,false)
    sample.dispose()
    screen.geometry.dispose()
    emulsion.dispose()
    return photo
  }
  const photo=pickups?'':develop()
  const move=(t:number,update:boolean,step:number,count:number)=>{
    // Camera memory, the pan at the second pass, and review on the same body.
    if(finishRoll)t=t<54/24?t:t<99/24?t+1798/24:(1984+58*(24*t-99)/86)/24
    if(pickups){
      t=pickupTime(t*24)
      water.value=t<415/24?1:0
      wet.value=1-smooth(t,374/24,414/24)
      const lightBreak=smooth(t,374/24,408/24)
      sun.intensity=key*(.13+.87*lightBreak)
      sun.color.setHex(0xcfe4fa).lerp(tint,lightBreak)
    }
    camera.near=.012
    camera.up.set(0,1,0)
    const beat=stage(t)
    const {a,b}=beat
    let focus=beat.focus
    if(pickups){
      draining!(t,lap!.motion(t).w,wet.value)
      if(prop.body.visible)prop.pose(2,camera)
      focus=retake(t,camera,aim,yellow,blue,a,b,prop.body)
    }else if(prop.body.visible){
      focus=prop.pose(beat.shot?.id==='print'?14.5+3.5*beat.shot.u:t,camera)
    }else if(finishRoll){
      focus=pan(camera,t)
    }else if(beat.shot&&(t<2.25||t>=13.5)){
      if(reverse&&beat.shot.id==='bonnet')focus=reverse.mount(camera,beat.shot.u)
      else if(beat.shot.id!=='charge')focus=beat.shot.angle()
    }else if(t<4.5){
      const u=(t-2.25)/2.25
      focus=aim(camera,spot((a+b)*.5+10-8*u,13+2*u,25-5*u),spot((a+b)*.5,0,.4),37,-.047+.036*u)
    }else if(t>=7.5&&t<9.25){
      const u=smooth(t,7.65,8.46),whip=smooth(t,8.72,9.31)
      focus=aim(camera,spot(207,-8.8,.39),spot(201+13*whip,-4+3.1*u,.66+.35*u),36)
      focus=lerp(6.06,10.2,smooth(t,7.96,8.36))
    }else if(t>=9.25&&t<11.25){
      const u=(t-9.25)/2
      focus=aim(camera,spot(a+.39,-.55,.87+.08*u),spot(b+1.02,.88,.66),20+6*u,-.036+.051*u)
    }else if(t>=11.25&&t<13.5){
      focus=pan(camera,t)
    }else if(t>=13.5){
      const u=t-13.5
      focus=aim(camera,spot(363,8.87,1.26),spot(b-1.36,.7,.83),30-22*smooth(u,0,1),.018)
    }
    // Reduce the pupil radius by 16x for the driver's wide angle, keeping
    // the projected view of the cluster and the road legible in one shot.
    const stop=t>=4.5&&t<6.25||beat.shot?.id==='charge'?16:t>=11.25&&t<12?2:1
    // Keep the pupil fixed during the rack from the visor to the grille.
    const pupil=reverse&&beat.shot?.id==='bonnet' ? .0115 : undefined
    aperture(camera,focus,step,count*stop*stop,pupil)
    reflections(camera,update)
  }
  return {move,imprint:titles(camera,continuous),photo,take:lap?.take}
}
