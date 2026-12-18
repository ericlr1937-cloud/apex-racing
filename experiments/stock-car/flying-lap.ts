import * as T from 'three'
import { course,lap } from './race'
import { point } from './track'
import { plan } from './flying-lap-plan'
import { timingLine } from './flying-lap-line'

const smooth=T.MathUtils.smoothstep
type Aim=(c:T.PerspectiveCamera,eye:T.Vector3,look:T.Vector3,fov:number,roll?:number)=>number
type Pair=(a:number,b:number,da:number,db:number)=>void
type Run=ReturnType<typeof plan>['motion']

function sprung(car:T.Group,run:Run,blue:boolean,shifts:{t:number}[]){
  const body=car.getObjectByName('Chassis')!
  const lamps=new Set<T.MeshStandardMaterial>()
  car.traverse(o=>{
    if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&
      /Tail|taillight_top/.test(o.material.name))lamps.add(o.material)
  })
  return (t:number)=>{
    const p=run(t),before=run(Math.max(0,t-.085)),after=run(t+.085)
    const s=blue?p.b:p.a, speed=blue?p.w:p.v
    const offset=blue?after.db-before.db:after.da-before.da
    const accel=(blue?after.w-before.w:after.v-before.v)/.17
    const turn=speed*speed/course(s).bendRadius
    // Chassis follows the tangent of its actual lane changes. Leave contact
    // patches planted while the sprung mass rolls away from the apex.
    car.rotateY(-Math.atan2(offset,speed*.17))
    let impulse=0
    for(const change of shifts){
      const dt=t-change.t
      if(dt>=0&&dt<.85)impulse+=1.54*Math.exp(-dt*8.3)*Math.sin(dt*21)
    }
    body.rotation.x=T.MathUtils.clamp(accel*.0012,-.014,.007)-impulse*.0074
    body.rotation.z=T.MathUtils.clamp(turn*.00177,-.026,.026)
    for(const m of lamps)m.emissiveIntensity=1.08+3.8*smooth(-accel,.7,4.6)
    return impulse
  }
}

export function flyingLap(scene:T.Scene,camera:T.PerspectiveCamera,yellow:T.Group,blue:T.Group,
  pair:Pair,aim:Aim){
  const {motion,take,shiftsA,shiftsB}=plan(lap,s=>1/course(s).bendRadius)
  const gold=sprung(yellow,motion,false,shiftsA)
  const steel=sprung(blue,motion,true,shiftsB)
  const stripe=timingLine(scene)
  function place(t:number){
    const {a,b,v,w,da,db}=motion(t)
    const cut=take.cuts.reduce((i,c,j)=>c.t<=t?j:i,0)
    const {id,t:start}=take.cuts[cut]
    const end=take.cuts[cut+1]?.t??take.frames/24
    const u=(t-start)/(end-start)
    pair(a,b,da,db)
    gold(t)
    const kick=steel(t)
    stripe(t,take.line)
    const m=.5*(a+b),d=.5*(da+db)
    const A=(x=0,y=.73,z=0)=>new T.Vector3(x,y,z).applyQuaternion(yellow.quaternion).add(yellow.position)
    const B=(x=0,y=.73,z=0)=>new T.Vector3(x,y,z).applyQuaternion(blue.quaternion).add(blue.position)
    const two=(h=.73,f=.5)=>A(0,h).lerp(B(0,h),f)
    const lens=(eye:T.Vector3,look:T.Vector3,fov:number,tilt=0)=>aim(camera,eye,look,fov,tilt)
    const trackside=(s:number,x:number,height:number,floor:number,span:number)=>{
      const p=point(s,x,height),target=two(.78)
      return lens(p,target,Math.max(floor,2*Math.atan(span/p.distanceTo(target))*180/Math.PI))
    }
    const angle=()=>{
      switch(id){
        case 'opening':
          return lens(point(m+38-u*13,-7+u*5,5.2-3.96*u),two(.68,.23),16.2+u*7,-.025+.023*u)
        case 'exit':
          return lens(point(363,8.87,1.26),two(.75,.62),30-23.4*smooth(u,0,1),.018)
        case 'brake':
          return lens(B(2.6+.88*u,.71+.43*u,5.95+.82*u),B(.05,.68,-.5),28-.7*u,.03)
        case 'cape':
          return lens(point(m-27+21*u,-17.5+2*u,11.6+21*u),two(.8),32+5*u,.1-.14*u)
        case 'coast':
          return lens(point(m+21,-8.7+u*4,1.28-u*.55),two(.76,.7),13.8+.8*u,.013)
        case 'wheel':
          return lens(B(-2.18-.46*u,.38+.15*u,-1.03+.64*u),B(-.902,.38,-1.48),36-7*u,-.07+.034*u)
        case 'harbour':
          return lens(point(m-20,-6+3*u,4.75-u*2.29),two(.75,.33),17+2.8*u)
        case 'rooftops':
          return lens(point(m+5,5,46+u*7),point(m-1,-7,.38),38,.45-.65*u)
        case 'street':
          return trackside(1172,-9.87,1.32,6.8,4.85)
        case 'slingshot':
          return lens(A(.03,1.50,1.1),B(.15,.71,-.15),41,-.018)
        case 'junction':
          return trackside(1422,9.6,.52,7,4.76)
        case 'draft':
          return lens(B(-.86,1.14,1.41),A(.04,.72,-.13),36,-.016)
        case 'challenger':
          return lens(point(m-9,d-4-.5*u,2.84-1.7*u),two(.74),31,.018)
        case 'abreast':
          return lens(point(m+.92,-8.75,1.15+2*u),two(.78),34+.71*u,-.027)
        case 'yellow':
          return lens(point(a+6.84,da+3.14,.68),A(.12,.74,-.66),21,.027-.04*u)
        case 'hairpin':
          return lens(point(m+16,-6,22+u*8),two(.46),39,.152-.13*u)
        case 'bonnet':
          return lens(A(-.29,1.215,-.61),point(a+26,0,.51),48)
        case 'buildings':
          return lens(point(m-22,3.83,10.6+u*5.4),two(.81,.39),31,-.025)
        case 'brakes':
          return lens(A(-1.72-.68*u,.47+.24*u,4.1),A(-.48,.56,1.55),31,.051)
        case 'switchback':
          return lens(point(m+15,3,3.82-2.36*u),two(.8,.42),23,.047)
        case 'east':
          return lens(point(m-7,4,28-10*u),two(.76),38,.23-.18*u)
        case 'tow':
          return trackside(2613,9.44,1.82,5.8,5.03)
        case 'lastTurn':
          return lens(point(m-24,-5.6,3.4+u*6.3),two(1,.52),20+.8*u,-.043)
        case 'sprint':
          return lens(point(m-8.5,6.7,1.09+u*.64),two(.78),27-1.82*u,-.031)
        case 'duel':
          return lens(point(m+8.8,-2.65+1.28*u,.48+.18*u),two(.68),27.6)
        case 'stripe':
          return trackside(lap+136,-10.4,3.62,14.5,5.25)
        case 'after':
          return lens(point(m-22,4.2,6+u*19),point(m+9,-2,1),26+11*u,.017-.052*u)
        default:throw new Error('Unknown shot '+id)
      }
    }
    return {a,b,v,w,id,u,angle,kick}
  }
  return {take,place, motion}
}
