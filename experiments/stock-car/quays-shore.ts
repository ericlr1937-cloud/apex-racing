import * as T from 'three'
import { stamp, point } from './track'
import { lap } from './race'
import { elapsed, wet } from './weather'
import { detail, type Surfaces } from './surfaces'

// Bake a periodic field of short, directional ripples. All weather presets
// still use their own sun, sky and fog through the standard lighting pass.
export function basin(scene: T.Scene, west: number, north: number) {
  let seed = 38412
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const chop = stamp(256,256,g => {
    const pixels = g.createImageData(256,256)
    const slope = new Float32Array(256*256*2)
    // Integral frequencies ensure both edges wrap with a continuous slope.
    const sine = Float32Array.from({length:256},(_,i) => Math.sin(i*Math.PI/128))
    for (let i=0; i<48; i++) {
      const k = 4 + Math.floor(rand()**2*55)
      const l = Math.round((rand()-.45)*k*1.4)
      const phase = Math.floor(256*rand())
      for (let y=0; y<256; y++) for (let x=0; x<256; x++) {
        const s = sine[(x*l+y*k+phase)&255]
        const j = 2*(256*y+x)
        slope[j] += s*l/k
        slope[j+1] += s
      }
    }
    for (let i=0; i<65536; i++) {
      pixels.data[4*i]=128+slope[i*2]*20
      pixels.data[4*i+1]=128+slope[i*2+1]*10
      pixels.data[4*i+2]=pixels.data[4*i+3]=255
    }
    g.putImageData(pixels,0,0)
  })
  chop.colorSpace = T.NoColorSpace
  chop.wrapS = chop.wrapT = T.RepeatWrapping
  chop.anisotropy = 2
  const material = new T.MeshStandardMaterial({
    color:0x174451, roughness:.167, metalness:.08, normalMap:chop,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.tideTime = elapsed
    shader.uniforms.squall = wet
    shader.fragmentShader = 'uniform float tideTime, squall;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `
        vec2 metres = (vNormalMapUv-.5)*3700.;
        vec2 flow = vec2(.031,-.055)*tideTime;
        vec2 swell = texture2D(normalMap,metres/25.+flow*.42).rg-.5;
        mat2 wind = mat2(.8,-.6,.6,.8);
        vec2 ripple = texture2D(normalMap,wind*metres/8.-flow).rg-.5;
        vec2 slope = swell*.36 + (ripple*wind)*(.19+.21*squall);
        normal = normalize(tbn*vec3(slope,1.));
        float bank = max(-metres.x-24.,metres.y-24.);
        float nearWall = 1.-smoothstep(.0,6.,bank+2.*slope.y);
        // Contact darkening at the wheel's landing, in its local axes.
        vec2 pier = abs(mat2(.8525,-.5227,.5227,.8525)*(metres+vec2(87.,176.)))-vec2(53.5,22.);
        nearWall = max(nearWall,1.-smoothstep(.0,6.,max(pier.x,pier.y)+3.*slope.x));
        float shallows = 1.-smoothstep(8.,86.,bank+8.*swell.x);
        diffuseColor.rgb *= mix(vec3(.74,.78,.87),vec3(.84,1.57,1.39),shallows);
      `)
      .replace('#include <opaque_fragment>', `
        outgoingLight *= 1.-.67*nearWall;
        #include <opaque_fragment>
      `)
  }
  const water = new T.Mesh(new T.PlaneGeometry(3700,3700).rotateX(-Math.PI/2),material)
  water.position.set(west,-1.5,north)
  water.receiveShadow = true
  scene.add(water)
}

// Use one transparent sheet for the road furniture. The markings are flat,
// with no height in the driving model or extra surfaces in the shadow pass.
export function streetWear(scene:T.Scene, photos:Surfaces) {
  let seed = 7613
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const marks = stamp(1024,512,g => {
    // Cast iron cover with an asphalt repair collar.
    g.save()
    g.translate(256,256)
    for (const [r,c] of [[220,'#1415184a'],[189,'#111417cc'],[181,'#544d43'],[170,'#191c1d'],
      [158,'#3c3b37'],[150,'#1e2023'],[143,'#313231']] as const) {
      g.fillStyle=c
      g.beginPath()
      g.arc(0,0,r,0,Math.PI*2)
      g.fill()
    }
    g.clip()
    g.rotate(.65)
    for(let y=-144;y<=144;y+=16) for(let x=-144;x<=144;x+=25) {
      const shift = (y/16)%2*12
      g.fillStyle='#17171a'
      g.fillRect(x+shift,y,16,8)
      g.fillStyle='#555147'
      g.fillRect(x+shift,y,16,4)
    }
    g.restore()
    // Jagged bitumen seams and scattered aggregate at the verge.
    for (let i=0;i<5;i++) {
      let x=608+rand()*280
      g.strokeStyle=i?'#1513167e':'#18171ac9'
      g.lineWidth=i?1.2:4
      g.beginPath()
      g.moveTo(x,12)
      for (let y=15;y<495;y+=6+13*rand()) {
        x=T.MathUtils.clamp(x+36*(rand()-.5),530,994)
        g.lineTo(x,y)
      }
      g.stroke()
    }
    for(let i=0;i<1700;i++) {
      g.fillStyle=rand()>.3?'#100d0ab0':'#bcaa88bd'
      g.fillRect(530+465*rand()**2,10+rand()*490,1+rand()*5,1+rand()*2)
    }
    g.globalCompositeOperation='source-atop'
    if (photos.concrete) {
      g.globalAlpha=.12
      g.drawImage(photos.concrete,0,0,1024,512)
    }
  })
  const positions:number[]=[], uv:number[]=[], indices:number[]=[]
  const tile=(s:number,d:number,w:number,h:number,u:number,side=1)=>{
    const j=positions.length/3
    for(const y of [-1,1]) for(const x of [-1,1]) {
      positions.push(...point(s+y*h/2,d+x*w/2,.005).toArray())
      uv.push(u+.25-.246*x*side,.5+.49*y)
    }
    indices.push(j,j+1,j+2,j+1,j+3,j+2)
  }
  for (let s=10;s<lap-6;s+=10+rand()*13) {
    const side=rand()<.5?1:-1
    tile(s,side*(7.9+rand()*1.8),2.8,4+rand()*6,.5,side)
  }
  for(let s=41;s<lap-1;s+=37+rand()*46) {
    tile(s,(rand()<.5?-1:1)*(4.72+rand()*1.5),1.14,1.14,0)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const wear=new T.Mesh(geo,new T.MeshStandardMaterial({map:marks,roughness:.78,transparent:true,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  wear.receiveShadow=true
  scene.add(wear)
}

export function promenade(photos:Surfaces) {
  const kerb=stamp(512,512,g=>{
    g.fillStyle='#47423e'
    g.fillRect(0,0,512,512)
    for(let i=0;i<16;i++) for(let j=-1;j<8;j++) {
      const x=64*j+32*(i%2), y=32*i
      g.fillStyle=['#989084','#a6988a','#928878','#998f7e','#978f84'][(i*i+j*19+25)%5]
      g.fillRect(x,y,63,31)
      g.fillStyle='#efdfc46a'
      g.fillRect(x,y,63,.9)
    }
    detail(g,photos.paving,512,512,512,.81)
  })
  kerb.wrapS=kerb.wrapT=T.RepeatWrapping
  kerb.repeat.set(220,220)
  return kerb
}
