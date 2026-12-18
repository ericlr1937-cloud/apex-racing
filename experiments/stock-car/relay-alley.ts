import * as T from 'three'
import { batch, label, pick, rng, solid, type SetMaps } from './crosscut-set'

export type Masonry = {map:T.Texture, normalMap:T.Texture, roughnessMap:T.Texture, aoMap:T.Texture}

// Bake the spill from fixed fittings once, in street coordinates. The road,
// kerbs and shop trim can then share the light without a light per shop.
export function streetLighting(){
  const w=128,h=2048
  const pixels=new Uint8Array(w*h*4)
  const map=new T.DataTexture(pixels,w,h)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  function pool(x:number,z:number,rx:number,rz:number,level:number,tint:number){
    const color=new T.Color(tint).multiplyScalar(level*255)
    const u=(x+9)*w/18-.5,v=(53-z)*h/240-.5
    const a=rx*w/18,b=rz*h/240
    for(let j=Math.max(0,Math.ceil(v-b));j<=Math.min(h-1,v+b);j++){
      for(let i=Math.max(0,Math.ceil(u-a));i<=Math.min(w-1,u+a);i++){
        const r2=((i-u)/a)**2+((j-v)/b)**2
        if(r2>=1)continue
        const gain=(1-r2)**2/(1+3*r2),k=4*(j*w+i)
        pixels[k]=Math.min(255,pixels[k]+gain*color.r)
        pixels[k+1]=Math.min(255,pixels[k+1]+gain*color.g)
        pixels[k+2]=Math.min(255,pixels[k+2]+gain*color.b)
      }
    }
  }
  function illuminate(mat:T.MeshStandardMaterial){
    const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'-street-spill'
    mat.onBeforeCompile=(s,gl)=>{
      prev.call(mat,s,gl)
      s.uniforms.streetSpill={value:map}
      s.vertexShader='varying vec3 streetPoint;\n'+s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        #ifdef USE_INSTANCING
          streetPoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
        #else
          streetPoint=(modelMatrix*vec4(transformed,1.)).xyz;
        #endif
      `)
      s.fragmentShader='uniform sampler2D streetSpill; varying vec3 streetPoint;\n'+s.fragmentShader.replace(
        '#include <opaque_fragment>',`
        vec2 streetUV=(streetPoint.xz-vec2(-9.,53.))/vec2(18.,-240.);
        vec3 spill=texture2D(streetSpill,streetUV).rgb;
        outgoingLight+=spill*diffuseColor.rgb*(1.-smoothstep(.4,2.9,streetPoint.y));
        #include <opaque_fragment>
      `)
    }
  }
  return {pool,illuminate}
}
type StreetLighting=ReturnType<typeof streetLighting>

// The shops, sky and both sides of the car appear on the wet stones in the
// mirrored lens. Distort in view space using the actual cobble relief.
export function paving(scene:T.Scene,renderer:T.WebGLRenderer,stone:Masonry,lighting?:StreetLighting){
  const mirror=new T.WebGLRenderTarget(960,540,{type:T.HalfFloatType,
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const lens=new T.PerspectiveCamera()
  const projection=new T.Matrix4()
  for (const tile of new Set(Object.values(stone))) tile.repeat.set(13,173)
  const paving=new T.MeshStandardMaterial({...stone,color:0x979da7,roughness:.68,
    metalness:.02,normalScale:new T.Vector2(.43,.43)})
  paving.onBeforeCompile=s=>{
    s.uniforms.mirrorMap={value:mirror.texture}
    s.uniforms.mirrorProjection={value:projection}
    s.vertexShader='uniform mat4 mirrorProjection; varying vec4 reflectedPoint;\n'+s.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nreflectedPoint=mirrorProjection*modelMatrix*vec4(transformed,1.);')
    s.fragmentShader='uniform sampler2D mirrorMap; varying vec4 reflectedPoint;\n'+s.fragmentShader.replace(
      '#include <opaque_fragment>',`
      vec2 q=reflectedPoint.xy/reflectedPoint.w*.5+.5;
      vec2 grain=texture2D(normalMap,vNormalMapUv).rg-.5;
      float moisture=smoothstep(.275,.685,texture2D(roughnessMap,vRoughnessMapUv*.347).g);
      float grazing=pow(1.-saturate(dot(geometryNormal,geometryViewDir)),3.);
      #ifdef RAIN_STREET
      // Shallow water collects in the ruts and at the kerb. The large scale
      // mask is fixed to the street even when the reflection camera moves.
      vec2 p=streetPoint.xz;
      float apron=smoothstep(3.7,4.66,abs(p.x));
      float rut=1.-smoothstep(.07,.48,abs(abs(p.x)-.77));
      vec2 drift=texture2D(normalMap,p*vec2(.37,.13)).rg-.5;
      float catchment=texture2D(map,mat2(.8,.6,-.6,.8)*p*vec2(.088,.056)).g;
      float pond=smoothstep(.088,.22,catchment+.048*rut+.069*apron-.029*moisture);
      float depth=mix(.1,.88,pond);
      vec2 ripple=(grain*(1.-depth)+drift*.28)*vec2(.044,.157);
      vec3 sheen=textureLod(mirrorMap,clamp(q+ripple,.001,.999),mix(2.31,.62,depth)).rgb;
      float coat=mix(.042,.22,depth)+grazing*mix(.29,.82,depth);
      outgoingLight=outgoingLight*vec3(.76,.8,.86)*(1.-.58*depth)
                    +min(vec3(6.),sheen)*coat;
      outgoingLight*=1.-.26*apron;
      #else
      ${lighting?`
      // Smooth patches hold a longer, clearer image between broken stones.
      float film=smoothstep(.32,.65,texture2D(roughnessMap,vRoughnessMapUv*vec2(.32,.17)).g);
      moisture=mix(moisture,1.-film,.51);
      vec2 ripple=grain*vec2(.021,.109)*(.39+moisture);
      vec3 sheen=textureLod(mirrorMap,clamp(q+ripple,.001,.999),.64+moisture*1.94).rgb;
      `:`
      vec2 ripple=grain*vec2(.026,.135)*(.65+moisture);
      vec3 sheen=textureLod(mirrorMap,clamp(q+ripple,.001,.999),1.+moisture*1.74).rgb;
      `}
      float verge=smoothstep(1.45,2.65,abs((vMapUv.x/13.-.5)*18.));
      float stain=texture2D(map,vMapUv*.237).g;
      outgoingLight+=min(vec3(8.),sheen)*(.025+.43*grazing)*(1.-.62*moisture);
      outgoingLight*=mix(.86+stain,.31+.87*stain,verge);
      #endif
      #include <opaque_fragment>
    `)
  }
  lighting?.illuminate(paving)
  const road=new T.Mesh(new T.PlaneGeometry(18,240).rotateX(-Math.PI/2),paving)
  road.position.z=-67
  road.name='road'
  road.receiveShadow=true
  scene.add(road)
  const direction=new T.Vector3()
  const up=new T.Vector3()
  return (camera:T.PerspectiveCamera)=>{
    lens.copy(camera)
    lens.layers.set(0)
    lens.position.y*=-1
    camera.getWorldDirection(direction)
    direction.y*=-1
    up.set(0,1,0).applyQuaternion(camera.quaternion)
    lens.up.set(-up.x,up.y,-up.z)
    lens.lookAt(direction.add(lens.position))
    lens.updateMatrixWorld()
    projection.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse)
    const prev=renderer.getRenderTarget()
    road.visible=false
    renderer.setRenderTarget(mirror)
    renderer.render(scene,lens)
    renderer.setRenderTarget(prev)
    road.visible=true
  }
}

// Painted wood and enamel signs. Their side brackets, lips and back boards
// project into the street. The two fronts are typeset independently of UVs.
function sign(text:string,kind:number){
  const paper=['#cc391e','#123638','#eed5a0','#242832','#89170f'][kind]
  const ink=['#fff3c7','#ffd69a','#8f230e','#e8d7ab','#fce4b2'][kind]
  const map=label(256,1024,g=>{
    g.fillStyle=paper
    g.fillRect(0,0,256,1024)
    g.strokeStyle=g.fillStyle=ink
    g.lineWidth=4
    g.strokeRect(11,11,234,1002)
    g.textAlign='center'
    g.textBaseline='middle'
    g.font='900 172px "Songti SC", "Noto Serif SC", serif'
    Array.from(text).forEach((ch,i)=>g.fillText(ch,128,43+912*(i+.5)/text.length,201))
    g.fillRect(66,966,124,7)
  })
  return new T.MeshBasicMaterial({map,color:new T.Color(2.55,1.94,1.38)})
}

function storefront(seed:number,shutter:boolean,extended:boolean){
  const rand=rng(seed)
  const map=label(1024,512,g=>{
    if(shutter){
      const light=g.createLinearGradient(0,0,0,512)
      light.addColorStop(0,'#15181a')
      light.addColorStop(.47,'#737670')
      light.addColorStop(1,'#424244')
      g.fillStyle=light
      g.fillRect(0,0,1024,512)
      for(let y=0;y<512;y+=12){
        g.fillStyle='#120d0a8c'
        g.fillRect(0,y,1024,3)
        g.fillStyle='#fcfaf858'
        g.fillRect(0,y+4,1024,1)
      }
      for(let i=0;i<370;i++){
        g.fillStyle='#3b1e141d'
        g.fillRect(rand()*1024,rand()*512,rand()*3,rand()*212)
      }
    }else{
      // Layers of shelves glimpsed behind dusty glazing.
      const light=g.createRadialGradient(330+rand()*420,175,20,492,81,547)
      light.addColorStop(0,'#f9d693')
      light.addColorStop(.64,'#925139')
      light.addColorStop(1,'#241f20')
      g.fillStyle=light
      g.fillRect(0,0,1024,512)
      for(let bay=0;bay<4;bay++){
        if(rand()>.62)continue
        for(let y=195;y<=484;y+=76){
          g.fillStyle='#231a18'
          g.fillRect(bay*256,y,256,9)
          for(let x=bay*256;x<(bay+1)*256;x+=25){
            const h=22+28*rand()
            g.fillStyle=pick(rand,['#483324','#5a221d','#22342f','#eed2a4','#3a241a','#99794b'])
            g.fillRect(x,y-h,19,h)
            g.fillRect(x+4,y-h-9,10,11)
            g.fillStyle='#ffda948f'
            g.fillRect(x+1,y-h+4,17,h*.55)
          }
        }
      }
      for(let i=0;i<4;i++){
        const x=102+235*i,y=49+rand()*76
        if(extended){
          const glow=g.createRadialGradient(x,y+23,4,x,y+27,142)
          glow.addColorStop(0,'#ffedb7ed')
          glow.addColorStop(.36,'#ffa64d6d')
          glow.addColorStop(1,'#ffc26900')
          g.fillStyle=glow
          g.fillRect(x-150,y-117,300,290)
        }
        g.fillStyle='#302b29'
        g.fillRect(x,0,4,y)
        g.fillRect(x-28,y,60,12)
        g.fillStyle='#fff4c1'
        g.fillRect(x-24,y+12,52,10)
      }
      g.fillStyle='#272c30a0'
      for(let i=0;i<33;i++)g.fillRect(i*34,0,rand()*7,512)
      g.fillStyle='#131516'
      g.fillRect(0,429,1024,83)
      g.fillRect(0,0,1024,19)
      g.fillRect(0,127,1024,9)
    }
  })
  const mat=new T.MeshStandardMaterial({map,color:shutter?0xffffff:0x293231,roughness:shutter?.58:.163,
    metalness:shutter?.29:.46,emissiveMap:shutter?null:map,emissive:shutter?0:0xffdcab,emissiveIntensity:1.48})
  if(extended&&!shutter){
    // Fade the interior at glancing angles as the glazing takes over.
    mat.emissive.setHex(0xffefde)
    mat.emissiveIntensity=2.1
    mat.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=vColor.rgb*(1.-.79*pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.));
      `)
    }
  }
  return mat
}

function eveningDetails(scene:T.Scene){
  const blinds=label(128,192,g=>{
    const grad=g.createRadialGradient(85,32,3,70,64,127)
    grad.addColorStop(0,'#fff7df')
    grad.addColorStop(.42,'#dba579')
    grad.addColorStop(1,'#4f352f')
    g.fillStyle=grad
    g.fillRect(0,0,128,192)
    g.fillStyle='#271f224c'
    for(let j=1;j<177;j+=8)g.fillRect(0,j,128,2)
    for(const x of [0,5,12,19,113,117,122])g.fillRect(x,0,9,192)
  })
  const paper=label(128,128,g=>{
    const grad=g.createLinearGradient(0,0,0,128)
    for(const [y,c] of [[0,'#73190d'],[.28,'#ff8134'],[.52,'#ffd288'],[.78,'#fd6122'],[1,'#821d0e']] as const)grad.addColorStop(y,c)
    g.fillStyle=grad
    g.fillRect(0,0,128,128)
    g.fillStyle='#5c230875'
    for(let i=0;i<128;i+=8)g.fillRect(0,i,128,1)
  })
  return {
    lit:batch(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:blinds}),false),
    lantern:batch(scene,new T.SphereGeometry(.5,16,12),
      new T.MeshBasicMaterial({map:paper,color:new T.Color(3.2,2.2,1.1)}),false)
  }
}

function street(scene:T.Scene,maps:SetMaps,brick:Masonry,skyline:T.Texture,lighting?:StreetLighting){
  const rand=rng(9336)
  const detail=lighting?eveningDetails(scene):undefined
  const dusk=rng(8213)
  const block=new T.BoxGeometry()
  const plane=new T.PlaneGeometry()
  const metal=batch(scene,block,solid(0xffffff,.47,.28))
  const timber=solid(0xffffff,.81),pavement=solid(0xffffff,.76,.01,maps.wall)
  lighting?.illuminate(timber)
  lighting?.illuminate(pavement)
  const wood=batch(scene,block,timber)
  const stone=batch(scene,block,pavement)
  const tube=batch(scene,new T.CylinderGeometry(.5,.5,1,10),solid(0xffffff,.44,.41))
  const pots=batch(scene,new T.CylinderGeometry(.5,.357,1,24),solid(0xffffff,.91,0,maps.wall))
  const light=batch(scene,block,new T.MeshBasicMaterial({color:new T.Color(7.1,4.5,2.4)}),false)
  const bulbs=batch(scene,new T.SphereGeometry(.5,9,7),new T.MeshBasicMaterial({color:new T.Color(6.5,3.4,1.2)}),false)
  const glass=batch(scene,block,solid(0xffffff,.19,.71),false)
  const windows=[true,false,false,false].map((v,i)=>batch(scene,plane,storefront(765+i*134,v,!!lighting),false))
  const signs=['春華茶樓','永安旅社','南港冰室','和平五金','東方照相','海風旅館','同興商行','港口咖啡',
    '江南綢緞','大光明戲院','南埠印務','遠洋郵局','新生書局','和平鐘錶','金記麵家','雲海飯店',
    '信達貨運','萬昌車行','通海旅社','南洋眼鏡','城南戲院','鳳凰理髮','海鷗相館','鴻運酒家']
    .map((text,i)=>batch(scene,plane,sign(text,i%5),false))
  const weather=rng(1366)
  const patina=label(512,512,g=>{
    g.fillStyle='#ffffff'
    g.fillRect(0,0,512,512)
    g.fillStyle='#31271c29'
    for(let i=0;i<600;i++)g.fillRect(weather()*512,430+weather()*90,weather()*26,weather()*66)
    for(let i=0;i<190;i++)g.fillRect(weather()*512,-40,weather()*7,40+190*weather()**4)
    const v=g.createLinearGradient(0,0,0,512)
    v.addColorStop(0,'#00000083')
    v.addColorStop(.23,'#00000000')
    v.addColorStop(.74,'#00000009')
    v.addColorStop(1,'#0000009c')
    g.fillStyle=v
    g.fillRect(0,0,512,512)
  })
  const worn=batch(scene,block,solid(0xffffff,.78,.02,patina))
  const tower=batch(scene,block,solid(0xffffff,.49,.23,skyline))
  for(let i=-3;i<=3;i++){
    const h=17+weather()*31
    const z=42+weather()*18
    tower.add(i*15,h*.5,z,14,h,9,0xb4b3b5)
    stone.add(i*15,h-.26,z,14.2,.56,10,0x8f8985)
    tower.add(i*15,h*.5,79,16,h*1.7,21,0xb4bbb9)
  }
  const lime=new T.MeshStandardMaterial({...brick,normalScale:new T.Vector2(.97,.97),roughness:.88})
  for(const tex of new Set(Object.values(brick)))tex.repeat.set(1.58,3.11)
  lime.onBeforeCompile=s=>{
    s.uniforms.stain={value:maps.wall}
    s.fragmentShader='uniform sampler2D stain;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 streak=texture2D(stain,vMapUv*vec2(1.7,.63)).rgb;
      float grime=texture2D(stain,vMapUv*vec2(.47,.71)).r;
      float lightness=dot(diffuseColor.rgb,vec3(.36,.42,.22));
      float mortar=smoothstep(.20,.48,grime+lightness*.47+streak.r*.48);
      diffuseColor.rgb=mix(diffuseColor.rgb,streak*vec3(.92,.81,.66),mortar*.72);
      diffuseColor.rgb*=.42+.66*smoothstep(0.,1.4,vMapUv.y)+.14*grime;
    `)
  }
  const fronts=batch(scene,plane,lime,false)
  const blade=new T.PlaneGeometry(1,1,2,5)
  const pos=blade.attributes.position
  for(let j=0;j<pos.count;j++){
    const v=pos.getY(j)+.5,u=pos.getX(j)
    pos.setXYZ(j,u*Math.sin(Math.PI*v)**.72,v-.49,.32*v*v-.07*Math.abs(u))
  }
  blade.computeVertexNormals()
  const leaf=batch(scene,blade,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.8}))
  const occlusion=batch(scene,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({
    map:label(128,128,g=>{
      const a=g.createRadialGradient(64,64,13,64,64,64)
      a.addColorStop(0,'#100906ed')
      a.addColorStop(.5,'#12090882')
      a.addColorStop(1,'#0f070400')
      g.fillStyle=a
      g.fillRect(0,0,128,128)
    }),transparent:true,depthWrite:false
  }),false)
  const clutter=rng(38442)
  const poster=label(256,384,g=>{
    g.fillStyle='#beab7c'
    g.fillRect(0,0,256,384)
    g.fillStyle='#7d2516'
    g.fillRect(14,16,228,69)
    g.fillStyle='#decf9c'
    g.font='bold 46px "Songti SC", serif'
    g.fillText('南埠日報',32,66,196)
    g.fillStyle='#342d2a'
    for(let j=0;j<28;j++)g.fillRect(21,104+9*j,154+59*clutter(),4)
    g.fillStyle='#f4e0ab22'
    for(let j=0;j<340;j++)g.fillRect(clutter()*256,clutter()*384,clutter()*18,clutter()*9)
  })
  const notices=batch(scene,plane,solid(0xffffff,.96,0,poster),false)
  const vines=(x:number,y:number,z:number)=>{
    for(let i=0;i<13;i++){
      const centre=z+clutter()*1.6
      const n=5+21*clutter()
      for(let j=0;j<n;j++)leaf.add(x+.17*clutter(),y-.071*j,centre+.22*Math.sin(j*.3+i),
        .126,.192,.094,pick(clutter,[0x606b27,0x455d21,0x1c3520,0x687335]),clutter()*6.28,clutter()*1.33,clutter()*2)
    }
  }
  const iron=0x282c2c
  const passages=[-17.4,-117.5]
  const inPassage=(z:number)=>passages.some(p=>Math.abs(z-p)<1.08)
  const shades=[0x643327,0x273d39,0x282932,0x976744,0x7e2320]
  const rod=(ax:number,ay:number,az:number,bx:number,by:number,bz:number,width:number,c=iron)=>{
    const dx=bx-ax,dy=by-ay,dz=bz-az
    tube.add((ax+bx)/2,(ay+by)/2,(az+bz)/2,width,Math.hypot(dx,dy,dz),width,c,Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy))
  }
  for(const side of [-1,1]){
    const facing=-side*Math.PI*.5
    for(let j=-36;j<(lighting?178:156);j++){
      const z=-j
      stone.add(3.47*side,.043,z,1.56,.162,.995,0xa39786)
      stone.add(2.64*side,.052,z,.16,.148,.99,pick(rand,[0x9d9890,0xc0b197,0x887d75]))
      if(j%9===0){
        metal.add(2.39*side,.003,z,.31,.009,.68,0x171c1f)
        for(let rib=-5;rib<=5;rib++)metal.add(2.39*side,.009,z+rib*.058,.28,.008,.022,0x6d6552)
      }
    }
    for(let i=-5;i<=(lighting?24:21);i++){
      const w=7.3,z=-(w*i+side*.91),n=i+5+(side>0?1:0)
      const h=pick(rand,[10.74,13.8,16.84]),d=3.68+.49*rand(),x=side*d
      const paint=pick(rand,[0xe3c29e,0xffebce,0x95644f,0xb8b5a7,0xceb59e,0xad8978])
      const trim=pick(rand,shades),linen=pick(rand,[0xead7aa,0x902920,0x223d37,0x284655])
      const f=(out:number)=>x-side*out
      // Gaps lead down side streets. Set the opposite wall back ten metres.
      if(n%8===2){
        stone.add(f(-13),6,z,4,12,11,paint)
        stone.add(f(-5),.022,z,11,.061,w,0x635954)
        continue
      }
      stone.add(f(-3.12),h*.5,z,6.28,h,w-.017,paint)
      fronts.add(f(.026),h*.5,z,w-.018,h,1,paint,facing)
      stone.add(f(.043),3.81,z,.28,.21,w-.01,0xc0ab91)
      stone.add(f(.072),h,z,.33,.32,w,paint)
      for(const k of [-1,1]){
        const p=z+k*(w*.5-.194)
        worn.add(f(.103),1.96,p,.36,3.91,.37,paint)
        stone.add(f(.15),.41,p,.4,.72,.43,0x6e6660)
        if(clutter()<.55)notices.add(f(.286),1.12+clutter()*.71,p,.309,.512,1,0xe5cbab,facing,0,.15*clutter()-.062)
      }
      const shutter=rand()<.35
      const shop=shutter?0:1+Math.floor(rand()*3)
      const tint=lighting?pick(dusk,[0xffecd8,0xc09e87,0xe1dace,0xffd6af,0xa69c92]):0xffffff
      windows[shop].add(f(.072),1.47,z,w-.61,2.69,1,shutter?pick(rand,[0xe1ddc1,0x98a9b1,0xa57160]):tint,facing)
      const divs=shutter?2:8
      for(let j=0;j<=divs;j++)wood.add(f(.124),1.48,z+(j/divs-.5)*(w-.65),.094,2.68,j%4?.061:.118,trim)
      wood.add(f(.158),2.983,z,.22,.54,w-.6,trim)
      metal.add(f(.22),2.732,z,.25,.049,w-.71,iron)
      if(!shutter){
        if(lighting){
          const warmth=new T.Color(tint).r
          for(const dz of [-1.65,1.65]){
            wood.add(f(.26),2.653,z+dz,.24,.085,3.2,trim)
            light.add(f(.298),2.602,z+dz,.064,.021,1.12+dusk()*1.37,tint)
            lighting.pool(f(.59),z+dz,2.84,2.9,.35*warmth,0xffbf78)
          }
          for(const dz of [-2.5,-1.66,-.83,.83,1.66,2.5]){
            wood.add(f(.237),.442,z+dz,.035,.414,.039,trim)
          }
          metal.add(f(.247),.736,z,.072,.028,6.59,0x9d7548)
        }else light.add(f(.205),2.686,z,.067,.027,w-.88)
        wood.add(f(.15),.45,z,.16,.59,w-.64,trim)
        wood.add(f(.15),2.105,z,.12,.095,w-.65,trim)
        for(const dz of [-.09,.09])rod(f(.203),.97,z+dz,f(.203),1.38,z+dz,.029,0xc2995e)
      }
      // Retractable canvas canopies with scalloped valances and steel arms.
      if(n%4!==1){
        const stripes=n%3===0?21:1
        const span=w-.79
        for(let j=0;j<stripes;j++){
          const p=z+((j+.5)/stripes-.5)*span,c=j%2?0xccb48a:linen
          wood.add(f(.766),3.09,p,1.5,.047,span/stripes,c,0,0,side*.304)
          wood.add(f(1.472),2.77,p,.041,.23,span/stripes,c)
        }
        for(const dz of [-2.99,0,2.99])rod(f(.12),2.42,z+dz,f(1.46),2.858,z+dz,.028)
        rod(f(1.433),2.836,z-3.2,f(1.433),2.836,z+3.2,.051)
        if(detail&&lighting&&!shutter&&dusk()<.46){
          // Silk shades hang in pairs from the canopy's front rail.
          const end=dusk()<.5?-1:1
          for(const dz of [1.78,2.58]){
            const p=z+dz*end
            if(inPassage(p))continue
            const y=2.28-.18*dusk()
            rod(f(1.433),2.836,p,f(1.433),y+.21,p,.014)
            detail.lantern.add(f(1.433),y,p,.36,.475,.36)
            for(const cap of [-1,1])tube.add(f(1.433),y+.22*cap,p,.172,.044,.172,0x643623)
            tube.add(f(1.433),y-.327,p,.024,.174,.024,0xa23114)
            lighting.pool(f(1.433),p,1.43,1.62,.245,0xff803b)
          }
        }
      }
      const pipe=z-3.39
      tube.add(f(.294),h*.5,pipe,.117,h,.117,0x393834)
      for(let y=.75;y<h;y+=2.1)tube.add(f(.294),y,pipe,.148,.093,.148,0x625c51)
      for(let y=5.23;y<h-.96;y+=3.046){
        const balcony=rand()<.52
        for(const o of [-2.08,0,2.08]){
          wood.add(f(.085),y,z+o,.11,2.075,1.705,trim)
          glass.add(f(.153),y,z+o,.033,1.938,1.546,pick(rand,[0x29333d,0x293638,0x504b41,0x15191d]))
          if(detail&&dusk()<.21){
            detail.lit.add(f(.173),y,z+o,1.524,1.91,1,pick(dusk,[0xe2b589,0x927563,0xffdea2,0xc4d3df]),facing)
          }
          for(const dz of [-.39,0,.39])wood.add(f(.187),y,z+o+dz,.048,1.93,.047,trim)
          for(const dy of [-.38,.36,.73])wood.add(f(.19),y+dy,z+o,.051,.047,1.57,trim)
          stone.add(f(.14),y-1.052,z+o,.4,.129,1.83,paint)
          if(rand()>.72){
            stone.add(f(.329),y-.81,z+o+.19,.45,.593,.853,0xb4af9e)
            tube.add(f(.569),y-.79,z+o+.284,.432,.038,.432,iron,0,0,Math.PI/2)
            for(let j=-4;j<=4;j++)metal.add(f(.592),y-.79+j*.047,z+o+.284,.012,.016,.473,0x9d9688)
          }
        }
        if(balcony){
          stone.add(f(.479),y-1.22,z,.99,.136,6.47,0x847e77)
          for(let j=-18;j<=18;j++)metal.add(f(.946),y-.735,z+j*.175,.031,.99,.026,iron)
          for(const dy of [-1.06,-.475,-.26])metal.add(f(.944),y+dy,z,.068,.047,6.39,iron)
          for(const dz of [-3.15,3.15])metal.add(f(.46),y-.27,z+dz,1.02,.059,.062,iron)
          if(clutter()<.52)vines(f(1.02),y-.32,z-2.91+clutter()*3.2)
        }
      }
      if(n%3!==0 && i> -3 && i<20){
        const p=z+2.78,y=n%2?4.69:5.71, height=1.61+weather()*1.39
        const a=signs[(i+3+(side<0?0:11))%signs.length]
        const arm=1.03+weather()*.38
        metal.add(f(arm),y,p,.248*height+.074,height+.095,.173,iron)
        for(const q of [-1,1]){
          metal.add(f(arm*.5),y+q*height*.39,p,arm,.093,.098,iron)
          a.add(f(arm),y,p+q*.093,.248*height,height,1,0xffffff,q<0?Math.PI:0)
        }
      }
      // Wall bracket, filament and shade. Caps and sill fittings give the
      // short highlights that travel over the hood and glass.
      const lamp=z-2.873
      if(!lighting||(!inPassage(lamp)&&dusk()>.24)){
        rod(f(.12),3.42,lamp,f(1.926),3.42,lamp,.06)
        rod(f(.23),3.86,lamp,f(1.22),3.42,lamp,.041)
        tube.add(f(1.848),3.32,lamp,.377,.123,.377,iron)
        bulbs.add(f(1.848),3.212,lamp,.166,.189,.166)
        if(lighting){
          tube.add(f(1.848),3.266,lamp,.423,.026,.423,0x62533d)
          light.add(f(1.848),3.248,lamp,.216,.016,.216,0xffe5b7)
          lighting.pool(f(1.848),lamp,3.17,3.89,.42+.45*dusk(),0xffb65e)
        }
      }
      if(rand()>.28){
        const p=z-2.616
        const planter=weather()>.47
        occlusion.add(f(.56),.127,p,1.13,1,planter?1.23:1.66)
        if(planter){
          pots.add(f(.594),.393,p,.41,.563,.41,0x744334)
          pots.add(f(.594),.631,p,.469,.104,.469,0x985438)
        }else{
          const top=weather()>.42?3:1
          for(let j=0;j<top;j++){
            const dz=p+j*.058
            worn.add(f(.6),.304+j*.363,dz,.499,.354,.647,0x986840)
            for(const o of [-.13,.13])wood.add(f(.6),.304+j*.363+o,dz,.536,.057,.676,0x69482f)
            wood.add(f(.863),.35+j*.363,dz,.027,.047,.18,iron)
          }
        }
        for(let j=0;j<36;j++){
          const a=rand()*6.28,r=.36*rand()
          const top=planter?.72:4.22
          leaf.add(f((planter?.594:1.07)+r*Math.cos(a)),top+rand()*.28,p+r*Math.sin(a),.193,.68,.39,pick(rand,[0x435a2e,0x2d4229,0x79883c]),a,rand()*1.53)
        }
        if(!planter)worn.add(f(1),4.118,p,.516,.312,1.256,0x69482f)
      }
    }
  }
  for(let i=-2;i<11;i++){
    const z=-i*14.8-1.85
    for(let line=0;line<(i%2?2:4);line++){
      const sag=.54+rand()*.87
      const y=6.56+rand()*2.65
      const skew=rand()*5-2.5
      for(let j=0;j<16;j++){
        const pos=(u:number):[number,number,number]=>[-4+8*u,y-4*sag*u*(1-u),z+skew*u+line*.19]
        rod(...pos(j/16),...pos((j+1)/16),line?.019:.033)
      }
    }
  }
  // Covered passages at the two ends of the lane. The nearer opening closes
  // the horizon on the reverse shot, the second frames the departing car.
  for(const z of passages){
    const limestone=0xb3a38d
    for(const side of [-1,1]){
      worn.add(side*3.29,1.53,z,1.17,3.06,1.6,limestone)
      stone.add(side*3.29,.456,z,1.36,.91,1.79,0x615954)
      stone.add(side*3.29,3.02,z,1.45,.197,1.92,limestone)
      for(let i=0;i<15;i++){
        const u=(i+.5)*Math.PI/30
        stone.add(side*2.883*Math.cos(u),3.04+2.883*Math.sin(u),z,.381,.296,1.76,
          pick(weather,[limestone,0xb6ab9c,0x948675]),0,0,side*u)
      }
    }
    const shape=new T.Shape()
    shape.moveTo(-3.87,6.35)
    shape.lineTo(-3.87,3.04)
    shape.absarc(0,3.04,2.868,Math.PI,0,true)
    shape.lineTo(3.87,3.04)
    shape.lineTo(3.87,6.35)
    const spandrel=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:1.61,bevelEnabled:false,curveSegments:24}),
      solid(0x706158,.93,.01,maps.wall))
    spandrel.position.z=z-.805
    spandrel.receiveShadow=spandrel.castShadow=true
    scene.add(spandrel)
    stone.add(0,6.35,z,7.92,.226,2.04,limestone)
    glass.add(0,7.37,z,7.75,1.88,1.55,0x404241)
    for(let j=-8;j<=8;j++)wood.add(.47*j,7.38,z,j%3?.049:.102,1.92,1.76,0x342b26)
    for(const y of [6.56,7.78,8.36])wood.add(0,y,z,7.9,.089,1.77,0x342b26)
    metal.add(0,8.54,z,8.18,.31,2.45,0x393636)
    if(lighting){
      tube.add(0,5.64,z,.051,.59,.051,iron)
      tube.add(0,5.38,z,.481,.081,.481,iron)
      bulbs.add(0,5.236,z,.29,.29,.29)
      if(z===passages[1]){
        const pendant=new T.PointLight(0xffbb79,34,9,2)
        pendant.position.set(0,5.11,z)
        scene.add(pendant)
      }else lighting.pool(0,z,4.4,4.75,.34,0xffbb79)
    }
  }
  detail?.lit.commit()
  detail?.lantern.commit()
  for(const b of [metal,wood,stone,tube,pots,light,bulbs,glass,leaf,fronts,worn,tower,occlusion,notices,...windows,...signs])b.commit()
}

export async function alley(scene:T.Scene,renderer:T.WebGLRenderer,car:T.Group,maps:SetMaps,[brick,stone]:Masonry[],extended=false){
  const lighting=extended?streetLighting():undefined
  const puddles=paving(scene,renderer,stone,lighting)
  const skyline=await new T.TextureLoader().loadAsync('/assets/facade-021a.jpg')
  skyline.wrapT=skyline.wrapS=T.RepeatWrapping
  skyline.repeat.set(2,4)
  skyline.colorSpace=T.SRGBColorSpace
  street(scene,maps,brick,skyline,lighting)
  for(const side of [-1,1]){
    const lamp=new T.SpotLight(0xffdda5,7.8,13,.64,.95,1.93)
    lamp.position.set(.65*side,.63,-2.18)
    lamp.target.position.set(.82*side,-.02,-5.63)
    car.add(lamp,lamp.target)
  }
  return puddles
}
