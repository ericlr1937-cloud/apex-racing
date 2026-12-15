import * as T from 'three'
import { batch, label, pick, rng, solid, type SetMaps } from './crosscut-set'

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
export const gravel = (s:number) => 1.36*sin(s*.061+.3)+.24*sin(s*.17)+.03*sin(.82*s)+.016*sin(s*1.51)+.012*s

function terrain(s:number,d:number) {
  const beyond=max(0,abs(d)-3.75)
  const crag = earth(d*.145,s*.108)
  const slope = d<0 ? .33+.19*sin(s*.086+.15)+.36*sin(s*.033+.9) : -.37+.08*sin(.12*s)
  // Confine the scree to the shoulder. At the wheel tracks the height must
  // equal the curve sampled by the suspension, up to a few millimetres of grit.
  const shoulder = smooth((abs(d)-3.25)/2)
  const ridge = (earth(d*.032,s*.031)-.82)*.51
  const bump = (noise(d*3,s*1.8)-.4)*(.006+.07*smooth(abs(d)-1.9))
  return gravel(s) + bump + beyond*(slope+ridge)+shoulder*(crag-.87)*1.69
}

// A continuous height field runs from the wheel ruts through scree to the hillside.
function pass(scene:T.Scene,maps:SetMaps) {
  const dists=[0]
  for(let d=.18;d<105;d+=d<5?.18:d<16?.49:d<38?1.22:3.5) dists.push(d)
  const cross = [...dists.slice(1).map(n=>-n).reverse(),...dists]
  const rows=640, cols=cross.length
  const p=[],uv=[],tint=[],indices=[]
  for(let j=0;j<=rows;j++){
    const s=j*.54-121
    for(let i=0;i<cols;i++){
      const d=cross[i], x=bend(s)+d, y=terrain(s,d)
      p.push(x,y,-s)
      uv.push(x/6,s/6)
      const rut=abs(d-.12*sin(s*.25))-.91
      const verge=smooth((abs(d)-2.52+.92*(earth(d*.81,s*.36)-.89))/1.46)
      const tone=.90+.46*(earth(d*.76,s*.095)-.92)+.48*(noise(d*4.1,s*1.4)-.49)
      const lane=1-.29*exp(-rut*rut*8)-.14*exp(-d*d*4)
      tint.push(tone*lane,verge, smooth((abs(d)-1.65)/3.7))
      if(j<rows&&i<cols-1){
        const a=j*cols+i
        indices.push(a,a+1,a+cols,a+cols,a+1,a+cols+1)
      }
    }
  }
  const field=new T.BufferGeometry()
  field.setAttribute('position',new T.Float32BufferAttribute(p,3))
  field.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  field.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  field.setIndex(indices)
  field.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({
    vertexColors:true,map:maps.grit,roughness:.94,normalMap:maps.normal,normalScale:new T.Vector2(.65,.65)
  })
  mat.onBeforeCompile = s=>{
    s.uniforms.grass={value:maps.grass}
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
}

function skyline(scene:T.Scene) {
  // Separate crests preserve parallax above the outside edge of the pass.
  for(let layer=0;layer<3;layer++){
    const positions=[],colours=[],idx=[]
    const rows=46, cols=420
    for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++){
      const v=j/rows,a=2*Math.PI*i/cols
      const x=cos(a), z=sin(a)
      const offset=layer*208
      const height=earth(x*6.7+offset,z*6.7+offset)
      const rock=earth(x*18+offset,v*6+z*18)
      const r=124+layer*85+v*49+13*rock
      const elevation=max(.022,.035+layer*.047+.153*(height-.81))
      const peak=25+elevation*r+5*(rock-1)
      const y=-31+v*(peak+9)+(rock-.93)*v*6.8
      positions.push(x*r,y,-51+z*r)
      const c=new T.Color(layer===0 ? 0x535340 : 0x6d6364)
      c.multiplyScalar(.55+rock*.33)
      if (layer>0) c.lerp(new T.Color(0xd7cbb1),smooth((y/r-.29+rock*.057)*15)*.73)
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

function scatter(scene:T.Scene, maps:SetMaps) {
  const rand=rng(2729)
  const stones=batch(scene,new T.IcosahedronGeometry(1,0),solid(0xffffff,.89,.0,maps.wall))
  const small=batch(scene,new T.IcosahedronGeometry(1,0),solid(0xffffff,.9),false)
  const pine=batch(scene,new T.PlaneGeometry(1,1).translate(0,.5,0),new T.MeshStandardMaterial({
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
  for(let i=0;i<1600;i++){
    const s=-84+rand()*294,d=(rand()<.65?-1:1)*(7+pow(rand(),1.5)*69)
    if (s>70 && ((d>0 && (d<18 || s>103)) || (s>88 && d<0 && d>-12))) continue
    const size=(5+rand()*10)*(1-.58*smooth((s-89)/18))
    const x=bend(s)+d,y=terrain(s,d)-.6
    const colour=pick(rand,[0xb1a776,0xabb29a,0xe4c286,0xbab99e])
    for(let j=0;j<2;j++) pine.add(x,y,-s,size*.49,size,1,colour,j*Math.PI/2+s)
  }
  for(let i=0;i<7100;i++){
    const s=rand()*199-40,d=(rand()<.5?-1:1)*(3.46+pow(rand(),1.3)*14)
    const size=(.14+rand()*.52)*(abs(d)>5?1.3:.69)
    const x=bend(s)+d,y=terrain(s,d)-.054
    bunch.add(x,y,-s,size*1.83,size,1,0xebcd99,s*4)
  }
  for(let i=0;i<6400;i++){
    const s=rand()*197-40,d=(rand()<.6?-1:1)*(i<2950 ? 3.71+pow(rand(),1.47)*23 : rand()*4.87)
    const size=i<2950 ? (.059+pow(rand(),3)*min(1.56,(abs(d)-3.54)*.35)) : .009+rand()*.038
    const rock=i<2950?stones:small
    const x=bend(s)+d,y=terrain(s,d)
    const tint=pick(rand,[0x886448,0x584336,0x67574c,0x987551,0xb28b61])
    rock.add(x,y,-s,size*(.8+rand()),size*(.38+rand()*.56),size,tint,s,d,rand())
  }
  for(const group of [stones,small,pine,bunch]) group.commit()
}

// Each plume is born at a tyre's previous ground contact, picks up a fraction
// of the car's velocity, then expands and settles as the car leaves it behind.
function dust(scene:T.Scene) {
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
      const s=travel(t-age)-1.36+age*2.8
      const x=bend(s)+m.side*(.85+age*(.2+m.spread*2))+age*.8
      const size=.44+Math.pow(age,.74)*(2.41+m.speed*1.62)
      m.sprite.position.set(x,gravel(s)+.1+age*m.speed*.79,-s)
      m.sprite.scale.set(size,size*.67,1)
      m.sprite.material.rotation=m.angle+.47*age
      m.sprite.material.opacity=.219*(1-smooth(age/2.52))*smooth(age/.067)
    }
  }
}

export function mountain(scene:T.Scene,maps:SetMaps) {
  pass(scene,maps)
  skyline(scene)
  scatter(scene,maps)
  return dust(scene)
}
