import * as T from 'three'
import { batch, label, pick, rng, solid, type SetMaps } from './crosscut-set'
import { rockRelief } from './mountain-rock'

const {sin,cos,abs,max,min,exp,pow} = Math
const smooth = (x:number) => { x=max(0,min(1,x));return x*x*(3-2*x) }
const blend = T.MathUtils.lerp
const hash = (i:number,j:number) => {
  const n=sin(i*91.13+j*397.05)*18293.3352
  return n-Math.floor(n)
}
function noise(x:number,y:number) {
  const i=Math.floor(x),j=Math.floor(y)
  return blend(blend(hash(i,j),hash(i+1,j),smooth(x-i)),blend(hash(i,j+1),hash(i+1,j+1),smooth(x-i)),smooth(y-j))
}
const earth = (x:number,y:number) => noise(x,y)+noise(x*2.02,y*2.02)*.54+noise(x*4.13,y*4.13)*.24+noise(x*8.48,y*8.48)*.13
export const bend = (s:number) => 9*sin(s*.045-.83)+1.75*sin(s*.098)
// Terrain and tyres keep the full profile. The film camera can isolate just
// the short corrugations without flattening the climb or the crest.
export const gravel = (s:number,roughness=1) => 1.36*sin(s*.061+.3)+.24*sin(s*.17)
  +roughness*(.03*sin(.82*s)+.016*sin(s*1.51))+.012*s

// Measured at the centres of LK4's openings, in chassis coordinates.
export const rallyAxles = new T.Vector3(.794,-1.285,1.236)
type Ground = (x:number,s:number)=>number
const passes=new WeakMap<T.Scene,Ground>()
export const rallyGround=(scene:T.Scene)=>passes.get(scene)

// Sample the same diagonal as the indexed mesh. The four corners of a
// cell form a parallelogram, sheared by the bend between successive rows.
function groundAt(field:T.BufferGeometry,cols:number):Ground {
  const p=field.getAttribute('position')
  const rows=p.count/cols-1
  return (x,s)=>{
    let j=0,last=rows
    while(j+1<last){
      const k=(j+last)>>1
      if(-p.getZ(k*cols)<=s)j=k
      else last=k
    }
    const row=j*cols,next=row+cols
    const v=(s+p.getZ(row))/(p.getZ(row)-p.getZ(next))
    let i=row
    last=next-1
    while(i+1<last){
      const k=(i+last)>>1
      if((1-v)*p.getX(k)+v*p.getX(k+cols)<=x)i=k
      else last=k
    }
    const b=p.getY(i+1),c=p.getY(i+cols)
    // Use the stored float32 coordinates on each side of the diagonal.
    // At the edges of the valley the two row widths differ by microns.
    const delta=x-(1-v)*p.getX(i+1)-v*p.getX(i+cols)
    if(delta<0){
      const a=-delta/(p.getX(i+1)-p.getX(i))
      return a*p.getY(i)+(1-v-a)*b+v*c
    }
    const d=delta/(p.getX(i+cols+1)-p.getX(i+cols))
    return d*p.getY(i+cols+1)+(1-v)*b+(v-d)*c
  }
}

// Each entry locates a summit in world space with its elevation, two
// flank gradients, and oblique strike. Ridges continue over the backs
// of the peaks so a high camera sees a valley on either side.
const summits=[
  [-186,14,48,.87,.51,-.37],[-223,108,28,.88,.48,.41],
  [-159,226,34,.81,.57,.55],[-226,271,63,.72,.64,-.46],
  [-292,67,98,.76,.59,.13],[-342,149,102,.74,.73,-.46],
  [-387,-22,138,.85,.48,.34],[-328,274,105,.85,.59,-.61],
  [-272,384,75,.83,.51,.15],[-145,425,54,.68,.64,-.36],
  [73,407,54,.55,.73,.34],[184,366,75,.57,.82,-.37],
  [264,264,59,.67,.51,.39],[188,153,26,.61,.48,-.65],
  [246,8,79,.82,.54,.45],[224,-148,88,.54,.85,-.35],
  [62,-147,47,.63,.74,.41],[-78,-168,42,.46,.72,-.23],
  [-174,-132,73,.53,.71,.47],[-42,-258,110,.48,.74,.35],
  [76,-281,86,.58,.66,-.61],[-51,556,95,.69,.75,-.24],
  // Steep, narrow arêtes on the western wall and beyond the north pass.
  [-172,246,44,1.69,.55,.28],[-140,437,59,1.73,1.3,-.63],
  [-16,562,83,1.24,1.55,.46],[66,404,65,1.53,.94,.59],
  [92,401,59,1.86,.73,-.44],[178,354,79,1.81,.91,-.34],
  [148,523,102,.99,.82,-.45],[169,510,104,1.84,.88,.48]
]
function highlands(x:number,s:number) {
  const dx=earth(.016*x,.012*s)-.95,ds=earth(.009*s+17,.018*x)-.95
  const a=x+dx*24,b=s+ds*26
  let height=-47
  for(const [cx,cz,top,gx,gz,slant] of summits){
    const u=(a-cx+(b-cz)*slant)*gx,v=(b-cz-(a-cx)*slant)*gz
    height=max(height,top-Math.sqrt(u*u+v*v+9))
  }
  // Eroded spurs run down the slopes. Break the long watershed into
  // branching ribs without extruding the same profile towards the camera.
  const ribs=abs(earth(a*.024,b*.021)-.95)
  const shale=abs(earth(.068*x+ds,.053*s+dx)-.95)
  const wall=smooth(max((abs(x)-81)/41,(abs(s-105)-213)/59))
  const runnel=abs(earth(.062*a-.013*b+dx,.039*b+.38*ds)-.95)
  const rock=height+dx*17+ds*15+(.26-ribs)*23+(.25-shale)*7.5+wall*(.23-runnel)*10.8
  // A broken notch below the setting sun. Carve only downwards from
  // the old clearance envelope, leaving the disc clear throughout the pan.
  if(s<=279)return rock
  const bearing=x+.245*(s-252)
  const saddle=smooth((s-279)/66)*(1-smooth((abs(bearing)-13)/70))
  const notch=smooth((s-328)/90)*(2+22*abs(earth(.041*bearing,4.11)-.94)+8*runnel)
  return rock-saddle*max(0,rock-(s-270)*.125-2-5*ds+notch)
}

function passHeight(s:number,d:number){
  const x=bend(s)+d
  const limit=smooth((abs(s-105)-197)/52)
  const basin=max(limit,smooth((abs(d)-45)/76))
  const beyond=abs(d)-3.75
  if(basin===1)return highlands(x,s)
  const grade=gravel(s)-.27*max(0,s-302)
  const bump=(noise(d*3,s*1.8)-.4)*(.006+.07*smooth(abs(d)-1.9))
  if(beyond<-.5 && !limit)return grade+bump
  // The road traverses a spur, then a high shelf. The west slope falls
  // into the basin between the two wooded headlands in the crane shot.
  const shelf=smooth((s-62)/26)*(1-smooth((s-174)/36))
  const slope=d<0
    ? .39+.145*sin(s*.086+.15)+.19*sin(s*.033+.9)-.48*shelf
    : -.37+.08*sin(.12*s)
  const rim=d<0?1-smooth((abs(d)-11)/43):1
  const ridge=earth(x*.029,s*.032)-.96
  const rock=earth(x*.145,s*.108)-.89
  const y=grade+bump+max(0,beyond)*(blend(-.53,slope,rim)+.24*ridge)
    +smooth((abs(d)-3.25)/2)*rock*1.24
  return basin?blend(y,highlands(x,s),basin):y
}

function terrain(s:number,d:number,alpine=false) {
  const beyond=max(0,abs(d)-3.75)
  const crag = earth(d*.145,s*.108)
  const slope = d<0 ? .33+.19*sin(s*.086+.15)+.36*sin(s*.033+.9) : -.37+.08*sin(.12*s)
  // Confine the scree to the shoulder. At the wheel tracks the height must
  // equal the curve sampled by the suspension, up to a few millimetres of grit.
  const shoulder = smooth((abs(d)-3.25)/2)
  const ridge = (earth(d*.032,s*.031)-.82)*.51
  const bump = (noise(d*3,s*1.8)-.4)*(.006+.07*smooth(abs(d)-1.9))
  const h=gravel(s) + bump + beyond*(slope+ridge)+shoulder*(crag-.87)*1.69
  if(!alpine || d>=-16)return h
  // Turn the high edge of the finite driving surface away from the lens.
  // Its outer lip disappears below the distant mountain silhouettes.
  const crest=alpine?smooth((-d-16)/50):0
  return h*(1-.47*crest)+crest*((crag-.89)*2.5-34*smooth((-d-70)/32))
}

// Soft ground contact stays in place outside the moving car's shadow map.
// One linear channel covers 192 x 480 m, including the distant tree stands.
function groundShade(){
  const width=1024,height=2560,scale=width/192
  const pixels=new Uint8Array(width*height).fill(255)
  const map=new T.DataTexture(pixels,width,height,T.RedFormat)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  function darken(x:number,s:number,w:number,l:number,strength:number){
    const u=(x+96)*scale,v=(s+132)*scale,rx=w*scale,ry=l*scale
    for(let j=max(0,Math.floor(v-ry));j<min(v+ry,height);j++){
      for(let i=max(0,Math.floor(u-rx));i<min(u+rx,width);i++){
        const a=max(0,1-((i+.5-u)/rx)**2-((j+.5-v)/ry)**2)
        const k=i+j*width
        pixels[k]=max(45,pixels[k]*(1-strength*a*a))
      }
    }
  }
  return {map,darken}
}

// Low, sunlit dust collects in the basins. Higher, cooler air leaves
// enough contrast to distinguish successive ridgelines against the sky.
const aerialPerspective=`
  #if defined(USE_FOG) && defined(FOG_EXP2)
    float range=length(vViewPosition);
    float highAir=smoothstep(4.,76.,worldHeight);
    float basin=1.-smoothstep(-29.,21.,worldHeight);
    float distanceFade=smoothstep(81.,187.,range);
    float backlight=0.;
    #if NUM_DIR_LIGHTS > 0
      backlight=pow(max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction)),14.);
    #endif
    float airDensity=fogDensity*mix(.93,.62,highAir);
    airDensity=mix(airDensity,fogDensity*(.67-.15*highAir+.29*basin+.1*backlight),distanceFade);
    float veil=1.-exp(-airDensity*airDensity*range*range);
    vec3 mist=mix(fogColor,fogColor*vec3(.53,.71,1.07),.73*highAir+.19);
    vec3 skylight=mix(vec3(.39,.61,1.12),vec3(1.,.92,.81),.18+.26*basin+.54*backlight);
    mist=mix(mist,fogColor*skylight,distanceFade);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,veil*.82);
  #endif
`

// A continuous height field runs from the wheel ruts through scree to the hillside.
function pass(scene:T.Scene,maps:SetMaps,alpine:boolean,shade?:T.DataTexture) {
  const dists=[0]
  for(let d=.18;d<(shade?550:105);d+=d<5?.18:d<16?.49:d<38?1.22:shade&&d<290?2.44:shade?5:3.5) dists.push(d)
  const cross = [...dists.slice(1).map(n=>-n).reverse(),...dists]
  const margin=shade?127:0,steps=shade?831:640,rows=steps+margin*2,cols=cross.length
  const p=[],uv=[],tint=[],indices=[]
  for(let j=0;j<=rows;j++){
    const row=j-margin,s=row*.54-121+2.1*(min(row,0)+max(row-steps,0))
    for(let i=0;i<cols;i++){
      const d=cross[i], x=bend(s)+d, y=shade?passHeight(s,d):terrain(s,d,alpine)
      p.push(x,y,-s)
      uv.push(x/6,s/6)
      if(shade && (abs(d)>10 || abs(s-105)>200)){
        const fissure=abs(earth(x*.043,s*.037)-.955)
        const wind=earth(x*.013+.4,s*.019)-.95
        tint.push(.91+.31*wind-.41*fissure,1,d,y)
      }else{
        const rut=abs(d-.12*sin(s*.25))-.91
        const verge=smooth((abs(d)-2.52+.92*(earth(d*.81,s*.36)-.89))/1.46)
        const tone=.90+.46*(earth(d*.76,s*.095)-.92)+.48*(noise(d*4.1,s*1.4)-.49)
        const lane=1-.29*exp(-rut*rut*8)-.14*exp(-d*d*4)
        tint.push(tone*lane,verge,shade ? d : smooth((abs(d)-1.65)/3.7))
        if(shade)tint.push(y)
      }
      if(j<rows&&i<cols-1){
        const a=j*cols+i
        indices.push(a,a+1,a+cols,a+cols,a+1,a+cols+1)
      }
    }
  }
  const field=new T.BufferGeometry()
  field.setAttribute('position',new T.Float32BufferAttribute(p,3))
  field.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  field.setAttribute('color',new T.Float32BufferAttribute(tint,shade?4:3))
  field.setIndex(indices)
  field.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({
    vertexColors:true,map:maps.grit,roughness:.94,normalMap:maps.normal,normalScale:new T.Vector2(.65,.65)
  })
  const relief=shade?rockRelief():undefined
  if(shade)mat.customProgramCacheKey=()=>'mountain-track-wear'
  mat.onBeforeCompile = s=>{
    s.uniforms.grass={value:maps.grass}
    if(shade){
      // The blue vertex channel carries signed distance from the centreline.
      // Alpha holds altitude, including the terrain below the driving shelf.
      s.uniforms.contact={value:shade}
      s.uniforms.relief={value:relief}
      s.fragmentShader='uniform sampler2D contact,relief;\n'+s.fragmentShader
        .replace('#include <fog_fragment>',aerialPerspective)
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          normal=normalize(normal+mat3(viewMatrix)*fracture);
        `)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor -= .16*trackWear;
        `)
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 p = vMapUv*6.;
          vec2 track = vec2(vColor.b,p.y);
          vec3 stone = texture2D(map,mat2(.8,-.6,.6,.8)*p*.107).rgb;
          vec3 soil = texture2D(grass,p*.051).rgb;
          float streak = texture2D(map,track*vec2(1.7,.067)).r;
          float rut = abs(track.x-.12*sin(p.y*.25)+.125*(soil.g-.2))-.92;
          float trackWear = (1.-smoothstep(.08,.36,abs(rut)))*clamp(.46+streak*2.6,.4,1.);
          float shoulder = smoothstep(1.55,3.3,abs(track.x)+soil.g-.2);
          float gritMix = clamp(.64+stone.r*2.3+soil.r*.89,.7,1.5);
          vec3 dust = diffuseColor.rgb*mix(vec3(1.02,1.08,1.2),vec3(.78,.8,.89),trackWear);
          dust *= mix(1.,.76+1.86*streak,.66*(1.-shoulder));
          vec3 scrub = mix(dust,dust.bgr*vec3(1.28,1.04,.78),.38*smoothstep(.1,.36,soil.g));
          float ao = texture2D(contact,clamp((p+vec2(96.,132.))/vec2(192.,480.),0.,1.)).r;
          float farSlope=max(smoothstep(12.,51.,abs(track.x)),smoothstep(191.,215.,abs(p.y-105.)));
          float worldHeight=vColor.a;
          vec3 face = inverseTransformDirection(normalize(vNormal),viewMatrix);
          float up = face.y;
          vec2 fault = vec2(p.x*.77+p.y*.41,worldHeight*.74+.29*p.x-.19*p.y);
          vec3 slate = texture2D(map,fault*.066+soil.r*.39).rgb;
          float debris = soil.g + .55*slate.r;
          float bare = smoothstep(.17,.4,1.-up+.54*(debris-.15)+worldHeight*.003);
          float snow = smoothstep(47.,64.,worldHeight + 37.*(vColor.r-.86) + 89.*(up-.78) - 62.*(debris-.15));
          vec3 woods = mix(vec3(.021,.038,.033),vec3(.116,.113,.066),smoothstep(.05,.24,soil.r));
          vec3 granite = vec3(.149,.139,.157)*(.21+2.75*slate.r+2.35*stone.r);
          vec3 fracture=vec3(0.);
          float wall=max(smoothstep(57.,96.,abs(track.x)),smoothstep(209.,245.,abs(p.y-105.)));
          if(wall>0.){
            // Two rock scales. Strata follow the dip of the ridge across
            // faces, with cross-joints exposed on the returning walls.
            float dip=worldHeight+.19*p.x-.16*p.y;
            vec4 block=texture2D(relief,vec2(.89*p.x+.51*p.y+.23*dip,dip)/vec2(32.,21.));
            vec4 flake=texture2D(relief,vec2(p.y-.41*p.x,dip)/vec2(11.,7.)+.34);
            vec2 a=block.rg-.5,b=flake.rg-.5;
            vec3 slope=vec3(.89*a.x-.25*b.x,a.y+.65*b.y,-.51*a.x-.65*b.x);
            slope-=face*dot(face,slope);
            float ledge=normalize(face+slope).y;
            float seams=.66*block.b+.34*flake.b;
            bare=mix(bare,smoothstep(.14,.37,1.-up+worldHeight*.003+.16*(.63-seams)),wall);
            granite*=mix(vec3(1.),mix(vec3(.35,.40,.50),vec3(1.42,1.34,1.17),
              smoothstep(.24,.81,.42*seams+.35*block.a+.23*flake.a)),wall);
            // Snow clings to shelves and recessed gullies but sheds from
            // the steep side of each buttress.
            float drift=worldHeight+29.*(vColor.r-.86)+73.*(ledge-.79)+41.*(.49-block.a);
            snow=mix(snow,smoothstep(45.,56.,drift)*smoothstep(.42,.73,ledge),wall);
            fracture=slope*wall*(.2+.78*bare)*(1.-.71*snow);
          }
          vec3 high = mix(mix(woods,granite,bare),vec3(.79,.79,.84),snow*.84);
          diffuseColor.rgb = mix(mix(dust,scrub,shoulder)*gritMix,high*vColor.r,farSlope)*ao;
        `)
    }
    s.fragmentShader='uniform sampler2D grass;\n'+s.fragmentShader.replace('#include <map_fragment>','').replace('#include <color_fragment>',`
      vec3 grit = texture2D(map,vMapUv*1.43).rgb;
      vec3 grains = texture2D(map,vMapUv*5.2).rgb;
      vec3 grassColor = texture2D(grass,vMapUv*.95).rgb;
      float gritValue = clamp(grit.r*3.9 + grains.g*1.7,.42,1.85);
      float side = smoothstep(.15,.79,vColor.g+(grassColor.g-.18)*1.45);
      vec3 road = vec3(.39,.207,.092)*gritValue*(.78+grassColor.r*1.16);
      vec3 hill = mix(vec3(.21,.132,.075)*gritValue,grassColor*vec3(1.05,.91,.66),.74);
      diffuseColor.rgb = mix(road,hill,side)*vColor.r;
    `)
  }
  const terrainMesh = new T.Mesh(field,mat)
  terrainMesh.name='road'
  terrainMesh.receiveShadow=true
  terrainMesh.castShadow=true
  scene.add(terrainMesh)
  if(shade)passes.set(scene,groundAt(field,cols))
}

function skyline(scene:T.Scene,alpine:boolean) {
  // Separate crests preserve parallax above the outside edge of the pass.
  for(let layer=0;layer<3;layer++){
    const positions=[],colours=[],idx=[]
    const rows=46, cols=alpine?1280:420
    for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++){
      const v=j/rows,a=2*Math.PI*i/cols
      const x=cos(a), z=sin(a)
      const offset=layer*208
      const height=earth(x*6.7+offset,z*6.7+offset)
      const rock=earth(x*18+offset,v*6+z*18)
      const r=124+layer*85+v*49+13*rock
      const elevation=max(.022,.035+layer*.047+.153*(height-.81))
      const scree=alpine ? earth(x*73+offset,z*73+v*.73)-.95 : 0
      const peak=25+elevation*r+5*(rock-1)+scree*5.2
      const y=-31+v*(peak+9)+(rock-.93)*v*6.8
      const c=new T.Color(layer===0 ? 0x535340 : 0x6d6364)
      c.multiplyScalar(.55+rock*.33+scree*.33)
      if (layer>0) c.lerp(new T.Color(0xd7cbb1),smooth((y/r-.29+rock*.057)*15)*.73)
      positions.push(x*r,y,-51+z*r)
      colours.push(c.r,c.g,c.b)
      if(i<cols&&j<rows){
        const k=j*(cols+1)+i
        idx.push(k,k+1,k+cols+1,k+cols+1,k+1,k+cols+2)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colours,3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:1,flatShading:true})
    scene.add(new T.Mesh(geo,mat))
  }
}

function foliage() {
  const rand=rng(81129)
  return label(256,512,g=>{
    g.lineCap='round'
    g.fillStyle='#463d34'
    g.fillRect(125,26,6,486)
    for(let k=0;k<234;k++){
      const y=5+rand()*431
      const extent=(5+y*.232)*(.4+.7*rand())*(rand()<.5?-1:1)
      const curve=rand()*42
      g.beginPath()
      g.moveTo(128,y)
      g.lineTo(128+extent,y+curve)
      g.lineWidth=3
      g.strokeStyle='#433a26'
      g.stroke()
      for(let l=0;l<93;l++){
        const u=rand(), px=128+extent*u,py=y+curve*u-5
        const sign=rand()<.55?1:-1
        g.strokeStyle=pick(rand,['#40532f','#384835','#394831','#5a6937','#7d7c48','#445535'])
        g.lineWidth=1.3+rand()*2
        g.beginPath()
        g.moveTo(px,py)
        g.lineTo(px+extent*.14,py+sign*rand()*(7+y*.041)*(1-u*.53))
        g.stroke()
      }
    }
  })
}

// Jointed rock faces share a dip within each exposure. A line of broken
// fragments below the face blends the exposed bedrock into the loose scree.
function outcrops(scene:T.Scene,maps:SetMaps,shade:ReturnType<typeof groundShade>){
  const ground=rallyGround(scene)!
  const rand=rng(92731)
  const geo=new T.IcosahedronGeometry(1,2)
  const p=geo.getAttribute('position'),uv=geo.getAttribute('uv'),tints=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const fracture=noise(6*x+3*y,4*z-y)-.5
    const width=1.1-.24*y+.24*fracture
    p.setXYZ(i,width*max(-.69,x),min(.65+.12*x,y)+.23*z+.22*fracture,min(.76,z)*width)
    uv.setXY(i,z*.74+x*.28,y*.72-x*.31)
    const tone=.84+.28*y+.23*fracture
    tints.push(tone,tone,tone)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,map:maps.grit,
    normalMap:maps.normal,normalScale:new T.Vector2(1.16,1.16)})
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 ledge;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      ledge=(instanceMatrix*vec4(transformed,1.)).xyz;
    `)
    s.fragmentShader='varying vec3 ledge;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 dip=vec2(ledge.x*.42+ledge.z,ledge.y+.17*ledge.x-.22*ledge.z);
      vec3 coarse=texture2D(map,dip*.32).rgb;
      vec3 pores=texture2D(map,dip*vec2(.57,1.3)).rgb;
      float crack=1.-smoothstep(.018,.11,abs(.19-coarse.g-.35*pores.r));
      diffuseColor.rgb *= (.33+2.86*pores.r+2.69*coarse.g)*(1.-.25*crack);
    `)
  }
  const rock=batch(scene,geo,mat)
  for(const [station,depth,height] of [
    [-66,15,6],[-42,8,3.1],[-23,13,5],[3,8.5,3.8],[24,18,8],[39,9,4.2],
    [58,13,5.5],[76,8,2.7],[101,20,3.2],[118,10,2.1],[142,15,3.3],[161,8,1.8],[189,22,4.2],
    [207,10,4.3],[229,14,6],[246,11,4.1],[269,13,3.8],[289,17,2.8]
  ]){
    const dip=.16+rand()*.39,axis=rand()*.8-.4
    for(let i=0;i<54;i++){
      const boulder=i<13
      const s=station+(rand()-.5)*height*(boulder?2.6:4.1)
      const size=boulder?height*(.41+.82*rand()):.12+height*.25*rand()**2
      const d=-max(4.4+size*.94,depth+(s-station)*axis+(boulder?rand()*3:-rand()*depth*.68))
      const x=bend(s)+d,y=ground(x,s)
      const width=size*(.32+rand()*.5),length=size*(.34+rand()*.71)
      const tint=pick(rand,[0x635345,0x766557,0x544d49,0x897257,0x645552])
      rock.add(x,y-size*.19,-s,width,size,length,tint,axis+rand()*1.12,dip+.28*rand(),dip)
      shade.darken(x,s,width*2.15,length*2,.61)
    }
  }
  rock.commit()
}

function boughs(){
  const random=rng(54494)
  return label(512,512,g=>{
    g.translate(256,256)
    g.fillStyle='#71796b'
    g.beginPath()
    g.arc(0,0,72,0,Math.PI*2)
    g.fill()
    for(let i=0;i<36;i++){
      g.rotate(.17453)
      const length=163+84*random()
      g.strokeStyle='#828474'
      g.lineWidth=5
      g.beginPath()
      g.moveTo(0,0)
      g.lineTo(length,0)
      g.stroke()
      for(let j=0;j<91;j++){
        const t=.19+random()*.81
        const w=(3+36*(1-t))*(.25+random())*(j%2?1:-1)
        g.lineWidth=1.4+random()*3.4
        g.strokeStyle=pick(random,['#999c90','#c6c9af','#dedfcf','#eeeecc','#a9b196'])
        g.beginPath()
        g.moveTo(length*t,0)
        g.lineTo(length*t+.15*length*(1.1-t)+random()*6,w)
        g.stroke()
      }
    }
  })
}

// Spiralling whorls of descending branches keep their volume under the
// overhead camera. Use fewer branches on the opposite side of the valley.
function spruce(far:boolean) {
  const seed=rng(2547)
  const vertices=[],colours=[],indices=[],uv=[]
  const tiers=far?4:8,branches=far?7:15
  for(let j=0;j<tiers;j++){
    const f=j/tiers,h=.08+f*.77,r=.48*(1-f*.94)
    const top=vertices.length/3
    vertices.push(0,min(1,h+(far?.42:.29)),0)
    uv.push(.5,.5)
    colours.push(.93,1,.72)
    for(let i=0;i<branches;i++){
      const a=i*2*Math.PI/branches+j*2.4
      const extent=r*(.63+seed()*.42)*(i%2||far?1:.71)
      vertices.push(extent*cos(a),h+seed()*.078,extent*sin(a))
      uv.push(.5+.494*cos(a),.5+.494*sin(a))
      const shade=.32+seed()*.43
      colours.push(shade,shade,shade*.87)
      indices.push(top,top+1+(i+1)%branches,top+1+i)
    }
  }
  const crown=new T.BufferGeometry()
  crown.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  crown.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  crown.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  crown.setIndex(indices)
  crown.computeVertexNormals()
  return crown
}

function forest(scene:T.Scene,ground:Ground,shade:ReturnType<typeof groundShade>){
  const random=rng(19327),grove=rng(7193)
  const needles=new T.MeshStandardMaterial({map:boughs(),alphaTest:.42,vertexColors:true,side:T.DoubleSide,roughness:1})
  needles.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <fog_fragment>',`
      float worldHeight=cameraPosition.y-(vec4(vViewPosition,0.)*viewMatrix).y;
      ${aerialPerspective}
    `)
  }
  const near=batch(scene,spruce(false),needles)
  const far=batch(scene,spruce(true),needles,false)
  const trunks=batch(scene,new T.CylinderGeometry(.35,1,1,5,1,true).translate(0,.5,0),solid(0x40372e),false)
  for(let i=0;i<30000;i++){
    const distant=i>=5600,north=i>=24000
    const s=north?332+random()*138:distant?random()*575-157:random()*399-84
    const side=random()>.56?1:-1
    const d=side*(north?166*random():distant?68+158*random():9+59*random())
    const x=bend(s)+d,y=ground(x,s)
    const lush=earth(x*.047,s*.053)
    const timberline=distant?24+19*(earth(x*.019,s*.024)-.95):31
    if(y>timberline||lush<.72+random()*.44)continue
    if(distant&&Math.hypot(ground(x+1,s)-ground(x-1,s),ground(x,s+1)-ground(x,s-1))>1.6)continue
    const growth=min(1.14,lush)*(1-.46*smooth((y-6)/19))
    const small=d>0&&d<26 || d<0&&s>76&&s<182&&d>-28
    const h=(small?1.4+random()*3.2:3.3+random()**1.5*8.7)*growth*(distant?.56:1)
    // Keep the entire solar disc clear from the last 40 m of the track.
    if(s>230 && abs(x+.245*(s-252))<14 && y+h>3+.15*(s-270))continue
    const w=h*(.43+random()*.24)*(distant?.82:1)
    const colour=pick(random,[0x495636,0x51593c,0x3e4c3a,0x596239,0x334338,0x424830])
    const root=y-min(.56,.12*h)
    const tree=distant?far:near
    tree.add(x,root,-s,w,h,w,colour,random()*6.28,0,(random()-.5)*.09)
    trunks.add(x,root,-s,h*.017,h*.76,h*.017)
    if(!distant)shade.darken(x,s,w*1.12,w,.72)
    // On sheltered shelves, young trees fill the gaps between mature
    // spruces. Skip steep drops and the opening under the sun.
    if(distant&&s>80&&lush>1.02&&y<19&&abs(x+.245*(s-252))>20){
      for(let j=0;j<3;j++){
        const u=x+grove()*7-3.5,v=s+grove()*7-3.5,level=ground(u,v)
        if(abs(level-y)>1.55)continue
        const size=h*(.41+.44*grove()),width=size*(.35+.22*grove())
        far.add(u,level-size*.12,-v,width,size,width,colour,grove()*6.28)
        trunks.add(u,level-size*.12,-v,size*.017,size*.76,size*.017)
      }
    }
  }
  for(const group of [near,far,trunks])group.commit()
}

function scatter(scene:T.Scene, maps:SetMaps,alpine:boolean,shade?:ReturnType<typeof groundShade>) {
  const ground=rallyGround(scene) ?? ((x:number,s:number)=>terrain(s,x-bend(s),alpine))
  const rand=rng(2729)
  const stones=batch(scene,new T.IcosahedronGeometry(1,0),solid(0xffffff,.89,.0,maps.wall))
  const small=batch(scene,new T.IcosahedronGeometry(1,0),solid(0xffffff,.9),false)
  const pine=shade?null:batch(scene,new T.PlaneGeometry(1,1).translate(0,.5,0),new T.MeshStandardMaterial({
    map:foliage(),alphaTest:.35,side:T.DoubleSide,roughness:1
  }))
  const wild=label(128,128,g=>{
    for(let i=0;i<152;i++){
      const start=64+(rand()-.5)*77
      g.beginPath()
      g.moveTo(start,128)
      const l=rand()*107+12
      g.quadraticCurveTo(start,126-l*.38,start+(rand()-.5)*76,128-l)
      g.lineWidth=1+rand()*2
      g.strokeStyle=pick(rand,['#c49f68','#766431','#6e5b32','#d7b575'])
      g.stroke()
    }
  })
  const bunch=batch(scene,new T.PlaneGeometry(1,1).translate(0,.5,0),new T.MeshStandardMaterial({
    map:wild,alphaTest:.37,side:T.DoubleSide,roughness:1
  }),false)
  if(shade)forest(scene,ground,shade)
  if(pine)for(let i=0;i<1600;i++){
    const s=-84+rand()*294,d=(rand()<.65?-1:1)*(7+pow(rand(),1.5)*69)
    if (s>70 && ((d>0 && (d<18 || s>103)) || (s>88 && d<0 && d>-12))) continue
    const size=(5+rand()*10)*(1-.58*smooth((s-89)/18))
    const x=bend(s)+d,y=ground(x,s)-.6
    const colour=pick(rand,[0xb1a776,0xabb29a,0xe4c286,0xbab99e])
    for(let j=0;j<2;j++) pine.add(x,y,-s,size*.49,size,1,colour,j*Math.PI/2+s)
  }
  if(alpine&&pine){
    // Young stands grow in pockets. Keep the rocky saddles open and vary
    // the canopy height along the skyline independently of the near pines.
    const seed=rng(1101)
    for(let i=0;i<3500;i++){
      const s=94+seed()*128,d=-11-seed()*75
      const growth=earth(s*.072,d*.067)
      if(growth<.76+seed()*.29)continue
      const x=bend(s)+d,y=ground(x,s)-.51
      const height=(1.6+seed()**1.7*5.4)*min(1.19,growth)
      const tone=pick(seed,[0x8f8857,0x617854,0x8b9374,0xb89262,0x7c9068])
      const width=height*(.38+seed()*.35)
      for(let j=0;j<2;j++)pine.add(x,y,-s,width,height,1,tone,j*Math.PI/2+s,0,(seed()-.5)*.18)
    }
  }
  for(let i=0;i<(shade?13900:7100);i++){
    const s=shade?rand()*388-73:rand()*199-40,d=(rand()<.5?-1:1)*(3.46+pow(rand(),1.3)*14)
    const size=(.14+rand()*.52)*(abs(d)>5?1.3:.69)
    const x=bend(s)+d,y=ground(x,s)-.054
    const tint=shade?pick(rand,[0xabc780,0xb39a6d,0xe2cb85,0xf7dfb1]):0xebcd99
    bunch.add(x,y,-s,size*1.83,size,1,tint,s*4)
    if(shade && earth(d*.49,s*.38)>.88){
      bunch.add(x,y,-s,size*1.59,size*.91,1,tint,s*4+1.57,.47)
      shade.darken(x,s,size*1.3,size,.48)
    }
  }
  for(let i=0;i<(shade?11900:6400);i++){
    const large=i<(shade?5370:2950)
    const s=shade?rand()*384-72:rand()*197-40,d=(rand()<.6?-1:1)*(large ? 3.71+pow(rand(),1.47)*23 : rand()*4.87)
    const size=large ? (.059+pow(rand(),3)*min(1.56,(abs(d)-3.54)*.35)) : .009+rand()*.038
    // Keep discrete stones out of the compacted tyre tracks.
    if(shade&&!large&&abs(d)>.48&&abs(d)<1.24)continue
    const rock=large?stones:small
    const x=bend(s)+d,y=ground(x,s)
    const tint=pick(rand,[0x886448,0x584336,0x67574c,0x987551,0xb28b61])
    if(large)shade?.darken(x,s,size*2.1,size*2,.71)
    rock.add(x,y-(shade?size*.23:0),-s,size*(.8+rand()),size*(.38+rand()*.56),size,tint,s,d,rand())
  }
  for(const group of [stones,small,pine,bunch]) group?.commit()
}

// Each plume is born at a tyre's previous ground contact, picks up a fraction
// of the car's velocity, then expands and settles as the car leaves it behind.
function dust(scene:T.Scene) {
  const ground=rallyGround(scene)
  const rand=rng(225)
  const map=label(128,128,g=>{
    const bytes=g.createImageData(128,128)
    for(let j=0;j<128;j++)for(let i=0;i<128;i++){
      const r=Math.hypot(i-64,j-64)/63
      const billow=earth(i/27,j/27)
      const k=(i+j*128)*4
      bytes.data[k]=bytes.data[k+1]=bytes.data[k+2]=255
      bytes.data[k+3]=255*pow(max(0,1-r*r),2.3)*min(1,max(0,billow-.39))
    }
    g.putImageData(bytes,0,0)
  })
  const motes=Array.from({length:166},(_,i)=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({
      map,color:pick(rand,[0xe5ab6a,0xf7cb8a,0xc88450]),transparent:true,depthWrite:false
    }))
    scene.add(sprite)
    return {sprite,idx:i/166,side:i%2===0?1:-1,speed:.38+rand()*.82,spread:rand(),angle:rand()*6.28}
  })
  return (t:number,travel:(t:number)=>number)=>{
    for(const m of motes){
      const age=(m.idx*2.52+t)%2.52
      const at=travel(t-age)
      const yaw=ground?-Math.atan((bend(at+1)-bend(at-1))*.5):0
      const {x:track,z:rear}=rallyAxles
      const s=at-(ground?rear*cos(yaw)-m.side*track*sin(yaw):1.36)+age*2.8
      const hub=ground?bend(at)+rear*sin(yaw)+m.side*track*cos(yaw):bend(s)+m.side*.85
      const x=hub+m.side*age*(.2+m.spread*2)+age*.8
      const size=.44+Math.pow(age,.74)*(2.41+m.speed*1.62)
      m.sprite.position.set(x,(ground?ground(x,s):gravel(s))+.1+age*m.speed*.79,-s)
      m.sprite.scale.set(size,size*.67,1)
      m.sprite.material.rotation=m.angle+.47*age
      const wake=ground?.118*exp(-age*7):0
      m.sprite.material.opacity=(.219+wake)*(1-smooth(age/2.52))*smooth(age/(ground?.025:.067))
    }
  }
}

export function mountain(scene:T.Scene,maps:SetMaps,alpine=false,extended=false) {
  const shade=extended?groundShade():undefined
  pass(scene,maps,alpine,shade?.map)
  if(!extended)skyline(scene,alpine)
  scatter(scene,maps,alpine,shade)
  if(shade)outcrops(scene,maps,shade)
  return dust(scene)
}
