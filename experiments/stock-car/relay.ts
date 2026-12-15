import * as T from 'three'
import { track, stamp } from './track'
import { car as chassis, selectShanghai } from './race'
import { setRoadPose } from './pose'
import { preparePortrait } from './mclaren'
import { updateShanghai } from './shanghai'
import { surfaces } from './surfaces'
import { quality } from './quality'
import { fenceShade } from './weather'
import { rig } from './crosscut-rig'
import type { SetMaps } from './crosscut-set'
import { alley, type Masonry } from './relay-alley'

// Two sets, one motion-control move. Frames 89 and 90 straddle a physical
// steel upright. Its position is measured from the lens at the common instant.
const cut = 90 / 24
const gpRadius = .36, roadRadius = .32023666
const spin = 20
const lensAtHub = (r:number) => r * 3.56
const hub = (gp:boolean) => gp ? [.94,.3605,-1.560419] : [.875,roadRadius,-1.25026]

// Integrate a smooth speed ramp, so stepping into a shot and scrubbing back
// reach the same spot. Both wheels cover exactly 20 rad/s at the handover.
function ramp(t:number,a:number,b:number) {
  const u=T.MathUtils.clamp((t-a)/(b-a),0,1)
  return (b-a)*u*u*u*(1-u*.5)+Math.max(0,t-b)
}
function distance(t:number,gp:boolean) {
  if(gp) return 52*t + 8*ramp(t,0,1.76) + (spin*gpRadius-60)*ramp(t,1.76,3.58)
  const slow=spin*roadRadius
  return 14+slow*(t-cut)+(15.7-slow)*ramp(t,4.08,5.81)-8.5*ramp(t,7.03,8.22)+11*ramp(t,8.83,10.35)
}

// Time, camera xyz, target xyz and vertical FOV in car coordinates. Shape
// preserving tangents avoid overshooting the curb on either side of the pass.
function dolly(gp:boolean){
  const [x,y,z]=hub(gp)
  const match=[cut,x+lensAtHub(gp?gpRadius:roadRadius),y,z,x,y,z,33.3]
  const marks=gp?[
    [0, 2.28,2.33,-11.3, .02,1.05,-.78,28],
    [1.24, 4.52,.97,-7.16, .12,.7,-.59,28.5],
    [2.04, 4.98,.64,-4.67, .25,.54,-.54,29.3],
    [2.78, 3.73,.5,-2.42, .56,.427,-1.17,30.8],
    [3.36, 2.43,.39,-1.71, .885,.368,-1.524,33.07],
    match
  ]:[
    match,
    [4.18, 2.15,.346,-1.435, .85,.342,-1.29,33.1],
    [4.87, 2.41,.49,-2.746, .65,.51,-1.46,32.64],
    [5.54, 2.28,.64,-4.89, .22,.68,-.96,32.2],
    [6.47, 1.33,.85,-6.74, .03,.86,-.52,32.9],
    [7.2, 1.81,1.21,-7.23, .08,.97,-.21,34.2],
    [7.86, 2.49,.78,-4.32, .18,.81,-.23,36.3],
    [8.49, 2.66,.48,0, .19,.62,-.01,41.5],
    [9.16, 2.44,.71,4.5, .14,.77,.2,36.4],
    [9.88, 1.41,1.04,6.94, .02,.93,.1,31.3],
    [10.57, .61,1.53,8.46, -.03,1.11,-.47,30.6],
    [12.35, -.42,4.48,30.1, -.1,1.84,-3.2,34.6]
  ]
  const slope=(i:number,k:number)=>(marks[i+1][k]-marks[i][k])/(marks[i+1][0]-marks[i][0])
  const tangent=marks.map((m,i)=>m.map((_,k)=>{
    if(m[0]===cut) return 0
    if(!i || i===marks.length-1) return slope(i?i-1:0,k)
    const a=slope(i-1,k),b=slope(i,k)
    return a*b>0 ? 2*a*b/(a+b) : 0
  }))
  return (t:number,camera:T.PerspectiveCamera,car:T.Group)=>{
    const j=marks.findIndex(m=>m[0]>t),i=j-1
    const a=marks[i],b=marks[j],dt=b[0]-a[0],u=(t-a[0])/dt,v=1-u
    const k=(n:number)=>a[n]+(b[n]-a[n])*u*u*(1+2*v)+dt*u*v*(v*tangent[i][n]-u*tangent[j][n])
    const local=(n:number)=>new T.Vector3(k(n),k(n+1),k(n+2)).applyQuaternion(car.quaternion).add(car.position)
    camera.position.copy(local(1))
    const target=local(4)
    camera.lookAt(target)
    camera.fov=k(7)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return target.distanceTo(camera.position)
  }
}

// Offset the physical aperture and the projection in opposite directions.
// The focal plane stays fixed on the spindle, then moves onto the nearest
// end of the body. The shutter already integrates these rays in linear light.
function aperture(camera:T.PerspectiveCamera,focus:number,step:number,count:number){
  const radius=Math.min(.026,focus*.008)*Math.sqrt((step+.5)/count)
  const dx=radius*Math.cos(2.39996*step),dy=radius*Math.sin(2.39996*step)
  camera.translateX(dx)
  camera.translateY(dy)
  const e=camera.projectionMatrix.elements
  e[8]=-e[0]*dx/focus
  e[9]=-e[5]*dy/focus
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld()
}

function stanchion(car:T.Group,gp:boolean){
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
  post.position.set(x+lensAtHub(gp?gpRadius:roadRadius)-.344,0,z)
  post.position.applyQuaternion(car.quaternion).add(car.position)
  post.quaternion.copy(car.quaternion)
  // Insert on the camera layer only. Never reflect the filming equipment.
  post.traverse(o=>o.layers.set(1))
  return post
}

async function circuit(scene:T.Scene,car:T.Group,maps:SetMaps){
  const loader=new T.TextureLoader()
  const [csv,arm,photos,park]=await Promise.all([
    fetch('/assets/Shanghai.csv').then(r=>r.text()),
    loader.loadAsync('/assets/asphalt_track_arm_1k.jpg'),
    surfaces(async k=>({grass:maps.grass,concrete:maps.wall,paving:maps.grit})[k as 'grass'|'concrete'|'paving'].image),
    new T.ImageLoader().loadAsync('/assets/Shanghai-park.webp')
  ])
  selectShanghai(csv)
  quality.level='cinema'
  fenceShade.value=0
  const show=track(scene,maps.pavement,maps.normal,arm,photos,undefined,maps.leaf.image,undefined,{gardens:park})
  const spinWheels=preparePortrait(car,[])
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

export async function relayTake(set:'straight'|'lane',scene:T.Scene & {
  environmentIntensity:number, environmentRotation:T.Euler,backgroundRotation:T.Euler
},renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,car:T.Group,maps:SetMaps,masonry:Masonry[],sun:T.DirectionalLight){
  const gp=set==='straight'
  scene.environmentIntensity=gp?.46:.19
  scene.backgroundIntensity=gp?.25:.19
  scene.backgroundRotation.set(-.018,gp?2.25:2.207,0)
  scene.environmentRotation.copy(scene.backgroundRotation)
  scene.fog=new T.FogExp2(gp?0xedbf95:0xffc385,gp?.0021:.0098)
  const direction=new T.Vector3(gp?-.051:-.013,gp?.112:.135,-1).normalize()
  sun.intensity=gp?4.4:4.27
  const position=dolly(gp)
  const town=async()=>{
    Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.31,far:175})
    sun.shadow.camera.updateProjectionMatrix()
    const target=new T.WebGLCubeRenderTarget(256,{
      type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
    })
    const probe=new T.CubeCamera(.1,265,target)
    const puddles=await alley(scene,renderer,car,maps,masonry)
    const drive=rig(scene,car,false,target.texture,s=>.18*Math.sin(.083*(s-15)))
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
      puddles(camera)
      renderer.shadowMap.autoUpdate=true
    }}
  }
  const {drive,reflect}=await (gp?circuit(scene,car,maps):town())
  drive(distance(cut,gp))
  const upright=stanchion(car,gp)
  camera.layers.enable(1)
  scene.add(upright)
  return (t:number,update:boolean,step:number,count:number)=>{
    drive(distance(t,gp))
    const focus=position(t,camera,car)
    const body=1.2*T.MathUtils.smoothstep(focus,2.8,7)
    aperture(camera,focus-body,step,count)
    upright.visible=Math.abs(t-cut)<.14
    sun.target.position.copy(car.position)
    sun.position.copy(car.position).addScaledVector(direction,85)
    reflect(camera,update)
  }
}
