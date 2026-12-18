import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
export const {sin,cos,abs,PI,exp,sqrt,pow,max,min}=Math
export const sat=x=>min(1,max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x)),mix=(a,b,t)=>a+(b-a)*t
export const vec=(...v)=>new T.Vector3(...v),random=(s=81)=>()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
export const mat=(color,roughness=.55,metalness=.02,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra})
export function add(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}
export const group=(p,...a)=>add(p,new T.Group(),...a)
export function mesh(p,g,c,...a){let o=new T.Mesh(g,c.isMaterial?c:mat(c));o.castShadow=o.receiveShadow=true;return add(p,o,...a)}
export const box=(p,c,x,y,z,w,h,d,r=0)=>mesh(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z)
export function oval(p,c,x,y,z,w,h,d){let o=mesh(p,new T.SphereGeometry(1,28,18),c,x,y,z);o.scale.set(w,h,d);return o}
export function tube(p,c,a,b,r=.02,rr=r,n=18){let v=vec(...b).sub(vec(...a)),o=mesh(p,new T.CylinderGeometry(rr,r,v.length(),n),c,...vec(...a).lerp(vec(...b),.5).toArray());o.quaternion.setFromUnitVectors(vec(0,1,0),v.normalize());return o}
export function line(p,c,points,r=.01){return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>vec(...a))),32,r,10,false),c)}
export function array(p,geo,c,n,fn,shadow=false){let o=new T.InstancedMesh(geo,c,n),tmp=new T.Object3D();o.receiveShadow=true;o.castShadow=shadow;for(let i=0;i<n;i++){let clr=fn(tmp,i);tmp.updateMatrix();o.setMatrixAt(i,tmp.matrix);if(clr!==undefined)o.setColorAt(i,new T.Color(clr))}p.add(o);return o}
export function canvas(w,h,paint){let c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
const images={}
export function image(name){return images[name]??=new T.TextureLoader().loadAsync(name.startsWith('/')?name:'/assets/'+name)}
export async function tiled(name,x=1,y=x,raw=false){let t=(await image(name)).clone();if(!raw)t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(x,y);t.anisotropy=8;t.needsUpdate=true;return t}
export function point(p,color,i,x,y,z,r=9){return add(p,new T.PointLight(color,i,r,2),x,y,z)}
export const shine=(color,i=2)=>mat(color,.2,.35,{emissive:color,emissiveIntensity:i})
export function relief(p,c,wx,wz,nx,nz,fn,shade){const g=new T.PlaneGeometry(wx,wz,nx,nz).rotateX(-PI/2),v=g.attributes.position,cols=[];for(let i=0;i<v.count;i++){const x=v.getX(i),z=v.getZ(i),y=fn(x,z);v.setY(i,y);if(shade)cols.push(...shade(x,y,z).toArray())}
 if(shade){g.setAttribute('color',new T.Float32BufferAttribute(cols,3));c.vertexColors=true}g.computeVertexNormals();const out=mesh(p,g,c);out.castShadow=false;return out}
const r=random(213),grid=Float32Array.from({length:65536},()=>r()*2-1)
function noise(a,b){let x=Math.floor(a),y=Math.floor(b),ix=smooth(a-x),iy=smooth(b-y),v=(a,b)=>grid[(a&255)+256*(b&255)];return mix(mix(v(x,y),v(x+1,y),ix),mix(v(x,y+1),v(x+1,y+1),ix),iy)}
export function fb(x,z,k=5){let n=0,a=.56;for(let i=0;i<k;i++){n+=noise(x,z)*a;[x,z]=[1.75*x+1.11*z,-1.11*x+1.75*z];a*=.51}return n}
export function grit(seed,base=205){const rand=random(seed),t=canvas(512,512,g=>{let data=g.createImageData(512,512);for(let i=0;i<data.data.length;i+=4){let c=base+60*(rand()-.5)+36*fb((i/4%512)/30,Math.floor(i/2048)/30,4);data.data.set([c,c,c,255],i)}g.putImageData(data,0,0)});t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(120,120);return t}
export function soft(){return canvas(128,128,g=>{let a=g.createRadialGradient(64,64,0,64,64,64);a.addColorStop(0,'white');a.addColorStop(.32,'rgba(255,255,255,.6)');a.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=a;g.fillRect(0,0,128,128)})}

