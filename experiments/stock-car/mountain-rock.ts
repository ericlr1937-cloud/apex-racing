import * as T from 'three'
import { rng } from './crosscut-set'

// Bake the joints and beds once. The two projections on the mountainside
// share a bedding plane but expose different fractures on each face.
export function rockRelief() {
  const size=512,mask=size-1,random=rng(79469)
  const lattice=Float32Array.from({length:size*size},()=>random()-.5)
  const height=new Float32Array(size*size)
  const pixels=new Uint8Array(size*size*4)
  const at=(x:number,y:number)=>(x&mask)+size*(y&mask)
  const smooth=(x:number)=>x*x*(3-2*x)
  const byte=(x:number)=>Math.round(255*Math.max(0,Math.min(1,x)))
  // Power-of-two lattice periods make both the displacement and its
  // derivatives continuous across the edges, even after the domain warp.
  function sample(u:number,v:number,w:number,h=w){
    const x=u*w,y=v*h,i=Math.floor(x),j=Math.floor(y)
    const a=i&(w-1),b=(i+1)&(w-1),c=(j&(h-1))*size,d=((j+1)&(h-1))*size
    const f=smooth(x-i),g=smooth(y-j)
    return ((1-f)*lattice[a+c]+f*lattice[b+c])*(1-g)+((1-f)*lattice[a+d]+f*lattice[b+d])*g
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/size,y=j/size
    const u=x+.14*sample(x,y,4,2)+.039*sample(x,y,16,8)+.013*sample(x,y,32,16)
    const v=y+.055*sample(x+.31,y,4)+.019*sample(x,y,16,8)
    // Crosscut the long joints at oblique angles. Integer shears preserve
    // the periodic boundary without exposing a rectangular lattice.
    const seam=Math.abs(.72*sample(u,v-u,16,4)+.37*sample(u+v,v,32,8)+.19*sample(u,v,64,32))
    const joint=smooth(Math.min(1,seam/.19))
    const bed=.68*sample(u,v,8,32)+.34*sample(u-v,v,16,64)+.21*sample(u,v,64)
    const ledge=smooth(Math.min(1,Math.max(0,.5+bed*3.1)))
    const rock=.53*sample(u,v-u,8)+.27*sample(u-v,u+v,16)+.22*(joint-.62)+.21*(ledge-.5)
    const k=at(i,j)
    height[k]=rock
    pixels[k*4+2]=byte(.54+.41*rock+.19*(joint-.62)+.23*bed)
    pixels[k*4+3]=byte(.5+rock*.86)
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=at(i,j)*4
    pixels[k]=byte(.5+2.1*(height[at(i-1,j)]-height[at(i+1,j)]))
    pixels[k+1]=byte(.5+2.7*(height[at(i,j-1)]-height[at(i,j+1)]))
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
