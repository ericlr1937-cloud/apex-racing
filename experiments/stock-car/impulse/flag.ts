import * as T from 'three'
import { light } from '../chasing-light'
import { gloves } from './gloves'
import { showTurn } from './steer'
import { mark } from './mark'
import { raceUnit } from '../chasing-light-race'
import { finish } from '../race'
import { apex } from '../replay-path'
import { field } from '../replay-timing'
import { point } from '../track'
import { aperture } from '../relay'
import type { SetMaps } from '../crosscut-set'

const smooth=T.MathUtils.smoothstep
const {sin,PI}=Math
const order=[81,16,63,4,1,44,12,14,23,55,6,22,30,31,87,27,5,18,10,7]
// One increasing camera clock for all twenty cars. Hold the turn and the
// side-by-side run in slow motion, then return to race pace for the line.
// Frames, metres with respect to the finish, and metres per screen frame.
const marks=[
  [-10,-476,2.45],[49,-334,2.26],[76,-288,1.08],[100,-268,.655],
  [113,-259,.74],[150,-228.5,.88],[181,-204,.66],[234,-172,.61],
  [282,-140,.73],[322,-106,.96],
  [358,-65,1.84],[383,0,2.87],[480,298,3.24]
]

function progress(f:number){
  const k=marks.findIndex(m=>m[0]>f)
  if(k<=0)throw Error('Outside camera clock')
  const [a,x,v]=marks[k-1],[b,y,w]=marks[k]
  const u=(f-a)/(b-a)
  return x+(y-x)*u*u*(3-2*u)+(b-a)*u*(1-u)*(v*(1-u)-w*u)
}

function blocking(time:number,i:number){
  const f=24*time, k=order.indexOf(field[i].number)
  if(k<0)throw Error('Unknown race number')
  // The leader defends the inside and lifts first. 81 stays wide, brakes
  // later and takes a later apex. Leave clearance through the crossover.
  const pass=16.8-9.24*smooth(f,33,77)+2.53*smooth(f,77,106)-3.57*smooth(f,112,180)
    -15.22*smooth(f,267,401)-5*smooth(f,401,460)
  const metres=progress(f)+(k===0?0:k===1?pass:-14.6-10.61*(k-2))
  const lane=(k%2?-1:1)*(1.64+.23*sin(.02*f+.53*k))
  const offset=k<2?.34*sin(.018*f+3.14*k):.72*sin(.017*f+2.16*k)
  const cover=smooth(f,9,48)*(1-smooth(metres,-300,-270))
  const apexLoad=Math.exp(-(((metres+267.6)/10)**2))
  const entry=k===1?-4.8*cover+.54*apexLoad:k===0?.66*cover-1.36*apexLoad:0
  const exit=smooth(metres,k<2?-212:-234,k<2?-154:-126)
  const d=T.MathUtils.lerp(.83*apex(metres)+offset+entry,lane,exit)
  // Follow 16's line until the driver has looked for the gap. Blend out
  // over about 41 metres, keeping both nose and wing clear as the gap closes.
  if(k===0&&f>179&&f<303){
    const wake=T.MathUtils.lerp(.83*apex(metres)+.34*sin(.018*f+3.14),
      -1.64-.23*sin(.02*f+.53),exit)
    const tuck=smooth(f,179,225)*(1-smooth(f,247,303))
    return {s:finish+metres,d:T.MathUtils.lerp(d,wake,tuck)}
  }
  return {s:finish+metres,d}
}

type World=Parameters<typeof light>[1]
export async function flag(scene:World,camera:T.PerspectiveCamera,car:T.Group,maps:SetMaps,
  sun:T.DirectionalLight,sky:T.Texture,rivals:[T.Group,Uint8Array]){
  const solar=light('apex',scene,sky,sun)
  scene.userData.impulseBend=true
  const unit=await raceUnit(scene,maps,car,...rivals,false,blocking)
  mark(scene)
  const orange=unit.grid.findIndex(r=>r.c.number===81)
  const red=unit.grid.findIndex(r=>r.c.number===16)
  // The portrait model has no sprung chassis group. Leave all four
  // uprights on the road while the body and its occupant take the load.
  const body=car.getObjectByName('MCL39')!
  const sprung=body.children.filter(o=>!o.name.startsWith('Steer_'))
  const local=(index:number,x:number,y:number,z:number)=>{
    const root=unit.grid[index].root
    return new T.Vector3(x,y,z).applyQuaternion(root.quaternion).add(root.position)
  }
  const A=(x:number,y:number,z:number)=>local(orange,x,y,z)
  const B=(x:number,y:number,z:number)=>local(red,x,y,z)
  return (t:number,update:boolean,step:number,count:number)=>{
    const f=t*24
    unit.move(t)

    let focus=1, radius=.008
    function view(eye:T.Vector3,target:T.Vector3,fov:number,roll=0,stop=.009){
      camera.position.copy(eye)
      camera.near=.04
      camera.fov=fov
      camera.lookAt(target)
      camera.rotateZ(roll)
      camera.updateProjectionMatrix()
      focus=eye.distanceTo(target)
      radius=stop
    }
    const centre=()=>A(0,.65,0).lerp(B(0,.65,0),.44)
    if(f<60){
      const u=smooth(f,5,62)
      const eye=point(finish+progress(f)-9.5,1.56-2.74*u,2.16+5.1*u)
      view(eye,A(0,.58,-2.12).lerp(centre(),u),30+10*u,.022-.044*u)
    }else if(f<126){
      // Hold a fixed compass bearing across Shanghai's final left. Looking
      // along its bisector keeps both straights visible behind the drivers.
      const u=smooth(f,62,89),v=smooth(f,108,126)
      const look=centre().lerp(point(finish-268,0,.58),(.037+.18*u)*(1-v))
      const eye=look.clone().add(new T.Vector3(-15,17.9,23))
      view(eye,look,32-8.3*u+1.2*v,0,.005)
    }else if(f<174){
      const u=(f-126)/48
      view(point(finish-228.5,6.74,.68+1.03*u),centre(),24+36*sin(PI*u)**2,.025-.042*u)
    }else if(f<216){
      const u=(f-174)/42
      view(B(1.63-.32*u,.995-.082*u,-.47-.26*u),B(.018,.713+.024*u,-.075+.04*u),19.4-1.35*u,-.025*u,.004)
    }else if(f<256){
      const u=(f-216)/40
      view(A(-.581+.053*u,.864+.016*u,-.376-.098*u),A(-.081,.662,-.178),43.35+.5*u,.008-.028*u,.006)
    }else if(f<304){
      const u=(f-256)/48
      const shift=smooth(u,0,.95)
      view(B(.19+3.94*shift,1.36+1.48*shift,1.34-4.56*shift),
        B(0,.74,0).lerp(A(0,.71,-.23),1-.47*shift),46+8*u,-.027+.05*u,.005)
    }else if(f<374){
      const u=(f-304)/70
      view(A(3.18+1.9*u,2.04+.78*u,-11.6+2.78*u),centre(),31+12.4*sin(u*PI),-.028+.036*u)
    }else{
      const u=(f-374)/86
      view(point(finish-18-32*u,9.85+10*u,9.7+46*u),point(finish-5+160*u,0,.37),39+8*u,.014-.042*u)
    }
    aperture(camera,focus,step,count,radius)
    const index=f>=174&&f<216?red:orange
    sun.target.position.copy(f<374?unit.grid[index].root.position:point(finish,0))
    sun.position.copy(sun.target.position).addScaledVector(solar,94)
    showTurn(unit,camera,index,red,f)
    const dive=(start:number,end:number)=>-.0085*(smooth(f,start,start+9)-smooth(f,end-8,end))
    const roll=(turn:number,exit:number)=>-.017*sin(PI*smooth(f,turn,exit))
    const leader=unit.grid[red].root.getObjectByName('Chassis')
    if(leader&&f<125){
      leader.rotation.x=dive(33,87)
      leader.rotation.z=roll(72,109)
    }
    for(const part of sprung){
      part.rotation.x=dive(49,100)+.0036*(smooth(f,112,121)-smooth(f,130,146))
      part.rotation.z=roll(69,127)
    }
    if(f>=174&&f<216){
      const unwind=.074*(1-smooth(f,175,186))-.024*(smooth(f,180,186)-smooth(f,186,193))
      gloves(unit.grid[red].root,unwind+.009*sin(f*.6),16)
    }
    if(f>=216&&f<304){
      const unwind=-.129*(smooth(f,243,253)-smooth(f,255,273))+.098*(smooth(f,273,288)-smooth(f,288,303))
      gloves(unit.grid[orange].root,unwind+.006*sin(f*.61),81)
    }
    // The leader checks his mirror. The chaser looks for the opening
    // on the right before changing line.
    for(const i of [orange,red]){
      const helmet=unit.grid[i].root.getObjectByName('Racing helmet')
      if(!helmet)continue
      const check=i===orange?smooth(f,217,227)-smooth(f,230,242):smooth(f,187,196)-smooth(f,203,215)
      const brace=i===orange?smooth(f,237,248)-smooth(f,248,260):smooth(f,175,184)-smooth(f,184,194)
      const look=i===orange?.07*check-.235*(smooth(f,232,240)-smooth(f,244,255)):-.25*check
      helmet.position.set(-.031*look,.723-.006*brace,.037+.009*brace-.006*check)
      helmet.rotation.y=look+.014*sin(.29*f)
      helmet.rotation.z=.074*sin(PI*smooth(f,106,185))+.013*sin(.62*f)+.123*look
      helmet.rotation.x=.011*sin(.28*f)+.006*sin(f*1.75)-.089*brace-.042*check
        +.067*Math.exp(-(((f-(i===red?56:77))/14)**2))
    }
  }
}
