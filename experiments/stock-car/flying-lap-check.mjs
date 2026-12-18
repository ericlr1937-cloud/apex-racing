// node flying-lap-check.mjs [render directory/take.json]
// Check continuity between cuts, including spans where a car is off screen.
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const result = await build({
  stdin: {
    contents: "export {circuit} from './circuit'; export {plan,exposure} from './flying-lap-plan'",
    resolveDir: fileURLToPath(new URL('.', import.meta.url))
  }, write: false, bundle: true, format: 'esm'
})
const { circuit, plan, exposure } = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64')
)
const csv = await readFile(new URL('../../output/stock-car/assets/routes/Quays.csv',import.meta.url),'utf8')
const line = 136
const road = circuit(csv,line,'quays')
const { take, motion } = plan(road.length,s=>1/road.sample(s).bendRadius)
assert.equal(take.fps,24)
assert.equal(take.cuts[0].id,'opening')
assert.equal(take.cuts.at(-1).id,'print')
assert.equal(take.cuts.filter(c=>c.id==='print').length,1)
for (const [i,c] of take.cuts.entries()) {
  assert.ok(Number.isInteger(c.t*take.fps) && c.t*take.fps<take.frames)
  if (i) assert.ok(c.t>take.cuts[i-1].t)
}
if (process.argv[2]) {
  const rendered = JSON.parse(await readFile(process.argv[2],'utf8'))
  for (const k of ['fps','frames','cuts','line']) assert.deepEqual(rendered[k],take[k])
  assert.equal(rendered.samples.length,take.frames)
  for (const [i,row] of take.samples.entries()) {
    for (const [k,v] of Object.entries(row))
      assert.ok(Math.abs(rendered.samples[i][k]-v)<1e-7,'Different take at frame '+i+' in '+k)
  }
}

// Approximate each car with a 5.00 x 2.12 m rectangle in the road plane.
// Reproduce the yaw used by the render rig. Test both local axes of both
// cars so that a diagonal approach in a bend is checked as well.
const dot = (a,b)=>a[0]*b[0]+a[1]*b[1]
const size = (car,axis)=>2.50*Math.abs(dot(car.f,axis))+1.06*Math.abs(dot(car.r,axis))
function box(s,d,speed,change){
  const c=road.sample(s), h=c.heading-Math.atan2(change,speed*.17)
  const r=[Math.cos(h),-Math.sin(h)], f=[-Math.sin(h),-Math.cos(h)]
  const normal=[Math.cos(c.heading),-Math.sin(c.heading)]
  const edge=Math.min(c.right-d,c.left+d)-size({r,f},normal)
  return {f,r,edge,x:c.x+d*normal[0],z:c.z+d*normal[1]}
}
function separation(a,b){
  const delta=[b.x-a.x,b.z-a.z]
  return Math.max(...[a.r,a.f,b.r,b.f].map(axis=>
    Math.abs(dot(delta,axis))-size(a,axis)-size(b,axis)))
}
let edge=Infinity, gap=Infinity
const passes=[], crossings={a:[],b:[]}
let prev=motion(0)
for(let i=1;i<take.frames*5;i++){
  const t=i/120, p=motion(t)
  for(const key of ['a','b']){
    const travel=p[key]-prev[key]
    assert.ok(travel>0&&travel<70/120,'Discontinuous motion at '+t)
    for(const mark of [line,line+road.length]) {
      if(prev[key]<mark&&p[key]>=mark)crossings[key].push(t)
    }
  }
  if((prev.b>=prev.a)!==(p.b>=p.a))passes.push(t)
  const l=motion(Math.max(0,t-.085)), r=motion(t+.085)
  const a=box(p.a,p.da,p.v,r.da-l.da), b=box(p.b,p.db,p.w,r.db-l.db)
  edge=Math.min(edge,a.edge,b.edge)
  gap=Math.min(gap,separation(a,b))
  assert.ok(gap>0 && edge>0,'Clearance lost at '+t)
  prev=p
}
assert.ok(crossings.a.length===2 && crossings.b.length===2)
assert.equal(passes.length,3)
assert.equal(passes[0],exposure)
assert.equal(take.line,crossings.b[1])
assert.ok(passes[2]<take.line&&take.line<crossings.a[1]&&crossings.a[1]<take.cuts.at(-1).t)
console.log({metres:road.length,frames:take.frames,cuts:take.cuts.length,crossings,passes,
  minBoxGap:gap,minRoadMargin:edge})
