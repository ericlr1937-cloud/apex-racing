import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { batch, label, rng, solid, type SetMaps } from './crosscut-set'
import { rallyGround } from './crosscut-mountain'

// The rally stage passes through the central arch at 48 seconds. Chainage
// along the railway is independent of the gravel road's distance curve.
const radius=296, bearing=.2985, deck=23.5, spacing=23.6
const {sin,cos,PI}=Math
const angle=(s:number)=>bearing-s/radius
function line(s:number,y=deck,side=0){
  const a=angle(s)
  return new T.Vector3(-3.209+radius*(sin(bearing)-sin(a))-side*sin(a),y,
    -145.122+radius*(cos(a)-cos(bearing))+side*cos(a))
}
const advance=(t:number)=>16*(t-47.25)
export const expressNose=(t:number)=>line(advance(t),deck+2.35)

// A small tile of staggered split stone. World-scale UVs wrap around the
// abutments and continue along the curve. Finer relief comes from SetMaps.
function stonework(maps:SetMaps){
  const r=rng(5321)
  const ashlar=label(1024,1024,g=>{
    g.fillStyle='#73695e'
    g.fillRect(0,0,1024,1024)
    for(let row=0;row<24;row++){
      const y=row*1024/24,h=1024/24
      const n=10+Math.floor(5*r()),u=-75*r()
      for(let k=0;k<n;k++){
        const start=u+k*1024/n,w=1024/n
        const v=Math.floor(131+23*r()),j=3*r(),tip=5*r()
        for(const x of [start,start+1024]){
          g.fillStyle='rgb('+v+','+(v-9)+','+(v-19)+')'
          g.beginPath()
          g.moveTo(x+2,y+2+tip)
          g.lineTo(x+4+j,y+1)
          g.lineTo(x+w-3,y+1)
          g.lineTo(x+w-1,y+h-5)
          g.lineTo(x+w-6,y+h-1)
          g.lineTo(x+1,y+h-1)
          g.closePath()
          g.fill()
          g.fillStyle='rgba(255,242,206,.35)'
          g.fillRect(x+5,y+1,w-9,1.8)
        }
      }
    }
  })
  ashlar.wrapS=ashlar.wrapT=T.RepeatWrapping
  const mat=new T.MeshStandardMaterial({map:ashlar,roughness:.92,side:T.DoubleSide,
    vertexColors:true,normalMap:maps.normal,normalScale:new T.Vector2(.36,.36)})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.weathered={value:maps.wall}
    shader.fragmentShader='uniform sampler2D weathered;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
      #include <map_fragment>
      float streak=texture2D(weathered, vMapUv*vec2(4.76,.58)).g;
      float grit=texture2D(weathered, vMapUv*vec2(1.73,2.31)).r;
      diffuseColor.rgb*=clamp(.43+streak*1.41+grit*1.43,.48,1.31);
    `)
  }
  return mat
}

function viaduct(scene:T.Scene,maps:SetMaps){
  const ground=rallyGround(scene)!
  const rock=stonework(maps)
  const xyz:number[]=[],uv:number[]=[],tint:number[]=[],index:number[]=[]
  // Station, elevation, transverse distance, U, V, ambient occlusion.
  type Corner=[number,number,number,number,number,number]
  function quad(a:Corner,b:Corner,c:Corner,d:Corner){
    const i=xyz.length/3
    for(const [s,y,z,u,v,shade] of [a,b,c,d]){
      xyz.push(...line(s,y,z).toArray())
      uv.push(u/7.9,v/7.9)
      tint.push(shade,shade,shade)
    }
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  const trim=batch(scene,new T.BoxGeometry(),solid(0xffffff,.8,.04))
  const steel=batch(scene,new T.BoxGeometry(),solid(0xffffff,.45,.47))
  function bar(group:typeof trim,s:number,y:number,z:number,w:number,h:number,d:number,color:number,roll=0){
    group.add(...line(s,y,z).toArray(),w,h,d,color,-angle(s),0,roll)
  }
  const level=10.4, soffit=10.12, top=deck-.84, depth=2.32, count=36
  const rand=rng(1779)
  for(let bay=-8;bay<=8;bay++){
    const center=bay*spacing
    for(let k=0;k<count;k++){
      const a=PI*k/count,b=PI*(k+1)/count
      const s=center-soffit*cos(a),t=center-soffit*cos(b)
      const y=level+soffit*sin(a),h=level+soffit*sin(b)
      for(const z of [-depth,depth]){
        const points:Corner[]=[
          [s,y,z,s,y,.65],[t,h,z,t,h,.65],[t,top,z,t,top,.8],[s,top,z,s,top,.8]]
        if(z<0)points.reverse()
        quad(points[0],points[1],points[2],points[3])
        // Individual projecting voussoirs cast a broken shadow on the wall.
        const m=(a+b)/2
        const shade=rand()<.44?0x8d7d6e:rand()<.5?0xad9b84:0xb4a492
        bar(trim,center-(soffit+.414)*cos(m),level+(soffit+.414)*sin(m),z,
          .927,k===17||k===18?1.16:.91,.265,shade,PI/2-m)
      }
      quad([s,y,-depth,a*soffit,0,.46],[t,h,-depth,b*soffit,0,.46],
        [t,h,depth,b*soffit,depth*2,.46],[s,y,depth,a*soffit,depth*2,.46])
    }
  }
  // The roadway traverses a spur. Other piers continue into the ravine.
  // Sample both edges of the sloped foot rather than assuming a flat base.
  for(let i=-8;i<=9;i++){
    const s=(i-.5)*spacing
    let low=level-1
    for(const a of [-4,0,4])for(const b of [-4,0,4]){
      const p=line(s+a,0,b)
      low=Math.min(low,ground(p.x,-p.z)-2)
    }
    const half=spacing/2-soffit,d=depth+(level-low)*.021,w=half+(level-low)*.025
    for(const side of [-1,1]){
      quad([s-side*half,level,side*depth,s-half,level,.72],[s+side*half,level,side*depth,s+half,level,.72],
        [s+side*half,top,side*depth,s+half,top,.78],[s-side*half,top,side*depth,s-half,top,.78])
      quad([s-side*w,low,side*d,s-w,low,.33],[s+side*w,low,side*d,s+w,low,.33],
        [s+side*half,level,side*depth,s+half,level,.89],[s-side*half,level,side*depth,s-half,level,.89])
      quad([s+side*w,low,side*d,0,low,.3],[s+side*w,low,-side*d,2*d,low,.3],
        [s+side*half,level,-side*depth,2*depth,level,.6],[s+side*half,level,side*depth,0,level,.6])
    }
    bar(trim,s,level-.31,0,2*half+.2,.58,4.85,0x7b6e5f)
    bar(trim,s,level-.05,0,2*half+.37,.14,5.02,0xafa28e)
    bar(trim,s,low+1.02,0,2*w+.7,2.4,2*d+.7,0x6a6055)
    bar(trim,s,level+11.31,0,.18,1.58,4.94,0x71675c)
  }
  const wall=new T.BufferGeometry()
  wall.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  wall.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  wall.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  wall.setIndex(index)
  wall.computeVertexNormals()
  const arch=new T.Mesh(wall,rock)
  arch.castShadow=arch.receiveShadow=true
  scene.add(arch)
  // A recessed rail bed, paired railheads and slim safety rails.
  for(let i=-89;i<=85;i++){
    const s=i*2.36
    bar(trim,s,deck-.615,0,2.4,.57,5.03,0x968979)
    bar(trim,s,deck-.28,0,2.4,.19,3.55,0x433b35)
    for(const a of [-.79,0,.79])bar(trim,s+a,deck-.18,0,.23,.12,2.01,0x463731)
    for(const side of [-1,1]){
      bar(steel,s,deck-.064,side*.52,2.39,.14,.064,0x938a7d)
      bar(trim,s,deck-.26,side*2.22,2.39,.26,.46,0xb2a492)
      bar(steel,s,deck+.322,side*2.27,.08,1.04,.08,0x392e2b)
      for(const dy of [.32,.8])bar(steel,s,deck+dy,side*2.27,2.395,.066,.066,0x433b38)
    }
    bar(steel,s,deck+4.63,0,2.395,.028,.028,0x41372c)
    if(i%10===5||i%10===-5){
      bar(steel,s,deck+2.44,-1.97,.15,5.51,.15,0x433e37)
      bar(steel,s,deck+4.95,-.76,.081,.083,2.56,0x635644)
      bar(steel,s,deck+4.81,0,.09,.34,.09,0x342c28)
    }
  }
  // Where the curve meets the mountains the track enters a short covered
  // section. The approaches disappear behind the stonework and the hills.
  for(const sign of [-1,1]){
    const end=sign<0?-195:190
    for(const side of [-1,1]){
      bar(trim,end+6*sign,deck+2,side*3.32,12.2,5.42,2.21,0x65594c)
      bar(trim,end+.12*sign,deck+2,side*3.32,.53,5.49,2.31,0x887a6b)
      bar(trim,end+6*sign,deck-.89,side*3.32,12.2,.72,2.21,0x8a7a68)
      bar(trim,end+6*sign,deck-13.35,side*2.1,12.3,24.8,4.5,0x615449)
    }
    bar(trim,end+6*sign,deck+5.76,0,12.3,2.3,8.86,0x706154)
    bar(trim,end+6*sign,deck+7,0,12.51,.45,9.18,0x938578)
    bar(trim,end+11.2*sign,deck+2.4,0,1.5,5.2,6.24,0x110e0c)
    for(let k=0;k<16;k++){
      const phi=(k+.5)*PI/16
      const a=angle(end),p=line(end,deck+2.678+2.452*sin(phi),2.452*cos(phi))
      trim.add(...p.toArray(),.57,.66,.492,0xac9987,-a,PI/2-phi)
    }
  }
  trim.commit()
  steel.commit()
}

// The cab and coaches share materials and bogies. Geometry stays in each
// carriage's local frame, including the rolling stock's own window reveals.
function vehicle(loco:boolean){
  const group=new T.Group()
  const paint:T.BufferGeometry[]=[],glass:T.BufferGeometry[]=[],lamps:T.BufferGeometry[]=[]
  const red=0xd8170f,white=0xffefd6,carbon=0x211f21,roof=0x534f49,steel=0x8e8778
  function part(geo:T.BufferGeometry,x:number,y:number,z:number,color:number,layer=paint){
    geo.translate(x,y,z)
    const c=new T.Color(color),count=geo.getAttribute('position').count
    const values=new Float32Array(count*3)
    for(let i=0;i<count;i++)c.toArray(values,i*3)
    geo.setAttribute('color',new T.BufferAttribute(values,3))
    layer.push(geo)
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,layer=paint,roll=0){
    part(new T.BoxGeometry(w,h,d).rotateZ(roll),x,y,z,color,layer)
  }
  box(0,.74,0,15.44,.4,2.32,carbon)
  box(0,.51,0,6.42,.58,1.94,roof)
  box(0,1.36,0,15.32,1.12,2.62,red)
  box(-.04,2.41,0,15.24,1.23,2.60,red)
  box(-.085,3.17,0,15.16,.32,2.57,red)
  box(-.094,3.395,0,15.11,.198,2.39,roof)
  box(-.1,3.523,0,15.03,.108,1.88,steel)
  box(-7.721,1.916,0,.37,2.45,1.79,carbon)
  for(const side of [-1,1]){
    const z=side*1.31
    for(const x of [-5.24,5.24]){
      for(const ds of [-.86,.86]){
        part(new T.CylinderGeometry(.421,.421,.154,16).rotateX(PI/2),x+ds,.42,side*.58,carbon)
      }
      box(x,.42,side*.851,3.11,.34,.288,carbon)
      for(const ds of [-.86,.86])box(x+ds,.41,side, .39,.298,.11,roof)
    }
    box(0,1.11,z,15.315,.166,.025,white)
    box(0,3.03,z,15.16,.058,.027,white)
    for(const sign of [-1,1]){
      const x=sign*(loco?4.41:6.37)
      box(x,1.953,z,1.203,2.31,.049,carbon)
      box(x,1.955,z*1.02,1.15,2.256,.028,loco?red:0xb7231b)
      box(x,2.38,z*1.04,.806,1.05,.029,0x40627a,glass)
      box(x,.731,side*1.17,1.22,.142,.36,steel)
      box(x-.494,1.647,z*1.05,.05,.31,.055,white)
    }
    if(loco){
      for(const sign of [-1,1]){
        box(sign*6.33,2.39,z,1.74,1.146,.047,carbon)
        box(sign*6.33,2.391,z*1.018,1.58,.986,.039,0x6191a3,glass)
        box(sign*2.4,2.55,z,2.07,.794,.038,carbon)
        for(let k=0;k<6;k++)box(sign*2.4,2.255+k*.116,z*1.02,2,.047,.04,roof)
      }
      box(0,2.199,z,1.219,.34,.051,white)
      box(0,2.199,z,.34,1.219,.051,white)
      for(const sign of [-1,1]){
        box(sign*6.35,1.508,z,1.51,.073,.057,steel)
        box(sign*6.35,1.699,z,1.51,.029,.059,white)
        box(sign*3.657,1.701,z,.035,1.518,.089,steel)
        for(let i=0;i<8;i++)box(sign*(1.45+i*.092),1.584,z,.061,.103,.038,white)
      }
    }else{
      box(0,2.389,z,10.92,1.203,.035,carbon)
      for(let k=-3;k<=3;k++){
        box(k*1.536,2.389,z*1.017,1.411,1.054,.029,k%2?0x355974:0x4f6271,glass)
        box(k*1.536,2.666,z*1.033,1.398,.04,.024,roof)
        box(k*1.536-.733,2.39,z*1.023,.035,1.111,.021,steel)
      }
    }
    for(const sign of [-1,1]){
      if(side===1)box(sign*4.09,3.678,0,2.65,.205,1.42,roof)
      if(!loco)continue
      box(sign*4.1,3.983,side*.31,1.403,.051,.056,carbon,paint,sign*.449)
      box(sign*4.1,4.369,side*.31,1.403,.051,.056,carbon,paint,-sign*.139)
      if(side===1)box(sign*3.46,4.587,0,.22,.11,1.83,carbon)
    }
  }
  if(loco){
    box(7.603,2.413,0,.094,1.204,2.435,carbon)
    for(const side of [-1,1]){
      box(7.665,2.401,side*.575,.039,.98,1.027,0x647983,glass)
      box(7.703,2.416,side*.737,.041,.671,.025,steel)
      box(7.7,1.921,side*.6,.088,.044,1.08,roof)
      box(7.676,1.11,side*.885,.117,.369,.496,carbon)
      box(7.737,1.11,side*.885,.047,.216,.346,white,lamps)
      box(7.879,.688,side*.926,.22,.239,.304,carbon)
      box(7.981,.682,side*.926,.091,.274,.441,roof)
      box(7.713,1.231,side*.352,.043,.076,.472,steel)
      box(7.733,1.096,side*.352,.044,.044,.484,steel)
      box(7.701,1.48,side*1.226,.081,.707,.045,steel)
    }
    box(7.543,3.177,0,.151,.189,.64,white,lamps)
    box(7.66,1.58,0,.045,.134,2.569,white)
    box(7.783,.602,0,.155,.605,2.559,roof)
    box(7.93,.687,0,.494,.348,.48,carbon)
    box(8.2,.69,0,.276,.184,.264,steel)
    for(let i=0;i<3;i++)box(7.865,.359+i*.073,0,.046,.031,2.48,steel)
  }
  for(const layer of [paint,glass,lamps]){
    if(!layer.length)continue
    const mat=layer===lamps?new T.MeshBasicMaterial({color:0xffffff,vertexColors:true}):
      new T.MeshStandardMaterial({vertexColors:true,metalness:layer===glass?.82:.184,
        roughness:layer===glass?.117:.357,envMapIntensity:layer===glass?2.15:1})
    if(layer===glass)mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 localPane;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPane=position;')
      shader.fragmentShader='varying vec3 localPane;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float horizon=smoothstep(2.19,2.77,localPane.y+.053*localPane.x+.11*localPane.z);
        float slat=smoothstep(.36,.46,abs(fract(localPane.x*1.19)-.5));
        outgoingLight*=.35+.47*horizon-.16*slat;
        outgoingLight+=vec3(.042,.057,.079)*horizon;
        #include <opaque_fragment>
      `)
    }
    const mesh=new T.Mesh(mergeGeometries(layer),mat)
    mesh.castShadow=layer===paint
    mesh.receiveShadow=true
    group.add(mesh)
    for(const geometry of layer)geometry.dispose()
  }
  return group
}

export function alpineExpress(scene:T.Scene,maps:SetMaps):(t:number)=>void{
  viaduct(scene,maps)
  const coach=vehicle(false)
  const train=[vehicle(true),coach,...Array.from({length:4},()=>coach.clone())]
  scene.add(...train)
  return t=>{
    const s=advance(t)-7.7
    train.forEach((vehicle,i)=>{
      const center=s-15.8*i
      // Place the car on the chord through its two bogie pivots.
      vehicle.position.copy(line(center-5.24)).lerp(line(center+5.24),.5)
      vehicle.rotation.y=-angle(center)
      vehicle.visible=center>-208 && center<194
    })
  }
}
