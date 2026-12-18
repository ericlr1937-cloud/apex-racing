import * as T from 'three'
import { track, stamp } from './track'
import { car as chassis, setRoute } from './race'
import { setRoadPose } from './pose'
import { preparePortrait } from './mclaren'
import { updateShanghai } from './shanghai'
import { surfaces } from './surfaces'
import { quality } from './quality'
import { fenceShade } from './weather'
import { rig } from './crosscut-rig'
import type { SetMaps } from './crosscut-set'
import { alley, type Masonry } from './relay-alley'
import { mountain } from './crosscut-mountain'
import { crossSun, evening } from './sunset'

// Frames 89 and 90 straddle a physical
// steel upright. Its position is measured from the lens at the common instant.
type Take = 'straight' | 'lane' | 'pit' | 'arcade' | 'ridge' | 'flyby'
const cut = 90 / 24
const roofCut=252/24, rearCut=360/24
const gpRadius = .36, roadRadius = .32023666
const trailRadius=.41724277
const spin = 20
const lensAtHub = (r:number,macro:boolean) => r * (macro?1.6:3.56)
const hub = (gp:boolean) => gp ? [.94,.3605,-1.560419] : [.875,roadRadius,-1.25026]

// Integrate a smooth speed ramp, so stepping into a shot and scrubbing back
// reach the same spot. Both wheels cover exactly 20 rad/s at the handover.
export function ramp(t:number,a:number,b:number) {
  const u=T.MathUtils.clamp((t-a)/(b-a),0,1)
  return (b-a)*u*u*u*(1-u*.5)+Math.max(0,t-b)
}
export function distance(t:number,set:Take) {
  if(set==='flyby') return 33+spin*gpRadius*(t-rearCut)+(69-spin*gpRadius)*ramp(t,15.14,16.78)
  if(set==='ridge') return 18+18.2*(t-roofCut)+3.3*ramp(t,10.63,11.86)+(spin*trailRadius-21.5)*ramp(t,13.3,14.94)
  if(set==='straight'||set==='pit') return 52*t + 8*ramp(t,0,1.76) + (spin*gpRadius-60)*ramp(t,1.76,3.58)
  const slow=spin*roadRadius
  return 14+slow*(t-cut)+(15.7-slow)*ramp(t,4.08,5.81)-8.5*ramp(t,7.03,8.22)+11*ramp(t,8.83,10.35)
}

// Time, camera xyz, target xyz and vertical FOV in car coordinates. Shape
// preserving tangents avoid overshooting the curb on either side of the pass.
export function dolly(set:Take,car:T.Group,solar?:T.Vector3){
  const gp=set==='straight'||set==='pit'
  const macro=set==='pit'||set==='arcade'
  const [x,y,z]=hub(gp)
  const match=[cut,x+lensAtHub(gp?gpRadius:roadRadius,macro),y,z,x,y,z,33.3]
  const overhead=[roofCut,0,10.55,0, 0,1.13,0,36]
  const rear=set==='ridge'
    ? [rearCut,1.746,trailRadius,1.36254, 1.003,trailRadius,1.36254,32]
    : [rearCut,1.61,.36,2.008, .977,.36,2.008,32]
  const marks=solar && set==='flyby'?[
    [15, .12,1.98,5.02, 0,.98,-.72,33.6],
    [15.51, .49,1.41,6.88, .1,1.22,-1.1,33.6],
    [15.83,1.26,1.02,8.03, .14,.84,-.36,34.9],
    [16.33,3.56,.65,5.79, .58,.51,1.16,34],
    [16.76,3.65,.53,3.79, .68,.47,1.54,33.6],
    [17.16,2.64,.78,6.24, .41,.49,.78,35.5],
    [17.62,.37,1.86,8.64, .06,.7,-.46,37.4],
    [18.02,0,5.31,8.63, 0,.41,.65,38.6],
    [18.76,0,13.83,.16, 0,.48,0,38.7],
    [19.21,0,15.26,.09, 0,.46,.085,37.4],
    [20.2,0,23.4,28.6, 0,.6,5.29,36]
  ]:solar && set==='ridge'?[
    overhead,
    [11.03,0,13.64,2.64, 0,1.08,-.32,37.4],
    [11.74,.096,13.18,8.51, .01,.74,-.31,37.4],
    [12.62,.94,4.47,10.21, .02,1.15,-1.31,36.8],
    [13.29,2.71,1.37,6.02, .31,.93,.12,34.3],
    [13.63,2.52,1.15,5.96, .23,1.03,.19,35.9],
    [14.09,1.12,1.71,7.91, .12,1.59,-.88,37.5],
    [14.54,.22,3.68,6.12, .03,3.73,-2.91,33.6],
    [15,0,11.4,1.86, 0,11.47,-4.31,33.6]
  ]:set==='flyby'?[
    rear,
    [15.45,2.13,.459,2.53, .84,.388,1.98,32.6],
    [16.12,3.82,.72,5.38, .47,.535,1.28,33.5],
    [16.83,2.52,1.09,7.46, .17,.62,.21,35],
    [17.47,.33,1.67,8.08, 0,.63,-.17,37.4],
    [17.97,0,5.31,8.63, 0,.41,.65,38.6],
    [18.76,0,13.83,.16, 0,.48,0,38.7],
    [19.21,0,15.26,.09, 0,.46,.085,37.4],
    [20.2,0,23.4,28.6, 0,.6,5.29,36]
  ]:set==='ridge'?[
    overhead,
    [11.03,0,13.64,2.64, 0,1.08,-.32,37.4],
    [11.88,.096,11.91,8.9, .01,.74,-2.36,37.4],
    [12.62,.94,4.47,10.21, .02,1.15,-1.31,36.8],
    [13.37,2.81,1.15,6.58, .37,.94,.09,33.8],
    [14.03,3.72,.86,3.86, .53,.68,1.18,32.6],
    [14.68,2.11,.52,1.67, .92,.47,1.33,32.2],
    rear
  ]:gp?[
    [0, 2.28,2.33,-11.3, .02,1.05,-.78,28],
    [1.24, 4.52,.97,-7.16, .12,.7,-.59,28.5],
    [2.04, 4.98,.64,-4.67, .25,.54,-.54,29.3],
    [2.78, macro?3.29:3.73,.5,-2.42, .56,.427,-1.17,30.8],
    [3.36, macro?1.82:2.43,.39,macro?-1.628:-1.71, .885,.368,-1.524,33.07],
    match
  ]:[
    match,
    [4.18, macro?1.68:2.15,.346,macro?-1.359:-1.435, .85,.342,-1.29,33.1],
    [4.87, 2.41,.49,-2.746, .65,.51,-1.46,32.64],
    [5.54, 2.28,.64,-4.89, .22,.68,-.96,32.2],
    [6.47, 1.33,.85,-6.74, .03,.86,-.52,32.9],
    [7.2, 1.81,1.21,-7.23, .08,.97,-.21,34.2],
    [7.86, 2.49,.78,-4.32, .18,.81,-.23,36.3],
    [8.49, 2.66,.48,0, .19,.62,-.01,41.5],
    [9.16, 2.44,.71,4.5, .14,.77,.2,36.4],
    ...macro?[
      [9.66,.67,2.44,6.88, .08,.81,-.62,33.6],
      [10.14,0,7.67,3.81, 0,.84,-.23,35.2],
      overhead
    ]:[
      [9.88, 1.41,1.04,6.94, .02,.93,.1,31.3],
      [10.57, .61,1.53,8.46, -.03,1.11,-.47,30.6],
      [12.35, -.42,4.48,30.1, -.1,1.84,-3.2,34.6]
    ]
  ]
  const slope=(i:number,k:number)=>(marks[i+1][k]-marks[i][k])/(marks[i+1][0]-marks[i][0])
  const tangent=marks.map((m,i)=>m.map((_,k)=>{
    if(m[0]===cut||m[0]===roofCut||m[0]===rearCut) return 0
    if(!i || i===marks.length-1) return slope(i?i-1:0,k)
    const a=slope(i-1,k),b=slope(i,k)
    return a*b>0 ? 2*a*b/(a+b) : 0
  }))
  const wheel=car.getObjectByName('Steer_RR')!
  const up=new T.Vector3()
  return (t:number,camera:T.PerspectiveCamera)=>{
    const j=marks.findIndex(m=>m[0]>t),i=j-1
    const a=marks[i],b=marks[j],dt=b[0]-a[0],u=(t-a[0])/dt,v=1-u
    const k=(n:number)=>a[n]+(b[n]-a[n])*u*u*(1+2*v)+dt*u*v*(v*tangent[i][n]-u*tangent[j][n])
    const bump=!solar && set==='ridge' ? (wheel.position.y-trailRadius)*T.MathUtils.smoothstep(t,13.73,14.85) : 0
    const rotation=solar && set==='ridge' ? new T.Quaternion().setFromEuler(
      new T.Euler(car.rotation.x*(1-T.MathUtils.smoothstep(t,12.63,13.6)),car.rotation.y,0,'YXZ')) : car.quaternion
    const local=(n:number)=>new T.Vector3(k(n),k(n+1)+bump,k(n+2)).applyQuaternion(rotation).add(car.position)
    camera.position.copy(local(1))
    const target=local(4)
    // Blend the up vector into the car's forward axis before passing directly
    // above it. World up by itself gives an undefined roll at the zenith.
    const townLift=macro||set==='ridge' ? T.MathUtils.smoothstep(t,9.68,10.32)*(1-T.MathUtils.smoothstep(t,11.28,12.5)) : 0
    const rise=set==='flyby'?T.MathUtils.smoothstep(t,17.65,18.54)*(1-T.MathUtils.smoothstep(t,19.22,20.18)):0
    camera.up.set(0,1,0).lerp(up.set(0,0,-1).applyQuaternion(car.quaternion),townLift+rise)
    camera.lookAt(target)
    if(townLift)camera.rotateZ((.16+.42*(t-roofCut))*townLift)
    if(rise)camera.rotateZ(-.48*rise)
    camera.fov=k(7)
    const focus=target.distanceTo(camera.position)
    const focalDistance=solar?crossSun(camera,solar,t,focus):focus
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return focalDistance
  }
}

// Offset the physical aperture and the projection in opposite directions.
// The focal plane stays fixed on the spindle, then moves onto the nearest
// end of the body. The shutter already integrates these rays in linear light.
export function aperture(camera:T.PerspectiveCamera,focus:number,step:number,count:number,
  pupilRadius=Math.min(.026,focus*.008)){
  const radius=pupilRadius*Math.sqrt((step+.5)/count)
  const dx=radius*Math.cos(2.39996*step),dy=radius*Math.sin(2.39996*step)
  camera.translateX(dx)
  camera.translateY(dy)
  const e=camera.projectionMatrix.elements
  e[8]=-e[0]*dx/focus
  e[9]=-e[5]*dy/focus
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld()
}

export function stanchion(car:T.Group,gp:boolean,macro:boolean){
  const post=new T.Group()
  const bar=(z:number,w:number,depth:number,tint:number)=>{
    const metal=new T.MeshBasicMaterial({color:tint})
    const piece=new T.Mesh(new T.BoxGeometry(depth,3,w),metal)
    piece.position.set(depth/2,1.35,z)
    post.add(piece)
  }
  bar(0,.36,.034,0x292f36)
  bar(-.175,.009,.042,0x10151b)
  bar(-.144,.026,.043,0x141a21)
  bar(.143,.016,.043,0x425055)
  bar(.168,.015,.039,0x775437)
  bar(.18,.009,.04,0xe5a96e)
  const [x,,z]=hub(gp)
  post.position.set(x+lensAtHub(gp?gpRadius:roadRadius,macro)-.344,0,z)
  post.position.applyQuaternion(car.quaternion).add(car.position)
  post.quaternion.copy(car.quaternion)
  // Insert on the camera layer only. Never reflect the filming equipment.
  post.traverse(o=>o.layers.set(1))
  return post
}

// The rally insert fills the frame. Keep each lip, stud and recess in the
// rotating hub's local coordinates. The caliper stays on the upright.
export function rallyInsert(car:T.Group){
  for(const end of ['RR','FR'])rallyWheel(car,end)
}
function rallyWheel(car:T.Group,end:string){
  const hub=car.getObjectByName('Wheel_'+end)!
  const spindle=car.getObjectByName('Steer_'+end)!
  const metal=(color:number,roughness:number,metalness=.76)=>new T.MeshStandardMaterial({
    color,roughness,metalness,envMapIntensity:1.7
  })
  const iron=metal(0x393531,.35,.49), alloy=metal(0xe1c59a,.28)
  const shadow=metal(0x131414,.77,.06), bright=metal(0xe2e1d9,.18,.84)
  const band=(r:number,w:number,x:number,m:T.Material)=>{
    const lip=new T.Mesh(new T.TorusGeometry(r,w,12,144),m)
    lip.rotation.y=Math.PI/2
    lip.position.x=x
    hub.add(lip)
  }
  for(const r of [.237,.269])band(r,.0044,.205,alloy)
  for(const r of [.241,.263])band(r,.0018,.205,iron)
  for(const r of [.14,.15,.159,.185,.194,.202])band(r,.0007,.171,iron)
  for(const r of [.288,.293,.314])band(r,.0014,.191,shadow)
  band(.056,.006,.211,iron)
  band(.023,.004,.219,bright)
  const studs=(count:number,r:number,x:number,size:number,h:number,edges:number,m:T.Material)=>{
    const hardware=new T.InstancedMesh(new T.CylinderGeometry(size*.92,size,h,edges),m,count)
    const matrix=new T.Matrix4()
    for(let i=0;i<count;i++){
      const a=2*Math.PI*i/count
      matrix.makeRotationZ(-Math.PI/2).setPosition(x,r*Math.cos(a),r*Math.sin(a))
      hardware.setMatrixAt(i,matrix)
    }
    hub.add(hardware)
  }
  studs(1,0,.214,.022,.011,36,iron)
  studs(1,0,.221,.014,.005,12,shadow)
  studs(6,.042,.211,.012,.009,24,shadow)
  studs(6,.042,.219,.0085,.015,6,bright)
  studs(6,.042,.227,.004,.002,12,iron)
  studs(24,.252,.206,.008,.005,16,iron)
  studs(24,.252,.211,.005,.006,6,bright)
  for(const r of [.156,.183])studs(36,r,.171,.003,.001,10,shadow)
  const caliper=new T.Group()
  const red=metal(0x8d2913,.4,.37)
  const casting=new T.Shape()
  casting.absarc(0,0,.207,-.49,.49,false)
  casting.lineTo(.165,.098)
  casting.lineTo(.118,.068)
  casting.lineTo(.132,.036)
  casting.lineTo(.132,-.036)
  casting.lineTo(.118,-.068)
  casting.lineTo(.165,-.098)
  casting.closePath()
  const block=new T.Mesh(new T.ExtrudeGeometry(casting,{
    depth:.012,bevelThickness:.003,bevelSize:.003,bevelSegments:3
  }),red)
  block.rotation.y=Math.PI/2
  block.position.x=.173
  caliper.add(block)
  for(const side of [-1,1]){
    for(const [r,x,depth,m] of [[.026,.187,.008,red],[.011,.191,.005,iron],[.006,.194,.003,alloy]] as const){
      const piston=new T.Mesh(new T.CylinderGeometry(r,r,depth,r>.01?24:6),m)
      piston.rotation.z=Math.PI/2
      piston.position.set(x,side*.054,-.153)
      caliper.add(piston)
    }
    const rib=new T.Mesh(new T.BoxGeometry(.007,.109,.004),iron)
    rib.position.set(.189,0,-.172+side*.006)
    caliper.add(rib)
  }
  caliper.rotation.x=.25
  spindle.add(caliper)
}

export async function buildRoad(scene:T.Scene,maps:SetMaps,mode:'classic'|'track'|'harbour'){
  const loader=new T.TextureLoader()
  const photo=(name:string)=>new T.ImageLoader().loadAsync('/assets/'+name)
  const [csv,arm,photos,park,facade,zinc]=await Promise.all([
    fetch('/assets/'+(mode==='harbour'?'routes/Quays.csv':'Shanghai.csv')).then(r=>r.text()),
    loader.loadAsync('/assets/asphalt_track_arm_1k.jpg'),
    surfaces(async k=>({grass:maps.grass,concrete:maps.wall,paving:maps.grit})[k as 'grass'|'concrete'|'paving'].image),
    photo('Shanghai-park.webp'),
    mode==='track'?photo('facade-021a.jpg'):undefined,
    mode==='track'?photo('zinc-gantry.jpg'):undefined
  ])
  setRoute(mode==='harbour'?'quays':'shanghai',csv)
  quality.level='cinema'
  fenceShade.value=0
  return track(scene,maps.pavement,maps.normal,arm,photos,undefined,maps.leaf.image,undefined,{gardens:park,facade,zinc})
}

export function chassisShadow(car:T.Group){
  const shadow=new T.Mesh(new T.PlaneGeometry(3.35,7),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:stamp(192,384,g=>{
      g.scale(1,2)
      const grad=g.createRadialGradient(96,96,30,96,96,96)
      grad.addColorStop(0,'#000f')
      grad.addColorStop(.57,'#0009')
      grad.addColorStop(1,'#0000')
      g.fillStyle=grad
      g.fillRect(0,0,192,192)
    })
  }))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=.012
  car.add(shadow)
  return shadow
}

async function circuit(scene:T.Scene,car:T.Group,maps:SetMaps){
  const show=await buildRoad(scene,maps,'classic')
  const spinWheels=preparePortrait(car,[])
  chassisShadow(car)
  scene.add(car)
  const state=chassis(0,-1.93,0)
  const drive=(s:number)=>{
    state.s=48+s
    setRoadPose(car,state)
    spinWheels(0,s,1)
  }
  return {drive, reflect:(camera:T.PerspectiveCamera)=>{
    show(camera)
    updateShanghai(camera.position)
  }}
}

export async function relayTake(set:Take,scene:T.Scene & {
  environmentIntensity:number, environmentRotation:T.Euler,backgroundRotation:T.Euler
},renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,car:T.Group,maps:SetMaps,masonry:Masonry[],sun:T.DirectionalLight,sky?:T.Texture){
  const gp=set==='straight'||set==='pit'||set==='flyby'
  const trail=set==='ridge'
  scene.environmentIntensity=gp?.46:trail?.268:.19
  scene.backgroundIntensity=gp?.25:trail?.218:.19
  scene.backgroundRotation.set(trail?.092:-.018,gp?2.25:trail?2.41:2.207,0)
  if(sky && trail)scene.backgroundRotation.set(.12,2.435,0)
  const solar=sky?evening(scene,sky,scene.backgroundRotation):undefined
  scene.environmentRotation.copy(scene.backgroundRotation)
  scene.fog=new T.FogExp2(gp?0xedbf95:trail?0xe3b992:0xffc385,gp?.0021:trail?.00372:.0098)
  const direction=solar ?? new T.Vector3(gp?-.051:trail?-.21:-.013,gp?.112:trail?.255:.135,-1).normalize()
  sun.intensity=gp?4.4:4.27
  const position=dolly(set,car,solar)
  const travel=(t:number)=>!solar ? distance(t,set) : trail
    ? 18+18.2*(t-roofCut)+3.3*ramp(t,10.63,11.86)-4.3*ramp(t,14.29,14.88)
    : 123+53*(t-rearCut)+14*ramp(t,15.03,16.27)
  const dust=trail?mountain(scene,maps,!!solar):undefined
  const town=async()=>{
    Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.31,far:175})
    sun.shadow.camera.updateProjectionMatrix()
    const target=new T.WebGLCubeRenderTarget(256,{
      type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
    })
    const probe=new T.CubeCamera(.1,265,target)
    const puddles=trail?undefined:await alley(scene,renderer,car,maps,masonry)
    const drive=rig(scene,car,trail,target.texture,s=>.18*Math.sin(.083*(s-15)))
    if(trail)rallyInsert(car)
    return {drive,reflect:(camera:T.PerspectiveCamera,update:boolean)=>{
      if(update) {
        car.visible=false
        probe.position.copy(car.position)
        probe.position.y+=.94
        renderer.shadowMap.autoUpdate=!sun.shadow.map
        probe.update(renderer,scene)
        car.visible=true
      }
      renderer.shadowMap.autoUpdate=false
      puddles?.(camera)
      renderer.shadowMap.autoUpdate=true
    }}
  }
  const {drive,reflect}=await (gp?circuit(scene,car,maps):town())
  let upright:T.Group|undefined
  if(!trail && set!=='flyby'){
    drive(travel(cut))
    upright=stanchion(car,gp,set==='pit'||set==='arcade')
    camera.layers.enable(1)
    scene.add(upright)
  }
  return (t:number,update:boolean,step:number,count:number)=>{
    drive(travel(t))
    dust?.(t,travel)
    const focus=position(t,camera)
    const body=1.2*T.MathUtils.smoothstep(focus,2.8,7)
    aperture(camera,focus-body,step,count)
    if(upright)upright.visible=Math.abs(t-cut)<.14
    sun.target.position.copy(car.position)
    sun.position.copy(car.position).addScaledVector(direction,85)
    reflect(camera,update)
  }
}
