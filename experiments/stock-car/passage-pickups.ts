import * as T from 'three'
import { point } from './track'

// Contiguous source roll for the alternate harbour angles. Each interval
// refers to an absolute frame in the same lap as the engine recording.
export const ranges=[[364,415],[511,573],[975,1174],[1681,1767],[1820,1852]]
export function clock(frame:number){
  for(const [a,b] of ranges){
    if(frame<b-a)return (a+frame)/24
    frame-=b-a
  }
  throw Error('Outside the harbour roll')
}

// Short-lived water still being flung off the leading axle as the light
// returns. Use the actual wheel centres and tangential speed for each frame.
export function runoff(blue:T.Group){
  const geometry=new T.BufferGeometry()
  const seed=new Float32Array(3*40960)
  let random=818
  for(let i=0;i<seed.length;i++)seed[i]=(random=random*16807%2147483647)/2147483647
  geometry.setAttribute('position',new T.BufferAttribute(seed,3))
  const clock={value:0},speed={value:0},amount={value:0}
  const wheels=['FL','FR','RL','RR'].map(id=>blue.getObjectByName('Wheel_'+id)!)
  const hubs=wheels.map(()=>new T.Vector3())
  const water=new T.Points(geometry,new T.ShaderMaterial({
    depthWrite:false,transparent:true,
    uniforms:{clock,speed,amount,hubs:{value:hubs}},
    vertexShader:`
      uniform float clock,speed,amount;
      uniform vec3 hubs[4];
      varying float gain;
      void main(){
        int hub=gl_VertexID%4;
        vec3 p=hubs[hub];
        float side=sign(p.x);
        float u=fract(position.x+clock*6.);
        float age=u/6.;
        float lift=position.y*position.y;
        p.z+=.036+age*speed*(.23+.46*position.z);
        p.x+=side*(.12*position.z+age*(2.1+6.4*position.z));
        p.y=.012+age*(.23+lift*3.18-4.905*age);
        vec4 v=modelViewMatrix*vec4(p,1.);
        float d=(.00131+.00166*lift)*projectionMatrix[1][1]*540./max(.18,-v.z);
        gl_PointSize=clamp(d,1.15,8.);
        gain=amount*(1.-u)*(1.-u)*smoothstep(0.,.024,p.y)*smoothstep(.08,.45,-v.z)*min(1.,d);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float gain;
      void main(){
        gl_FragColor=vec4(.66,.78,.89,gain*(1.-smoothstep(.04,.5,length(gl_PointCoord-.5))));
      }`
  }))
  water.frustumCulled=false
  blue.add(water)
  return (t:number,w:number,wet:number)=>{
    water.visible=wet>0
    if(!water.visible)return
    clock.value=t
    speed.value=w
    amount.value=.78*wet
    wheels.forEach((wheel,i)=>blue.worldToLocal(wheel.getWorldPosition(hubs[i])))
  }
}

type Lens=(c:T.PerspectiveCamera,eye:T.Vector3,look:T.Vector3,fov:number,roll?:number)=>number
export function retake(t:number,camera:T.PerspectiveCamera,aim:Lens,yellow:T.Group,blue:T.Group,
    a:number,b:number,body:T.Group){
  const f=24*t
  const A=(x:number,y:number,z:number)=>yellow.localToWorld(new T.Vector3(x,y,z))
  const B=(x:number,y:number,z:number)=>blue.localToWorld(new T.Vector3(x,y,z))
  const centre=A(0,.72,0).lerp(B(0,.72,0),.5)
  const m=(a+b)*.5
  if(f<415){
    // Resume on the leading blue car, low and looking back as the spray clears.
    const u=(f-364)/51,crane=T.MathUtils.smoothstep(u,.08,1)
    return aim(camera,B(-1.61-2.25*crane-.51*u,.185+.32*crane+.48*u,-1.96-4.73*crane-.55*u),
      B(-.93+.25*crane,.34+.31*u,-1.43+.88*crane),35-5*u,-.032+.034*u)
  }
  if(f<573){
    const u=(f-511)/62
    return aim(camera,B(.96,1.21,1.38),A(.1,.8,-1.8),29+4*u,.02-.04*u)
  }
  if(f<1040){
    const u=(f-975)/65
    const eye=A(.49,1.52+.12*u,1.21),look=B(-.11,.61,1.2).lerp(A(.19,.81,-3.6),.36)
    return aim(camera,eye,look,48,-.042+.046*u)
  }
  if(f<1104){
    // Stay bolted to the blue door while the yellow nose gains a car length.
    const u=(f-1040)/64
    const eye=B(-1.17,.74+.1*u,-1.44)
    return aim(camera,eye,A(.22,.7,-.07),38+15*u,-.03+.06*u)
  }
  if(f<1174){
    const u=(f-1104)/70
    camera.up.copy(point(m+1,0)).sub(point(m-1,0)).normalize()
    return aim(camera,point(m-6+12*u,1.2+2*u,14.4+9*u),centre,33+.91*u,-.55-.52*u)
  }
  if(f<1767){
    const u=(f-1681)/86
    const eye=B(-1.22+.32*u,1.66+.68*u,2.92+4.8*u)
    return aim(camera,eye,B(0,.84,-4).lerp(A(0,.75,1),.34),38+.58*u,.035-.062*u)
  }
  // Return to the actual camera body. The next cut occupies its optical axis.
  const u=(f-1820)/32
  body.rotation.y+=.15*(1-u)
  body.rotation.x-=.18*(1-u)
  const local=(x:number,y:number,z:number)=>body.localToWorld(new T.Vector3(x,y,z))
  const detail=local(37,35,-1)
  aim(camera,local(105-43*u,82-23*u,71+36*u),detail,27+3*u,-.095+.13*u)
  return camera.position.distanceTo(local(53-21*u,45-12*u,-8+16*u))
}
