// One timeline for the camera, suspension, tyres and both engine stems.
// Metres are unwrapped, including when the cars cross the timing stripe.
export const exposure=13.25
const rate=120
const clamp=(x:number)=>Math.max(0,Math.min(x,1))
function ease(x:number,a:number,b:number){
  const q=clamp((x-a)/(b-a))
  return q*q*(3-2*q)
}
function first(t:number){
  const u=t-2,dt=t-exposure
  const a=32+22*u+.63*u*u
  const q=clamp((t-6.71)/.18)
  const ramp=.18*q**3*(1-q*.5)+Math.max(0,t-6.89)
  return [a,a+2.95*dt+.115*dt*dt+.44*(t-6.8-ramp)]
}
const knots=[
  [first(exposure)[0],36.175],[475,46],[530,49],[601,34],[635,33],[712,41],[819,53],
  [884,51],[972,35],[1029,34],[1110,41],[1185,33],[1220,34],[1323,47],[1360,46],
  [1441,33],[1487,34],[1588,46],[1735,58],[1802,49],[1875,35],[1923,29.5],
  [2018,42],[2048,42],[2120,33],[2180,35],[2247,39],[2318,32],[2360,34],
  [2490,49],[2560,54],[2608,51],[2682,37],[2728,34],[2838,45],[2942,53],[3080,59],
  [3170,62],[3260,54],[3420,46]
]
function speed(s:number){
  let i=1
  while(i<knots.length-1&&knots[i][0]<s)i++
  const [a,u]=knots[i-1],[b,v]=knots[i]
  const p=clamp((s-a)/(b-a))
  return Math.sqrt(u*u+(v*v-u*u)*p)
}
function gap(s:number,t:number){
  // The M4 takes the lead, is caught on the back straight, then comes out
  // of the last bend with a better run. Do not reverse either car to do it.
  const dt=t-exposure
  return 8.85*(1-Math.exp(-dt/3))+3.3*ease(s,690,970)-6.6*ease(s,1025,1310)
    +2.2*ease(s,1320,1450)-17.1*ease(s,1460,1860)+4.4*ease(s,2000,2270)
    -6.2*ease(s,2330,2610)+3.3*ease(s,2680,2790)+14*ease(s,2790,3270)
}
function path(s:number){
  // Open the radius through each apex and leave the other lane free on a pass.
  const apex=[[620,1],[1010,1],[1192,-1],[1450,1],[1915,1],[2144,-1],[2327,1],[2718,1]]
  return apex.reduce((d,[mid,sign])=>{
    const u=(s-mid)/83
    return d+sign*(3.25*Math.exp(-u*u)-1.74*Math.exp(-((Math.abs(u)-1.82)**2)))
  },0)*ease(s,430,528)*(1-ease(s,2820,2985))
}
export function plan(length:number,curvature:(s:number)=>number){
  const finish=length+136
  const positions:number[][]=[]
  let a=first(exposure)[0],b=a
  for(let i=0;i<rate*120;i++){
    const t=i/rate
    if(t<=exposure)[a,b]=first(t)
    else{
      a+=speed(a+speed(a)/rate*.5)/rate
      b=a+gap(a,t)
    }
    const merge=ease(Math.abs(b-a),5,9)*ease(a,440,585)
    const da=path(a)-1.61+1.41*merge,db=path(b)+1.61-1.41*merge
    positions.push([a,b,da,db])
    if(a>finish+390)break
  }
  const at=(s:number)=>positions.findIndex(p=>p[0]>=s)/rate
  const line=positions.findIndex(p=>Math.max(p[0],p[1])>=finish)/rate
  const frames=Math.round((line+5.5)*24)
  if(line<60||line>110)throw Error('Unexpected lap length')
  const cuts:{t:number,id:string}[]=[]
  function cut(t:number,id:string){cuts.push({t:Math.round(t*24)/24,id})}
  cut(0,'opening');cut(2.25,'bridge');cut(4.5,'driver');cut(6.25,'paddle')
  cut(7.5,'birds');cut(9.25,'mirror');cut(11.25,'lens');cut(13.5,'exit')
  for(const [s,id] of [[435,'brake'],[534,'cape'],[682,'coast'],[797,'wheel'],
    [890,'harbour'],[1008,'rooftops'],[1110,'street'],[1227,'slingshot'],
    [1354,'junction'],[1465,'draft'],[1568,'challenger'],[1660,'abreast'],
    [1762,'yellow'],[1850,'hairpin'],[1968,'bonnet'],[2070,'buildings'],
    [2184,'brakes'],[2285,'switchback'],[2405,'east'],[2540,'tow'],
    [2671,'lastTurn'],[2805,'charge'],[2907,'sprint'],[3024,'duel']] as const)cut(at(s),id)
  cut(line-.54,'stripe');cut(line+.74,'after');cut(line+3.08,'print')
  const gearA=[0],gearB=[0]
  const levelsA=[0,0,251,196,150,121],levelsB=[0,0,7200/29.88,5000/29.6635,135,108]
  const shiftsA:{t:number,gear:number}[]=[],shiftsB:{t:number,gear:number}[]=[]
  function velocity(i:number,k:number){
    const left=Math.max(0,i-1),right=i+1
    return (positions[right][k]-positions[left][k])*rate/(right-left)
  }
  for(let i=0;i<frames*5+4;i++){
    const t=i/rate
    for(const blue of [true,false]){
      const shifts=blue?shiftsB:shiftsA,gears=blue?gearB:gearA
      const ratios=blue?levelsB:levelsA
      const v=velocity(i,blue?1:0)
      let g=t<(blue?6.75:9.92)?2:3
      if(t>13.25){
        g=gears[i-1]
        const threshold=blue?7250:8550
        if(g<5&&v*ratios[g]>threshold)g++
        else if(g>3&&v*ratios[g-1]<threshold*.865)g--
      }
      if(i&&gears[i-1]!==g)shifts.push({t,gear:g})
      gears[i]=g
    }
  }
  function revs(t:number,v:number,shifts:typeof shiftsA,levels:number[]){
    let ratio=levels[2]
    for(const change of shifts){
      if(t<change.t)break
      ratio+=(levels[change.gear]-ratio)*ease(t,change.t,change.t+.15)
    }
    return v*ratio
  }
  function motion(t:number){
    const i=Math.floor(t*rate),u=t*rate-i
    const [a,b,da,db]=positions[i].map((x,k)=>x+(positions[i+1][k]-x)*u)
    const v=velocity(i,0),w=velocity(i,1)
    const rpmA=revs(t,v,shiftsA,levelsA),rpmB=revs(t,w,shiftsB,levelsB)
    return {t,a,b,da,db,v,w,rpmA,rpmB,gearA:gearA[i],gearB:gearB[i],k:curvature((a+b)*.5)}
  }
  const samples=Array.from({length:frames},(_,n)=>motion(n/24))
  const take={fps:24,frames,line,cuts,samples}
  return {motion,take,shiftsA,shiftsB}
}
