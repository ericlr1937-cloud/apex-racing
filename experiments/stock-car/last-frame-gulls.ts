import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const {sin,cos,PI,max,min} = Math
const ease = (t:number,a:number,b:number) => T.MathUtils.smoothstep(t,a,b)
const ivory=0xfffcf1, grey=0x9aabb4, coal=0x20262e, shell=0xd4937d

// Z is beak-forward. Sizes are in metres, from bill to tail about 0.58 m.
function plumage(){
  const finish = new T.MeshStandardMaterial({vertexColors:true,roughness:.79,side:T.DoubleSide})
  function colour(geo:T.BufferGeometry,tint:number){
    const c=new T.Color(tint), n=geo.getAttribute('position').count
    const colors=new Float32Array(n*3)
    for(let i=0;i<n;i++)c.toArray(colors,i*3)
    geo.setAttribute('color',new T.BufferAttribute(colors,3))
    return geo
  }
  function oval(c:number,x:number,y:number,z:number,w:number,h:number,l:number,tilt=0,fan=0){
    return colour(new T.SphereGeometry(1,10,8).scale(w,h,l).rotateX(tilt)
      .rotateY(fan).translate(x,y,z),c)
  }
  function assembled(parts:T.BufferGeometry[]){
    const m=new T.Mesh(mergeGeometries(parts),finish)
    m.castShadow=m.receiveShadow=true
    return m
  }
  const tail=assembled([
    ...Array.from({length:11},(_,i)=>oval(i%2?0xe6e5dd:ivory,
      (i-5)*.007,.003,-.199,.019,.007,.112,.052,(5-i)*.102))
  ])
  const head=assembled([
    oval(0xefa321,0,-.008,.079,.015,.012,.046,.05),
    oval(0xffbd2c,0,-.012,.116,.008,.012,.012,.69),
    oval(0x9e6129,0,-.015,.082,.016,.0021,.035,.042),
    oval(0xcb4924,0,-.018,.106,.012,.007,.01),
    ...[-1,1].flatMap(s=>[
      oval(0xd38c52,s*.047,.006,.023,.006,.009,.01),
      oval(coal,s*.049,.006,.023,.006,.0075,.0075),
      oval(ivory,s*.054,.009,.024,.0015,.0015,.0015),
      oval(0x865219,s*.014,-.005,.075,.0016,.0024,.005),
    ])
  ])
  const leg=assembled([
    oval(shell,0,-.034,-.013,.006,.043,.006,.34),
    oval(0xba7763,0,-.074,-.026,.0073,.008,.0073),
    oval(shell,0,-.114,-.018,.0045,.043,.005,-.18),
    oval(shell,0,-.153,.013,.021,.004,.036),
    ...[-1,0,1].map(s=>oval(shell,s*.009,-.153,.019,.003,.004,.037,0,s*.32))
  ])
  return {tail,head,leg,finish}
}

// One continuous surface from rump through neck to crown. Only the last
// few rings turn with the skull; the lower neck stretches into flight.
function contour(parent:T.Group,material:T.Material,head:T.Mesh){
  // axial centre (y,z), width, depth, upward pitch, skull influence
  const rings=[
    [.006,-.225,.001,.001,0,0],[.008,-.204,.035,.017,0,0],
    [.008,-.165,.058,.034,0,0],[.006,-.117,.076,.06,0,0],
    [.004,-.067,.088,.082,0,0],[.003,-.023,.092,.092,0,0],
    [.006,.021,.09,.094,.06,0],[.013,.061,.08,.091,.34,0],
    [.035,.095,.065,.079,.81,0],[.067,.116,.052,.059,1.03,.08],
    [.092,.127,.046,.051,1.22,.28],[.113,.134,.05,.057,1.36,.52],
    [.134,.137,.052,.064,PI/2,.86],[.149,.136,.05,.061,PI/2,1],
    [.165,.132,.043,.051,PI/2,1],[.178,.13,.033,.039,PI/2,1],
    [.187,.129,.021,.025,PI/2,1],[.191,.129,.001,.001,PI/2,1]
  ]
  const n=24, count=n*rings.length
  const p=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const tint=new T.BufferAttribute(new Float32Array(count*3),3)
  const init:T.Vector3[]=[], indices:number[]=[]
  const white=new T.Color(ivory), mantle=new T.Color(grey)
  rings.forEach(([y,z,w,h,beta],i)=>{
    for(let j=0;j<n;j++){
      const a=2*PI*j/n, k=i*n+j, q=i*n+(j+1)%n
      init.push(new T.Vector3(w*cos(a),y+h*sin(a)*cos(beta),z-h*sin(a)*sin(beta)))
      const color=white.clone().lerp(mantle,ease(sin(a),.05,.24)*(1-ease(i,6,9)))
      tint.setXYZ(k,color.r,color.g,color.b)
      if(i<rings.length-1)indices.push(k,q,k+n,q,q+n,k+n)
    }
  })
  const geo=new T.BufferGeometry().setIndex(indices).setAttribute('position',p).setAttribute('color',tint)
  geo.boundingSphere=new T.Sphere(new T.Vector3(),.36)
  const mesh=new T.Mesh(geo,material)
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
  const offset=new T.Vector3(0,.136,.137), v=new T.Vector3(), delta=new T.Vector3()
  return ()=>{
    delta.copy(head.position).sub(offset)
    rings.forEach((ring,i)=>{
      const turn=ring[5], extend=ease(i,7,12)
      for(let k=i*n;k<(i+1)*n;k++){
        const base=init[k]
        v.copy(base)
        if(turn>0)v.sub(offset).applyQuaternion(head.quaternion).add(offset).lerp(base,1-turn)
        v.addScaledVector(delta,extend)
        p.setXYZ(k,v.x,v.y,v.z)
      }
    })
    p.needsUpdate=true
    geo.computeVertexNormals()
  }
}

// Two linked bones per wing. Primary feathers trail the forearm on the
// downstroke. On recovery the wrist bends, shedding area and drag.
function wing(parent:T.Group,side:number,material:T.Material){
  const geometry=new T.BufferGeometry(), rows=44, columns=6
  const p=new T.BufferAttribute(new Float32Array((rows+1)*(columns+1)*3),3)
  p.setUsage(T.DynamicDrawUsage)
  const tint=new T.BufferAttribute(new Float32Array(p.count*3),3)
  const index:number[]=[]
  for(let i=0;i<=rows;i++)for(let j=0;j<=columns;j++){
    const f=i/rows, v=j/columns, k=i*(columns+1)+j
    const light=new T.Color(grey).lerp(new T.Color(ivory),ease(v,.62,.96))
    light.lerp(new T.Color(coal),ease(f,.67-.08*v,.81-.08*v))
    if(f>.89 && (i%4===0 || i===43))light.lerp(new T.Color(ivory),.86*ease(v,.34,.62))
    light.multiplyScalar(i%2===0 ? 1 : 1-.19*v)
    tint.setXYZ(k,light.r,light.g,light.b)
    if(i<rows&&j<columns){
      const r=k+columns+1
      if(side===1)index.push(k,r,k+1,k+1,r,r+1)
      else index.push(k,k+1,r,k+1,r+1,r)
    }
  }
  geometry.setAttribute('position',p)
  geometry.setAttribute('color',tint)
  geometry.setIndex(index)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),.85)
  const mesh=new T.Mesh(geometry,material)
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
  let folded=false
  return (phase:number,open:number,power:number)=>{
    if(folded && open===0)return
    folded=open===0
    const arm=.3+power*.77*cos(phase)
    const recovery=power*max(0,-sin(phase))
    const hand=arm-.22+power*.5*sin(phase)-.74*recovery
    for(let i=0;i<=rows;i++){
      const f=i/rows, outer=ease(f,.44,1)
      const r=.604*f, d=r-.292, b=.5*(d+Math.sqrt(d*d+.005)), a=r-b
      const x=.053+a*cos(arm)+b*cos(hand)*(1-.28*recovery)
      const y=.044+a*sin(arm)+b*sin(hand)
      const leading=.086+.066*sin(f*PI)-(.13+.087*recovery)*outer
      const chord=(.184+.025*sin(f*PI))*(1-.985*f**4)*(1-(i%2)*(.026+.12*outer))
      for(let j=0;j<=columns;j++){
        const v=j/columns
        const taper=1-.97*f**3
        const foldedX=.054+.043*sin((.08+v*.87)*PI)*taper-.043*f**3
        const foldedY=.078-.098*v*taper-.052*f+sin(v*PI)*.016*taper
        const foldedZ=.103-.392*f-.107*v*(1-f)
        const featherY=y+chord*(.092*sin(PI*v)-v*(.06+.23*recovery))
        p.setXYZ(i*(columns+1)+j,side*(foldedX+(x-foldedX)*open),
          foldedY+(featherY-foldedY)*open,foldedZ+(leading-chord*v-foldedZ)*open)
      }
    }
    p.needsUpdate=true
    geometry.computeVertexNormals()
  }
}

function shadeMap(){
  const n=64, data=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const r=((x-31.5)**2+(y-31.5)**2)/1024
    data[4*(y*n+x)+3]=Math.round(255*max(0,1-r)**3)
  }
  const tex=new T.DataTexture(data,n,n)
  tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// Two separate wakes. Dry leaves flutter and fall before skidding to rest.
function litter(root:T.Group){
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(
    [0,0,-.057,-.018,.004,-.02,.002,.012,-.01,.02,.005,-.027,
      -.012,.006,.024,.002,.015,.023,.017,.009,.02,0,.024,.057],3))
  shape.setIndex([0,1,2,0,2,3,1,4,2,2,4,5,2,5,6,2,6,3,4,7,5,5,7,6])
  shape.computeVertexNormals()
  const leaves=new T.InstancedMesh(shape,new T.MeshStandardMaterial({roughness:.9,side:T.DoubleSide}),22)
  const pose=new T.Object3D()
  leaves.frustumCulled=false
  leaves.castShadow=true
  root.add(leaves)
  const seeds=Array.from({length:leaves.count},(_,i)=>{
    leaves.setColorAt(i,new T.Color([0x94663b,0xc0954e,0xa57632,0x70543a,0xbc9e5d][i%5]))
    const z=-100.8-(i*1.971)%5.4
    return {z,x:-3.37-1.6*(.5+.5*sin(i*3.83)),delay:(i%4===0?8.83:8.46)-(100.8+z)/31,
      up:1.15+1.36*(.5+.5*sin(6.97*i)),scale:.56+.38*(.5+.5*cos(3.8*i))}
  })
  return (t:number)=>{
    seeds.forEach(({z,x,delay,up,scale},i)=>{
      const age=max(0,t-delay), flight=min(age,up/3.1)
      const u=1-Math.exp(-3*age)
      const h=flight*(up-3.1*flight)
      pose.position.set(x-u*(.68+.6*cos(i)),.012+h,z-u*(1.3+.92*sin(i)))
      pose.rotation.set(sin(21*age+i)*min(1,h*14),i+flight*9,flight*12*min(1,h*10))
      pose.scale.setScalar(scale)
      pose.updateMatrix()
      leaves.setMatrixAt(i,pose.matrix)
    })
    leaves.instanceMatrix.needsUpdate=true
  }
}

export function gulls(scene:T.Scene):(t:number)=>void {
  const group=new T.Group()
  group.name='Quayside herring gulls'
  scene.add(group)
  const model=plumage(), shadow=shadeMap(), paper=litter(group)
  const patch=new T.PlaneGeometry(1,1).rotateX(-PI/2)
  const birds=[
    // x, z, onset, bearing, size, beats per second
    [-4.95,-100.13,7.65,-1.12,.97,3.58],
    [-6.74,-101.68,7.76,-1.74,1.08,3.16],
    [-5.15,-103.69,7.89,-2.24,1.02,3.34],
    [-6.09,-102.98,8.055,-1.32,.9,3.73]
  ].map(([x,z,start,yaw,size,rate],i)=>{
    const bird=new T.Group(), head=model.head.clone()
    bird.add(model.tail.clone(),head)
    const torso=contour(bird,model.finish,head)
    bird.scale.setScalar(size)
    const legs=[-1,1].map(side=>{
      const leg=model.leg.clone()
      leg.position.set(side*.027,-.045,0)
      bird.add(leg)
      return leg
    })
    const left=wing(bird,-1,model.finish),right=wing(bird,1,model.finish)
    const shade=new T.Mesh(patch,new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}))
    group.add(bird,shade)
    return (time:number)=>{
      const t=time-start,air=max(0,t-.156),open=ease(t,0,.16)
      const phase=2*PI*rate*(max(0,t-.154)-.037*(1-open))
      const crouch=ease(t,-.046,.052)*(1-ease(t,.052,.156))
      const power=1-.84*ease(air,.88,1.32)
      const speed=4.42+.47*i
      const s=speed*(air-.23*(1-Math.exp(-air/.23)))
      const height=air*(2.64+.19*i)-.28*(1-Math.exp(-air*2.8))
        +.029*power*ease(air,0,.2)*sin(phase-1.37)
      const airborne=ease(air,0,.29)
      const heading=yaw+.37*(i%2?1:-1)*(1-ease(t,-.11,.2))
      bird.position.set(x+s*sin(yaw),(.203-.021*crouch)*size+height,z+s*cos(yaw))
      bird.rotation.set(-.22*ease(t,.03,.19)+.18*airborne+.034*open*cos(phase),
        heading,-.105*airborne*sin(t*2.64+i),'YXZ')
      head.position.set(0,.136-.059*airborne+.014*ease(t,-.17,0)-.015*crouch,.137+.064*airborne)
      head.rotation.y=.78*sin(i*2.71+time*3.91)*(1-ease(t,-.086,.096))
      head.rotation.x=.12+.4*(i===0||i===3?1:.18)*(1-ease(t,-.19,-.04))-.14*airborne
      torso()
      legs.forEach((leg,j)=>{
        leg.position.y=-.045+.021*crouch
        leg.rotation.x=(1.52+.14*j)*ease(air,.035*j,.36+.054*j)
      })
      left(phase,open,power)
      right(phase+.12,open,power)
      shade.position.set(bird.position.x,.008,bird.position.z)
      shade.rotation.y=heading
      shade.scale.set(.48+.68*height,1,.85+.62*height)
      shade.material.opacity=.72*Math.exp(-height*3.6)
      shade.visible=height<1.45
    }
  })
  return (t:number)=>{
    group.visible=t>=0&&t<12
    if(!group.visible)return
    for(const move of birds)move(t)
    paper(t)
  }
}
