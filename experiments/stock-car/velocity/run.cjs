// Export the very same timed poses used by the cameras, 4 checks per frame.
const {buildSync}=require('esbuild')
const path=require('node:path')
const assert=require('node:assert/strict')
const result=buildSync({entryPoints:[path.join(__dirname,'line.ts')],bundle:true,platform:'node',format:'cjs',external:['three'],write:false})
const mod={}
new Function('module','exports','require',result.outputFiles[0].text)(mod,mod,require)
const {orange,red,pose,yaw,road}=mod.exports
const distance=(a,b)=>a.p.distanceTo(b.p)
let clearance=Infinity,minRad=Infinity,sideG=0,peak=0,brake=0
let times=[0,0],pass=0
const cars=[orange,red]
const out=[]
for(let f=0;f<=708*4;f++){
  const t=f/96
  const pair=cars.map((car,j)=>{
    const {v,a,s}=car.at(t),{p,h,k,rel}=pose(s,j===0)
    const middle=road(s)
    assert.ok(distance({p:middle},{p})<=5.16)
    sideG=Math.max(sideG,Math.abs(v*v*k)/9.81)
    minRad=Math.min(minRad,1/Math.abs(k))
    peak=Math.max(peak,v)
    brake=Math.max(brake,-a/9.81)
    if(s>=1196&&!times[j])times[j]=t
    return {s,v,a,p,h,k,rel}
  })
  const [a,b]=pair
  if(!pass&&a.s>=b.s)pass=t
  // Separating axes of two boxes 5.70 m by 2.04 m. Each is centred on
  // the model origin, and extended to include the rear and front wings.
  let gap=-Infinity
  for(const ego of pair)for(const h of [ego.h,ego.h+Math.PI/2]){
    const width=car=>1.02*Math.abs(Math.cos(h-car.h))+2.85*Math.abs(Math.sin(h-car.h))
    const d=Math.abs((a.p.x-b.p.x)*Math.cos(h)-(a.p.z-b.p.z)*Math.sin(h))
    gap=Math.max(gap,d-width(a)-width(b))
  }
  clearance=Math.min(clearance,gap)
  out.push([t,...pair.flatMap(car=>[car.s,car.v,car.a,car.k*car.v**2])])
}
assert(clearance>.25)
assert(times[0]>pass&&times[1]>times[0])
console.error(JSON.stringify({clearance,pass,times,minRad,sideG,peak,brake}))
process.stdout.write(JSON.stringify(out))
