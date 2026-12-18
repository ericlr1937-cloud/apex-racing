import * as T from 'three'
import {batch,solid,type SetMaps} from './crosscut-set'
import {aperture,chassisShadow,ramp} from './relay'
import {fitFormulaHelmet,removeBakedHelmet} from './racing-helmet'
import {preparePortrait} from './mclaren'
import {stills} from './last-frame-camera'
import {evening} from './sunset'
import {pudong} from './pudong'
import {rival} from './impulse/rival'

type World=T.Scene & {environmentIntensity:number,environmentRotation:T.Euler,backgroundRotation:T.Euler}
type XYZ=[number,number,number]
const smooth=T.MathUtils.smoothstep
const trigger=241.5

function embankment(scene:T.Scene,maps:SetMaps){
  const asphalt=maps.grit.clone(), normal=maps.normal.clone()
  asphalt.repeat.set(2,94)
  normal.repeat.set(3,143)
  const road=new T.Mesh(new T.PlaneGeometry(17,800),new T.MeshStandardMaterial({
    map:asphalt,normalMap:normal,normalScale:new T.Vector2(.39,.39),roughness:.64,color:0xb4bac2
  }))
  road.rotation.x=-Math.PI/2
  road.position.x=2.5
  road.receiveShadow=true
  scene.add(road)
  const box=new T.BoxGeometry()
  const deck=batch(scene,box,solid(0xffffff,.68,.05,maps.wall))
  const zinc=batch(scene,box,solid(0xffffff,.39,.56))
  const paint=batch(scene,box,solid(0xffffff,.66,.04),false)
  const light=batch(scene,box,new T.MeshBasicMaterial({color:new T.Color(4,2,1)}),false)
  const posts=batch(scene,new T.CylinderGeometry(.5,.5,1,12),solid(0xffffff,.46,.48))
  deck.add(2.5,-2.74,0,17,5.42,800,0x74787a)
  for(const x of [-5.23,8.2])paint.add(x,.001,0,.145,.002,797,0xd7d5cc)
  for(const x of [-1.68,1.68,5.01]){
    for(let z=-360;z<360;z+=8)paint.add(x,.001,z,.116,.002,2.42,0xe0dacc)
  }
  // Low continuous cap rail, panels of square spindles and cast stone joints.
  for(let z=-360;z<360;z+=4){
    deck.add(-5.82,.125,z,.36,.25,3.985,0xb3ada1)
    deck.add(9.94,.44,z,.52,.88,3.985,0xaaa9a3)
    deck.add(8.46,.211,z,.31,.422,3.98,0xbbbab6)
    paint.add(8.3,.31,z,.02,.055,.178,0xe0c67e)
    zinc.add(-5.81,.615,z,.098,.83,.094,0x3f484d)
    zinc.add(-5.81,.324,z,.044,.044,4,0x4f575c)
    for(let j=1;j<19;j++)zinc.add(-5.81,.668,z+j*4/19,.018,.65,.022,0x4d565a)
    paint.add(-5.757,.89,z,.016,.1,.058,0xffb45b)
    if(z%24===0)paint.add(1.92,.001,z,15.1,.002,.039,0x343233)
  }
  zinc.add(-5.81,1.03,0,.103,.062,720,0x6e7475)
  for(let z=-360;z<360;z+=24){
    posts.add(9.78,4.36,z,.169,8.72,.169,0x424c56)
    posts.add(9.78,1.2,z,.253,1.68,.253,0x353d42)
    zinc.add(8.36,8.84,z,3,.096,.083,0x555956,0,0,-.147)
    zinc.add(6.84,9.04,z,1.1,.086,.32,0x515458)
    light.add(6.81,8.987,z,.91,.022,.26)
    deck.add(16+Math.sin(z)*2,13,z,7,26+Math.sin(z)*9,21,0x827a6e)
    for(let j=1;j<7;j++){
      zinc.add(12.4+Math.sin(z)*2,3.2*j,z,.2,1.8,18,0x354250)
      deck.add(12.1+Math.sin(z)*2,3.2*j-1,z,.88,.28,21,0xb4b0a8)
    }
    for(let j=-9;j<=9;j+=1.5)zinc.add(12.2+Math.sin(z)*2,10,z+j,.29,19,.14,0x666963)
  }
  // Run out into a covered section, with a row of lamps drawing away.
  for(let z=-70;z>=-571;z-=7){
    deck.add(2,7.16,z,21,1.23,7.03,0x6e6c6e)
    deck.add(-5.68,3.31,z,.76,6.56,1.91,0x605f5e)
    deck.add(9,3.31,z,.86,6.56,1.91,0x615e59)
    deck.add(2,-.236,z,16,.421,7.02,0x292a2b)
    for(const x of [-5.2,8.36]){
      zinc.add(x,3.41,z,.17,6.62,.37,0x232832)
      light.add(x,1.21,z+.21,.134,.39,.03,0xf38a49)
    }
    zinc.add(2,7.96,z,21,.42,.22,0x384047)
    for(const x of [-4.51,-1.2,4.38,7.66])light.add(x,6.45,z,.18,.11,3.31)
  }
  deck.add(2,6.46,-66.49,21,.7,.83,0x3c3d45)
  for(let i=-1;i<3;i++){
    zinc.add(i*3.44,6.35,-65.97,1.28,1.04,.22,0x19212c)
    for(const sign of [-1,1])light.add(i*3.44+.121*sign,6.34,-65.84,.36,.083,.049,0x09fe98,0,0,sign*.73)
  }
  for(const b of [deck,paint,zinc,posts,light])b.commit()
  const ripples=normal.clone()
  ripples.repeat.set(92,420)
  const water=new T.Mesh(new T.PlaneGeometry(155,2400),new T.MeshStandardMaterial({
    color:0x435e69,metalness:.58,roughness:.31,normalMap:ripples,normalScale:new T.Vector2(.51,1.06)
  }))
  water.rotation.x=-Math.PI/2
  water.position.set(-82,-4.65,0)
  scene.add(water)
  return {ripples,road}
}

export function lastLight(scene:World,renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,
  car:T.Group,maps:SetMaps,sun:T.DirectionalLight,sky:T.Texture,hold=false,assets?:[T.Group,Uint8Array]){
  scene.backgroundRotation.set(.04,4.05,0)
  scene.environmentRotation.copy(scene.backgroundRotation)
  scene.environmentIntensity=.41
  scene.fog=new T.FogExp2(0xedb492,.00187)
  const solar=evening(scene,sky,scene.backgroundRotation)
  sun.color.setHex(0xffb472)
  sun.intensity=4.62
  sun.shadow.normalBias=.005
  const {ripples,road}=embankment(scene,maps)
  pudong(scene,maps)
  const roll=preparePortrait(car,[])
  const pilot=car.getObjectByName('Driver')!
  removeBakedHelmet(pilot)
  fitFormulaHelmet(pilot,81,[0xff7205,0x101216,0x292d32,0x16181c],false)
  const head=pilot.getObjectByName('Racing helmet')!
  scene.add(car)
  chassisShadow(car)
  const leader=assets?rival(scene,assets,road.material,car):undefined
  const shutter=200
  const negative=new T.WebGLRenderTarget(2400,1600,{type:T.HalfFloatType,depthBuffer:false})
  const prop=stills(scene,negative.texture,true,false,shutter)
  const pose=(frame:number,eye:T.PerspectiveCamera)=>{
    // Integrate the speed ramp once. Axles, shadows, the pan and the still
    // all follow that same piece of road, including during the slow pass.
    const d=trigger-frame
    const z=.154*d+1.22*(ramp(d,12,60)-ramp(-d,8,29))
    car.position.set(0,0,z)
    roll(0,330-z,1)
    head.rotation.y=.12*smooth(frame,115,186)-.1*smooth(frame,222,275)
    head.rotation.x=.014*Math.sin(z*1.23)+.018*Math.sin(z*.313)
    ripples.offset.set(.002*z,.001*z)
    prop.body.visible=frame>=316
    car.visible=!prop.body.visible
    sun.target.position.copy(car.position)
    sun.position.copy(car.position).addScaledVector(solar,86)
    eye.near=.012
    const view=(from:XYZ,to:XYZ,fov:number,bank=0)=>{
      eye.position.set(...from)
      eye.lookAt(...to)
      eye.rotateZ(bank)
      eye.fov=fov
      eye.updateProjectionMatrix()
      return eye.position.distanceTo(new T.Vector3(...to))
    }
    const red=leader?.(frame,z)
    if(red&&frame<64){
      const u=(frame-6)/54
      return view([7.89-.4*u,1.36-.37*u,red.z-6.18+1.48*u],
        [red.x-.07,.97,red.z+1.62-1.08*u],36+5*u,.018-.029*u)
    }
    if(red&&frame>=112&&frame<156){
      const u=(frame-112)/44
      return view([4.72-1.92*u,.92-.37*u,z+6.64-.89*u],
        [-.24-.68*u,.69-.14*u,z-2.81],38.4-1.3*u,-.018+.033*u)
    }
    if(frame<64){
      const u=frame/64
      return view([3.3+2.1*u,1.17+.89*u,z+7.2-4*u],[0,.67+.07*u,z-.8],28,-.011)
    }
    if(frame<112){
      const u=(frame-64)/48
      return view([1.74-.26*u,.38+.22*u,z-2.56+.98*u],[.86,.4,z-1.86],35,.033-.04*u)
    }
    if(frame<156){
      const u=(frame-112)/44
      return view([7.5,10.8-5.1*u,z-10+9*u],[-3,1.5,z+1],46,.034-.05*u)
    }
    if(frame<204){
      const u=(frame-156)/48
      return view([1.28+.11*u,1.39-.29*u,z-.33-.41*u],[0,.788,z-.007],17.3,.021-.03*u)
    }
    if(frame<264||(hold&&frame<316)){
      const lead=-.33*Math.tanh(z/7)
      view([8.85,.64,0],[0,2.025,z-.43-lead],39.4)
      return Math.hypot(8.85,z)
    }
    if(frame<316){
      const u=(frame-264)/52
      return view([5.7-4.7*smooth(u,0,.87),1.03-.59*u,-4.2],[0,.74,z-.24],33-24*smooth(u,.02,.85),-.014+.014*u)
    }
    return prop.pose(14.5+3.5*(frame-316)/86,eye,new T.Vector3(8.85,.64,0),Math.PI/2)
  }
  const develop=()=>{
    const size=renderer.getSize(new T.Vector2())
    const lens=camera.clone()
    lens.aspect=1.5
    // The movie slows down through the pan. The photographer's shutter
    // still sees the real speed (1.374 m per frame before the ramp).
    const count=48
    const raw=new T.WebGLRenderTarget(negative.width,negative.height,{type:T.HalfFloatType,samples:4})
    const flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
    const add=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({
      map:raw.texture,color:new T.Color(1/count,1/count,1/count),transparent:true,
      depthTest:false,depthWrite:false,blending:T.AdditiveBlending
    }))
    renderer.setRenderTarget(negative)
    renderer.clear()
    for(let j=0;j<count;j++){
      const elapsed=((j+.5)/count-.5)/shutter
      pose(trigger+elapsed*24*1.374/.154,lens)
      renderer.setRenderTarget(raw)
      renderer.render(scene,lens)
      renderer.setRenderTarget(negative)
      renderer.autoClear=false
      renderer.render(add,flat)
      renderer.autoClear=true
    }
    raw.dispose()
    add.material.dispose()
    add.geometry.dispose()
    renderer.setRenderTarget(null)
    renderer.setSize(negative.width,negative.height,false)
    const paper=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:negative.texture}))
    renderer.render(paper,flat)
    const photo=renderer.domElement.toDataURL('image/jpeg',.99).split(',')[1]
    renderer.setSize(size.x,size.y,false)
    paper.geometry.dispose()
    paper.material.dispose()
    return photo
  }
  const photo=develop()
  return {photo,move:(time:number,_update:boolean,step:number,count:number)=>{
    const frame=time*24
    const focus=pose(frame,camera)
    const radius=frame>=316?.0016:frame>=204?.006:frame>=156?.012:frame>=112?.021:.025
    aperture(camera,focus,step,count,radius)
  }}
}
