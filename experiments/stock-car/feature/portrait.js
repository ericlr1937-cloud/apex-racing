import * as T from 'three'
import {unzlibSync} from 'three/addons/libs/fflate.module.js'
import raw from './face.json'
import atlas from './press.json'
import {canvas, mesh, random} from './unit.js'

// Cast.blend, Press-head. Keep the millimetre eye space for sculpting and
// convert to the +X stage coordinates only at the vertex boundary.
const {PI,abs,min,max,sin,cos,sqrt,pow,exp,floor}=Math
const tau=2*PI, smooth=T.MathUtils.smoothstep, mix=T.MathUtils.lerp
const decode=(str,Type)=>new Type(Uint8Array.from(atob(str),ch=>ch.charCodeAt(0)).buffer)
const points=decode(raw.points,Int16Array), faces=decode(raw.triangles,Uint16Array)
const ao=decode(raw.visibility,Uint8Array), scalp=decode(raw.scalp,Uint16Array)
const attr=(a,n=3)=>new T.Float32BufferAttribute(a,n)
const lobe=(x,y)=>exp(-x*x-y*y)
const position=(x,y,z)=>new T.Vector3((62-y)*.001, (.89*z+6)*.001, -x*.001)
const color=hex=>new T.Color(hex)

// Keep the original actor's geometry, jaw landmarks, camera and blink targets.
// The MakeHuman CC0 atlases are packed once by press.cjs and available before
// the very first frame, even when the actor first enters mid-shot.
function texture({width,height,data}){
  const t=new T.DataTexture(unzlibSync(decode(data,Uint8Array)),width,height)
  t.colorSpace=T.SRGBColorSpace
  t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipmapLinearFilter
  t.generateMipmaps=true
  t.anisotropy=4
  t.needsUpdate=true
  return t
}
const complexion=texture(atlas.skin), iris=texture(atlas.iris)

function headMesh(press){
  const geo=new T.BufferGeometry()
  const pos=[],rgb=[],uv=[],closed=[[],[]],rough=[],registration=[],reaction=[]
  for(let i=0;i<points.length;i+=3){
    let x=points[i]*.01,y=points[i+1]*.01,z=points[i+2]*.01
    const d=abs(x), radial=(X,Z,W,H)=>lobe((d-X)/W,(z-Z)/H)
    const front=1-smooth(y,12,45)
    const lips=front*(1-smooth((d/25)**2+((z+73)/8.1)**2,.61,1.22))
    const shadow=1-ao[i/3]/255
    const eye=front*radial(31,1,21,13)
    const blush=front*(radial(39,-26,25,17)+.21*radial(7,-40,17,13))
    const beard=smooth(-z,39,88)*(1-smooth(y,23,76))*(1-lips)
    const brow=front*radial(34,16,18,5)
    const warmth=radial(80,-23,13,31)
    // Cylindrical wrap over the cheek. Anchor the eyes, nostrils and mouth
    // independently. Fade before the atlas's ears, baked eyes and lip slit.
    const wrap=smooth(d,31,61)*max(0,y+12)
    const u=285+Math.sign(x)*(d*(2.37-.59*radial(8,-44,16,13)-.42*radial(13,-72,19,13))+wrap*1.26)
    const v=174-z*2.06-5.7*radial(9,-45,18,11)
    const eyeCut=1-smooth(((d-31)/14)**2+(z/5.6)**2,.87,1.85)
    const mouthCut=(1-smooth(abs(z+72),1.5,4.7))*(1-smooth(d,8,21))
    const influence=(1-smooth(abs(u-285),190,253))*(1-smooth(abs(v-220),188,220))
      *(1-.71*radial(8,-42,15,13))
    registration.push(u/570,v/444,influence*(1-eyeCut)*(1-mouthCut)*(1-smooth(y,28,76))*(press?1:.48))
    const c=color(0xb07a60)
      .lerp(color(0xca7265),blush*.31+warmth*.41)
      .lerp(color(0x553837),eye*.76)
      .lerp(color(0x643d30),brow*.67)
      .lerp(color(0x555153),beard*(.44+.19*radial(29,-70,32,22)))
      .lerp(color(0x462d2c),front*.43*radial(10,-46,4,2.5))
      .lerp(color(0x723e37),front*.29*radial(40,-12,12,5))
      .lerp(color(0x83473f),lips*.68)
    const hairShade=smooth(z,26,66)*front+smooth(d,41,68)*smooth(z,-24,26)
    const jawShade=smooth(-z,81,120)*smooth(y,-22,21)
    const temple=smooth(y,26,54)*(1-smooth(y,69,94))*smooth(z,-26,8)
    c.multiplyScalar((1-.92*shadow)*(1-.35*hairShade)*(1-.48*jawShade)*(1-.33*temple))
    c.g*=1-shadow*.32
    c.b*=1-shadow*.34
    const lash=radial(31,2.61,12,1.02)*front
    c.lerp(color(0x331b16),lash*.83)
    // A small asymmetric pull at the mouth and the adjoining cheek.
    const pull=front*(radial(24,-71,13,11)+.53*radial(35,-43,21,21))*(x>0?.72:1)
    reaction.push(-.0015*pull,.0039*pull,-.0019*Math.sign(x)*pull)
    // Drop the collar stump inside the existing jacket without shrinking the jaw.
    const neck=smooth(-z,92,159)*max(smooth(y,6,64),smooth(-z,119,144))
    const tuck=1-.89*smooth(-z,149,183)
    x*=tuck;y=mix(90,y,tuck)
    x*=1-.47*neck;y=mix(y,91,.63*neck);z=max(-148,z)
    const p=position(x,y,z)
    pos.push(...p.toArray())
    rgb.push(...c.toArray())
    rough.push(blush,beard,lips)
    uv.push((x+Math.sign(x)*wrap*.84)/60,z/62)
    const lid=smooth(d,14,24)*(1-smooth(d,41,49))*(1-smooth(abs(z+1.7),5,13))*front
    for(const side of [-1,1]){
      const a=x*side>0?lid:0
      const target=-3.44+.0008*(d-32)**2
      const depth=12.38-.019*(d-30)**2-.159*(d-30)
      closed[side===1?1:0].push(max(0,depth+y)*a*.001,(target-z)*.000891*a,0)
    }
  }
  geo.setAttribute('position',attr(pos))
  geo.setAttribute('color',attr(rgb))
  geo.setAttribute('uv',attr(uv,2))
  geo.setAttribute('regions',attr(rough))
  geo.setAttribute('registration',attr(registration))
  geo.setIndex(new T.BufferAttribute(faces,1))
  geo.computeVertexNormals()
  geo.morphAttributes.position=[...closed,reaction].map(a=>attr(a))
  geo.morphTargetsRelative=true

  const r=random(3312)
  const pores=canvas(512,512,g=>{
    g.fillStyle='#999';g.fillRect(0,0,512,512)
    for(let i=0;i<33000;i++){
      const x=r()*512,y=r()*512
      g.fillStyle=r()<.57?'rgba(32,18,6,.37)':'rgba(244,238,215,.39)'
      g.fillRect(x,y,.5+1.8*r(),1+r()*2)
    }
    for(let i=0;i<1750;i++){
      const x=r()*512,y=r()*512
      g.fillStyle='rgba(105,16,18,.85)'
      g.beginPath();g.ellipse(x,y,.75+r()*.91,1.2+2*r(),r()-.5,0,tau);g.fill()
    }
  })
  pores.colorSpace=T.NoColorSpace
  pores.wrapS=pores.wrapT=T.RepeatWrapping
  const skin=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.59,
    specularIntensity:.49,bumpMap:pores,bumpScale:.000198,sheen:.038,
    sheenColor:color(0xef9c7b),sheenRoughness:.63})
  skin.onBeforeCompile=s=>{
    s.uniforms.complexion={value:complexion}
    s.vertexShader='attribute vec3 regions, registration; varying vec3 tissue, patchUV;\n'+s.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n tissue=regions;patchUV=registration;')
    s.fragmentShader='uniform sampler2D complexion; varying vec3 tissue, patchUV;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 pigment=texture2D(complexion,patchUV.xy).rgb;
        vec3 tone=clamp(pigment/vec3(.55,.329,.226),.47,1.54);
        diffuseColor.rgb*=mix(vec3(1.),tone,patchUV.z*(1.-.67*tissue.b));
        vec2 pores=texture2D(bumpMap,vBumpMapUv).rg;
        float detail=pores.r-.563;
        float stubble=max(0.,pores.r-pores.g-.017)*tissue.g;
        diffuseColor.rgb*=1.+detail*.68-1.71*stubble;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor+=detail*.28+tissue.g*.059-tissue.b*.18-tissue.r*.125;
      `)
      .replace('#include <opaque_fragment>',`
        float edge=1.-clamp(dot(geometryNormal,geometryViewDir),0.,1.);
        outgoingLight+=diffuseColor.rgb*vec3(.121,.051,.036)*(.21+edge*edge);
        #include <opaque_fragment>
      `)
  }
  skin.addEventListener('dispose',()=>pores.dispose())
  return [geo,skin]
}

function eyePair(g){
  // Fit the visible scleral cap to the socket, with a steeper cornea over
  // the iris. Vertex colour carries only the stationary lid occlusion.
  // Reflections come from the set lights, independently of iris movement.
  return [-1,1].map(side=>{
    const geo=new T.BufferGeometry(),points=[],uv=[],rgb=[],indices=[]
    const width=52,height=28
    for(let j=0;j<=height;j++)for(let i=0;i<=width;i++){
      const x=(i/width-.5)*38,z=(j/height-.5)*19
      const rho=x*x+z*z
      const depth=10.08-.028*x*x-.049*z*z-.084*side*x
        -.068*max(abs(x)-11,0)**2+.82*exp(-rho/37)
      points.push(depth*.001,z*.00089,-x*.001)
      uv.push(.5+x/30,.5-(z-.21)/32)
      const lidShade=1-.62*smooth(z+.013*x*x,-2.7,4)
      const corner=smooth(abs(x),6,15)
      rgb.push(...color(0xe1d8cf).lerp(color(0x985b52),corner*.72)
        .multiplyScalar(lidShade*(1-.42*corner)).toArray())
      const k=points.length/3-1
      if(i&&j)indices.push(k-width-2,k-width-1,k-1,k-1,k-width-1,k)
    }
    geo.setAttribute('position',attr(points))
    geo.setAttribute('color',attr(rgb))
    geo.setAttribute('uv',attr(uv,2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mat=new T.MeshPhysicalMaterial({map:iris.clone(),vertexColors:true,roughness:.24,
      specularIntensity:.38,clearcoat:.26,clearcoatRoughness:.16})
    // A soft fill card catches the cornea. Its reflection moves with the
    // view direction instead of sliding with the pupil on the colour map.
    mat.onBeforeCompile=s=>{
      s.vertexShader='varying vec3 bounce;\n'+s.vertexShader.replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n bounce=normalMatrix*vec3(1.,.27,.08);')
      s.fragmentShader='varying vec3 bounce;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 h=normalize(normalize(bounce)+.34*geometryViewDir);
        float d=max(0.,dot(h,normal));
        outgoingLight+=vec3(.81,.88,.94)*(pow(d,298.)+.066*pow(d,32.));
        #include <opaque_fragment>`)
    }
    const eye=mesh(g,geo,mat,...position(side*31,0,-1.37).toArray())
    eye.castShadow=eye.receiveShadow=false
    return eye
  })
}
function lashes(g){
  const rnd=random(497)
  const rims=[[22,-1.33,8.5],[24,.58,10.1],[26,1.61,11.06],[28,2.37,11.91],
    [30,2.82,12.54],[32,2.91,12.8],[34,2.98,12.85],[36,2.88,12.32],
    [38,2.88,11.66],[40,2.39,10.44],[42,1.65,8.7],[44,.6,6.69],[46,-.34,4.59]]
  return [-1,1].map(s=>{
    const geo=new T.BufferGeometry(),xyz=[],closed=[],idx=[]
    const curl=(x,y,z)=>{
      xyz.push(...position(s*x,-y,z).toArray())
      const a=smooth(x,14,24)*(1-smooth(x,41,49))
      closed.push(.001*a*max(0,12.38-.019*(x-30)**2-.159*(x-30)-y),
        (-3.44+.0008*(x-32)**2-z)*.00089*a,0)
    }
    for(let k=0;k<100;k++){
      const u=(k+.5)/100*12,j=floor(u),v=u-j
      const [x,z,y]=rims[j].map((p,index)=>mix(p,rims[j+1][index],v))
      const n=xyz.length/3, h=sin(k/100*PI)**.45
      curl(x-.39,y+.13,z-.24)
      curl(x+.39,y+.13,z-.24)
      curl(x-.29,y+.16,z+.67*h)
      curl(x+.29,y+.16,z+.67*h)
      curl(x+1.51*h,y+(2+2.84*rnd())*h,z+h*(.55+rnd()*2.01))
      idx.push(n,n+1,n+2,n+2,n+1,n+3,n+1,n+3,n+4)
    }
    geo.setAttribute('position',attr(xyz));geo.setIndex(idx)
    geo.morphAttributes.position=[attr(closed)]
    geo.morphTargetsRelative=true
    return mesh(g,geo,new T.MeshBasicMaterial({color:0x34241f,side:T.DoubleSide}))
  })
}

// Polar samples of the scanned surface avoid gaps behind the ears and let
// individual locks grow off the head rather than out of a centred sphere.
function crown(a,b,lift){
  const u=((a/tau)%1+1)%1*96,j=min(39.99,abs(b)/.06),i=floor(u)
  const read=k=>mix(scalp[k*96+i],scalp[k*96+(i+1)%96],u-i)
  const r=.01*mix(read(floor(j)),read(floor(j)+1),j-floor(j))+lift
  return position(sin(a)*sin(b)*r,74-cos(a)*sin(b)*r,4+cos(b)*r)
}
function edge(a){
  const q=Math.acos(cos(a))
  return .98+.225*smooth(q,.26,.87)+.23*smooth(q,.92,1.27)
    +.211*lobe((q-1.198)/.113,0)+.745*smooth(q,1.71,2.36)
    +.023*sin(11*a+.28)+.036*cos(5*a)+.019*sin(a*27)
}
function groom(g,hair){
  const r=random(83122), cap=hair===0x171414
  const vertices=[],indices=[],rgb=[]
  const point=(p,c)=>{vertices.push(...p.toArray());rgb.push(...c.toArray())}
  const quad=(a,b,c,d)=>indices.push(a,b,c,c,b,d)
  const tint=color(hair)
  const layer=(a,t)=>1.68+sin(t*PI)*3+(cap?2:8)*(.51+.49*cos(a))*(1-t*t)
  // Short undercut under the longer swept locks.
  for(let j=0;j<=24;j++)for(let k=0;k<=120;k++){
    const a=k/120*tau,t=j/24
    const w=vertices.length/3
    point(crown(a,t*(edge(a)-.063),layer(a,t)),tint.clone().multiplyScalar(.45+.38*r()))
    if(j&&k)quad(w-122,w-121,w-1,w)
  }
  function ribbon(n,c,at){
    for(let k=0;k<=n;k++){
      const w=vertices.length/3
      const t=k/n
      point(at(t,-1),c)
      point(at(t,1),c)
      if(k)quad(w-2,w-1,w,w+1)
    }
  }
  // A layer of short locks, then narrower groups and stray hairs sharing
  // each guide curve. Keep the tips tapered even on the close profile.
  for(let i=0;i<732;i++){
    const a=r()*tau
    const fore=1-smooth(Math.acos(cos(a)),.66,1.52)
    const long=!cap&&i<165
    const start=long?.01:r()*.87
    const wave=.014+r()*.052,phase=r()*tau
    const drift=(.17+.39*fore)*(cap?.35:1)+r()*.097
    const length=.958+(.068+fore*(.113+.153*max(0,sin(a*4+1.4))))*r()*(cap?.45:1)
    const puff=(cap?1:1+fore*7)+r()*(long?6:8)
    const base=.54+1.1*r()**2
    for(let k=0;k<(long?7:4);k++){
      const loose=r()<.08
      const width=k===0?(long?.032:.009):.0011+.0024*r()
      const offset=(r()-.5)*(long?.099:.038)
      const tip=length+(r()-.35)*(loose?.123:.056)
      const fly=(loose?4:1)*r()
      const shade=tint.clone().multiplyScalar(base*(.74+(k?1.28:.32)*r()))
      ribbon(long?17:10,shade,(t,sign)=>{
        const u=mix(start,tip,t)
        const q=a-drift*sin(PI*u)+wave*sin(t*4+phase)+offset*(.81+.33*t)
          +fore*(loose?.036:.013)*sin(t*9+phase)*t
          +sign*width*(.012+.988*sin(PI*(t*.84+.16)))
        const height=layer(q,min(1,u))+(puff+fly)*sin(PI*t)+.74*fly
          +fore*(cap?0:3.87)+sign*width*9.5
        return crown(q,edge(a)*u,height)
      })
    }
  }
  // Fine, flat-lying brow hairs turn downward at the tail.
  for(const s of [-1,1]){
    for(let i=0;i<430;i++){
      const t=r(),offset=(r()-.5)*6.4
      const c=tint.clone().multiplyScalar(.57+r()*1.69)
      ribbon(3,c,(k,sign)=>{
        const x=13+t*37+k*(2+5*t),u=x-10,j=floor(u)
        const y=mix(raw.brows[j],raw.brows[j+1],u-j)-.69-.4*sin(k*PI)
        const z=11+5*sin((x-12)*.074)+offset*(1-t*.54)+k*(2-2*t)+sign*.17*(1-k)
        return position(x*s,y,z)
      })
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',attr(vertices));geo.setAttribute('color',attr(rgb))
  geo.setIndex(indices);geo.computeVertexNormals()
  const mat=new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,
    roughness:.48,specularIntensity:.32,sheen:.23,sheenColor:color(0x785341),sheenRoughness:.48})
  mesh(g,geo,mat)
}

export function portrait(g,hair=0x191617){
  const face=mesh(g,...headMesh(hair===0x191617))
  face.name='Press-head'
  const eyes=eyePair(g)
  const rims=lashes(g)
  groom(g,hair)
  return (t,lift=0)=>{
    const blink=pow(max(0,cos(2.11*t-.88+.32*sin(.71*t))),98)
    // The photographer follows the sound before turning his head, then
    // lets the drivers see the camera and raises his eyes to ask permission.
    const glance=smooth(t,280.32,280.47)*(1-smooth(t,280.85,281.73))
    const request=smooth(t,357.25,358.71)*(1-smooth(t,360,360.8))
    const down=smooth(t,356.9,357.37)*(1-smooth(t,357.56,358.11))
    const gaze=(.88*Math.tanh(6*sin(t*1.74))+.2*sin(t*4.1)-3.1*glance)*(1-lift)
    face.morphTargetInfluences[2]=.13+.07*sin(1.69*t)+.67*request+.21*glance
    for(let i=0;i<eyes.length;i++){
      // The camera eyepiece sits at +30 mm on Z. Keep that eye open.
      const a=max(.135+.039*sin(t*3.1+i*.56)+.057*down-.058*request,blink*(1-lift),i===1?.987*lift:0)
      face.morphTargetInfluences[i]=a
      rims[i].morphTargetInfluences[0]=a
      eyes[i].material.map.offset.set((gaze+(i===0?-.26:.26))/30,(.58*request-1.52*down-.37*glance)/32)
      eyes[i].position.x=.062-.0015*a
      eyes[i].visible=a<.94
    }
  }
}
