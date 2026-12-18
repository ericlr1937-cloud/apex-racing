import * as T from 'three'
import type {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buildGrid} from '../replay-cars'
import {finish} from '../race'
import {light} from '../chasing-light'
import {gloves} from '../impulse/gloves'
import {chassisShadow,aperture} from '../relay'
import type {SetMaps} from '../crosscut-set'
import {waterfront} from './waterfront'
import {blocks} from './blocks'
import {people} from './people'
import {course} from './course'
import {pose,orange,red,road,clamp,smooth} from './line'

const {sin,cos,atan2}=Math
export async function drive(scene:Parameters<typeof light>[1],renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,
  car:T.Group,maps:SetMaps,sun:T.DirectionalLight,sky:T.Texture,rivals:[T.Group,Uint8Array],loader:GLTFLoader){
  const ray=light('apex',scene,sky,sun,.148,2.077).multiplyScalar(122)
  scene.environmentIntensity=.335
  scene.add(new T.HemisphereLight(0xadcfff,0xffd1a9,.35))
  const bounce=new T.DirectionalLight(0xffecda,.36)
  bounce.position.set(-7,3,4);scene.add(bounce)
  scene.backgroundIntensity=.329
  sun.color.setHex(0xffd29f);sun.intensity=5.15
  scene.fog=new T.FogExp2(0xc1b6af,.00353)
  sun.shadow.bias=-.000035
  sun.shadow.mapSize.set(4096,4096)
  sun.shadow.normalBias=.009
  renderer.shadowMap.autoUpdate=false
  const [set,cast]=await Promise.all([course(scene,maps,loader),people(scene,loader),blocks(scene),waterfront(scene)])
  const group=new T.Group()
  const {grid}=buildGrid(group,...rivals,false,undefined,car,true)
  const target=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType})
  const scout=new T.CubeCamera(.15,235,target)
  const machines:T.Group[]=[]
  const cars=([81,16] as const).map(num=>{
    const A=num===81, rig=grid.find(r=>r.c.number===num)!
    const root=rig.root
    const path=A?orange:red
    scene.add(root)
    machines.push(root)
    rig.lod(1,true,A)
    root.traverse(mesh=>{
      if(!(mesh instanceof T.Mesh)||!(mesh.material instanceof T.MeshStandardMaterial))return
      const mat=mesh.material
      mat.envMap=target.texture
      mat.envMapIntensity=1.24
      if(mat.name==='Helmet visor'&&mat instanceof T.MeshPhysicalMaterial){
        mat.transparent=false;mat.opacity=1;mat.transmission=0
        mat.roughness=.048;mat.metalness=.985;mat.envMapIntensity=2.58
      } else if(/wing|windlet|main_body|halo|suspensions|paint/.test(mat.name)){
        mat.metalness=Math.min(.38,mat.metalness)
        mat.roughness=Math.max(.22,mat.roughness)
      }
    })
    const sprung=A?root.getObjectByName('MCL39')!.children.filter(o=>!o.name.startsWith('Steer_')):
      [root.getObjectByName('Chassis')!]
    const helmet=root.getObjectByName('Racing helmet')!
    const axles=['Steer_FL','Steer_FR'].map(name=>root.getObjectByName(name)!)
    for(const side of ['FL','FR','RL','RR']){
      const centre=root.getObjectByName('Wheel_'+side)!.getWorldPosition(new T.Vector3())
      root.worldToLocal(centre)
      const contact=chassisShadow(root)
      contact.position.set(centre.x,.013,centre.z)
      contact.scale.set(side[0]==='F'?.218:.254,.123,1)
    }
    return (t:number)=>{
      const {s,d,v}=path.at(t)
      const station=pose(s,A)
      const {p,h,k}=station
      rig.state.s=finish+d
      rig.lod(1,true,A)
      root.position.copy(p);root.rotation.y=h
      const accel=(path.at(t+.05).v-path.at(t-.16).v)/.21
      const centripetal=k*v*v
      for(const axis of axles)axis.rotation.y=atan2(3.56*k,1+axis.position.x*k)
      for(const part of sprung){
        part.rotation.x=clamp(accel*.000245,-.009,.0031)
        part.rotation.z=clamp(-centripetal*.00039,-.015,.015)
      }
      gloves(root,atan2(3.56*k,1)*9.2,num)
      // Visor targets the next clip point through the corner. The driver
      // counterbalances sustained lateral load, then looks for the other car.
      const ahead=pose(path.at(t+.42).s,A)
      const look=clamp((ahead.h-h)*.67,-.32,.32)
        +(A?-.24:.19)*(smooth(t,.32,1.03)-smooth(t,1.18,1.75))
        +(A?-.14:-.24)*(smooth(t,24.1,24.58)-smooth(t,24.9,25.39))
      const brake=clamp((path.at(t-.20).v-path.at(t+.08).v)/10)
      const bias=clamp((pose(path.at(t-.115).s,A).k*v*v)/36,-1,1)
      helmet.rotation.set(.052*brake-.026*smooth(t,3.25,3.51)*(1-smooth(t,3.62,4.15)),look,.077*bias,'YXZ')
      helmet.position.set(-.026*look+.012*bias,.723-.004*brake,.037-.012*brake)
      return {...station,s,d,v}
    }
  })
  const portrait=machines[0].getObjectByName('Racing helmet')!
  const shield=portrait.children.find((o):o is T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>=>
    o instanceof T.Mesh&&o.material.name==='Helmet visor')
  if(!shield)throw new Error('Missing #81 visor')
  // The two helmets share a base finish. Isolate the hero before assigning
  // a reflection source which itself includes the other driver.
  const film=shield.material=shield.material.clone()
  let witness:T.CubeCamera|undefined
  const port=scene.getObjectByName('Harbour straight')
  sun.shadow.radius=2.35
  camera.near=.031
  return (t:number,update:boolean,step:number,count:number)=>{
    const f=t*24,A=cars[0](t),B=cars[1](t)
    const {s,rel:r}=A,b=B.rel
    const u=(a:number,z:number)=>clamp((f-a)/(z-a))
    let focus=1,pupil=.012
    function lens(eye:T.Vector3,target:T.Vector3,fov:number,bank=0,depth=eye.distanceTo(target),stop=.013){
      camera.position.copy(eye);camera.fov=fov
      camera.lookAt(target)
      camera.rotateZ(bank)
      camera.updateProjectionMatrix()
      focus=depth;pupil=stop
    }
    if(f<40){
      const v=u(0,40)
      lens(r(1.09-.122*v,.784+.018*v,-.223-.16*v),r(.033,.74,-.01),20.5,-.025,.962-.046*v,.011)
    }else if(f<63){
      const v=u(40,63)
      lens(r(.76,1.06,.61),road(46,2.36,2.42-.23*v),24.7,-.008,25-12*v,.016)
    }else if(f<99){
      const v=u(63,99)
      lens(r(-1.45-.09*v,.35-.082*v,2.43+.55*v),r(-.63,.463,.81),35,.017,.81+.50*v,.005)
    }else if(f<145){
      const v=u(99,145)
      // Break away from the red car, into a foreshortened head-on shot.
      lens(road(s+32.4-19*v,.27-2.9*v,1.47-.96*v),r(3.36-3.37*smooth(f,106,145),.605,-.57),16.7-3*v,.003,25-12*v,.012)
    }else if(f<183){
      const v=u(145,183)
      lens(road(s-11+5.84*v,-.48-2.18*v,9.45-7.54*v),r(.56,.63,-2.58+1.96*v),38+2*v,-.058+.051*v)
    }else if(f<204){
      const v=u(183,204)
      lens(r(1.27,.28+.12*v,-.36),r(.702,.415,-2.56),56,.024,1.75,.008)
    }else if(f<229){
      const v=smooth(f,211,230)
      lens(road(222.6,9.9,1.68),road(223.9+4.58*v,4.7,1.12),41,-.012,1.95+7.1*smooth(f,211,219),.017)
    }else if(f<256){
      const v=u(229,256)
      lens(road(319,5.97,1.07),r(.087,.61,-.52),7.75+11.2*v,.002,73.2-43*v,.045)
    }else if(f<307){
      const v=u(256,307)
      lens(r(-1.18+2.31*v,.73+.41*v,6.77-2.1*v),r(.32,.65,-.66),36.6+.82*v,-.022+.049*v,4.8-2.1*v,.009)
    }else if(f<335){
      const v=u(307,335)
      lens(r(-.22+.25*v,1.225,.275),r(-1.95*v,.57,-10),57,-.015*v,7.1,.004)
    }else if(f<411){
      // A single pursuit, held from turn-in past the apex until both cars
      // unwind. Dolly along an earlier station and pan into the next one.
      const up=smooth(f,335,374),down=smooth(f,372,411)
      const back=6.56+3.62*up-2.47*down
      const eye=pose(s-back,true).rel(1.69-2.91*up+.51*down,1.32+3.61*up-3.32*down,0)
      lens(eye,pose(s+.71+.24*up,true).rel(-.34,.62,0),36.4-3.1*up+1.21*down,-.049*up+.067*down,back,.01)
    }else if(f<444){
      const v=u(411,444)
      lens(road(700,-6.54,.423),r(.13,.54,-5.3+4.9*v),10+18*v,.014,51-40*v,.009)
    }else if(f<482){
      const v=u(444,482)
      // The front wheel overtakes the camera's pace. Let the suspension
      // and tyre fill the frame before revealing both lines from above.
      const close=smooth(f,445,488)
      const eye=r(-4.44+2.54*v,1.06-.74*v,-9.45+7.35*v)
      const aim=r(-.18-.50*close,.54-.096*v,-.43-1.07*close)
      lens(eye,aim,17.9+29*v*v,.025-.083*close,eye.distanceTo(aim),.007)
    }else if(f<532){
      const v=u(482,532)
      lens(road(s-9,3+6*v,30-2*v),road(s+6,1,.51),44,-.068-v*.06)
    }else if(f<566){
      const v=u(532,566)
      lens(r(-.892,.75,3.79),r(.14,.58,-3.1),58,.016+.019*v,2.35,.007)
    }else if(f<602){
      const v=u(566,602)
      // Sight back over the leading car's front wheel at the pursuing
      // nose. The road and the sidewall now run past at different speeds.
      const eye=b(1.49,.69,-3.12),aim=r(-2.44,.51,-.53)
      lens(eye,aim,44.6,.025-.016*v,eye.distanceTo(r(0,.61,-2.58)),.0054)
    }else if(f<660){
      // One travelling camera keeps both noses and the chequered stripe
      // visible in real time. It stays below the beam and inside the fence.
      const v=smooth(f,602,640),trail=-3.82*(1-v)-.04*v
      const along=(s+B.s)*.5
      const target=road(along+.27+.58*smooth(f,636,660),.92,.52)
      const eye=road(along-trail,6.51,3.56+1.48*v)
      lens(eye,target,54+4*v+5*smooth(f,644,660),.018-.028*v,6.8,.008)
    }else{
      const v=u(660,708)
      const eye=road(1211+96*v,6.6+9.5*v,11.2+24.6*v)
      const aim=road((s+B.s)*.5+.36,1,.5)
      lens(eye,aim,36-5*v,.048-.061*v)
    }
    if(update||f>=204&&f<229)cast(t,s)
    if(step===0){
      set.update(s,t)
      if(port)port.visible=s>450
      sun.target.position.copy(road(s+4,0))
      sun.position.copy(sun.target.position).add(ray)
      // Sample the actual blocks, bridge and canopy in six directions.
      // Hide both cars to avoid reading and writing the same target.
      for(const car of machines)car.visible=false
      scout.position.copy(A.p);scout.position.y=.88
      renderer.shadowMap.needsUpdate=true
      scout.update(renderer,scene)
      for(const car of machines)car.visible=true
      if(f<40){
        // Sample just inside the convex shield, clear of the HANS and the
        // shell. Keep both cars, cockpit, halo, gantry and front wheel.
        witness??=new T.CubeCamera(.032,305,new T.WebGLCubeRenderTarget(1024,{type:T.HalfFloatType}))
        witness.position.set(.049,.011,-.089)
        portrait.localToWorld(witness.position)
        portrait.visible=false
        renderer.shadowMap.needsUpdate=true
        witness.update(renderer,scene)
        portrait.visible=true
        film.envMap=witness.renderTarget.texture
        film.roughness=.057
        film.envMapIntensity=3.28
      }else if(witness){
        film.envMap=target.texture
        film.roughness=.048
        film.envMapIntensity=2.58
      }
      if(f>=660)set.reflect(renderer,camera)
      renderer.shadowMap.needsUpdate=true
    }
    // Track-mounted optics read bumps delayed by one wheelbase. No
    // oscillator on the driver. Chase roll comes from lateral load.
    if(f>=63&&f<204||f>=256&&f<411||f>=444&&f<482||f>=532&&f<602){
      const rough=(z:number)=>.0029*sin(z*.73)+.0013*sin(z*1.36+.91*sin(z*.27))+.0034*sin(z*.239)
      const g=clamp(A.v/48)*(f>=307&&f<335||f>=183&&f<204?.93:.45)
      camera.translateY(g*rough(s))
      camera.rotateX(g*.32*(rough(s+1.74)-rough(s-1.74)))
      camera.rotateZ(g*.32*rough(s+2.1))
    }
    aperture(camera,focus,step,count,pupil)
    // Stratified pixel samples remove stair steps on fences and fine
    // suspension arms without carrying a previous frame across an edit.
    const e=camera.projectionMatrix.elements
    e[8]+=2*(((step+.5)*.754877666%1)-.5)/1920
    e[9]+=2*(((step+.5)*.569840296%1)-.5)/1080
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
}
