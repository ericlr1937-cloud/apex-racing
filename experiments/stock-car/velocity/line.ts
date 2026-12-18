// Road station is measured along the middle stripe. Sample the two driven
// paths by actual wheel travel, including the difference between lines.
import {Vector3} from 'three'
const {sin,cos,PI,atan2,hypot}=Math
const unit=.10
export const clamp=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x))
export function smooth(x:number,a:number,b:number) {
  const u=clamp((x-a)/(b-a))
  return u*u*u*(10+u*(6*u-15))
}
function arc(s:number,R:number,ramp:number){
  const span=PI*.5*R
  return s<0?0:s<ramp?.5*s*s/ramp/R:s<span?(s-.5*ramp)/R:
    s<span+ramp?PI/2-.5*(span+ramp-s)**2/ramp/R:PI/2
}
export const yaw=(s:number)=>arc(s-545,47,22)-arc(s-751,112,33)
const survey=[new Vector3(0,0,0)]
for(let i=1;i<=16100;i++){
  const h=yaw((i-.5)*unit)
  survey.push(survey[i-1].clone().add(new Vector3(-sin(h)*unit,0,-cos(h)*unit)))
}
export function road(s:number,x=0,y=0){
  if(s<0)return new Vector3(x,y,-s)
  const h=yaw(s), j=Math.floor(s/unit)
  return survey[j].clone().lerp(survey[j+1],s/unit-j).add(new Vector3(x*cos(h),y,-x*sin(h)))
}
const blend=(s:number,keys:number[][])=>{
  let prev=keys[0]
  for(const next of keys.slice(1)){
    if(s<=next[0])return prev[1]+(next[1]-prev[1])*smooth(s,prev[0],next[0])
    prev=next
  }
  return prev[1]
}
function lane(s:number,orange:boolean){
  return blend(s,orange?
    [[0,-2.55],[91,-2.55],[188,.9],[285,2.3],[421,1.2],[507,4.38],[592,-4.90],[681,3.58],[737,2.4],[857,4.9],[968,-.92],[1090,1.76],[1370,2.8]]:
    [[0,2.55],[93,2.55],[198,3.94],[290,3.6],[395,2.1],[512,4.57],[590,-4.38],[670,4.72],[746,-3.45],[855,1.65],[973,-4.65],[1090,-2.51],[1370,-.8]])
}
export function pose(s:number,orange:boolean){
  const path=(u:number)=>road(u,lane(u,orange))
  const heading=(u:number)=>{const a=path(u-2),b=path(u+2);return atan2(a.x-b.x,a.z-b.z)}
  const h=heading(s), k=(heading(s+2)-heading(s-2))/4
  const p=path(s)
  const rel=(x:number,y:number,z:number)=>p.clone().add(new Vector3(x*cos(h)+z*sin(h),y,z*cos(h)-x*sin(h)))
  return {p,h,k,rel}
}
export const launch=3.25
export function motion(orange:boolean){
  const start=orange?23:35
  const table=[{s:start,v:0,t:launch+(orange?0:.055),d:0}]
  for(let j=1;j<=13900;j++){
    const prev=table[j-1],s=start+j*unit
    const a=lane(s,orange),b=lane(prev.s,orange)
    const dx=hypot((1+(a+b)*.5*(yaw(s)-yaw(prev.s))/unit)*unit,a-b)
    const limit=blend(s,[[0,71],[450,71],[463,70],[549,34],[577,33],[607,33],[689,49],[727,50],[824,51],[945,54],[1030,orange?62:59],[1240,orange?72:67]])
    const thrust=blend(s,[[0,orange?12.35:13.4],[50,orange?11.4:12.4],[145,orange?9.25:10.1],[260,6.75],[427,3],[522,4],[585,10.4],[660,9],[967,orange?10.9:8.4],[1105,orange?6.75:3.4],[1260,3.48]])
    const v=Math.min(limit,Math.sqrt(prev.v**2+2*thrust*dx))
    table.push({s,v,t:prev.t+2*dx/(prev.v+v),d:prev.d+dx})
  }
  function at(t:number){
    if(t<=table[0].t)return {...table[0],a:0}
    let i=0,j=table.length-1
    while(j>i+1){const m=(i+j)>>1;if(table[m].t>t) j=m;else i=m}
    const l=table[i],r=table[j],q=clamp((t-l.t)/(r.t-l.t)),v=l.v+(r.v-l.v)*q
    const f=q*(v+l.v)/(l.v+r.v)
    return {s:l.s+unit*f,v,t,d:l.d+(r.d-l.d)*f,a:(r.v-l.v)/(r.t-l.t)}
  }
  return {at,table}
}
export const orange=motion(true),red=motion(false)
