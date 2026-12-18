import * as T from 'three'
import {solid,label,batch,rng,type SetMaps} from '../crosscut-set'
import {road,yaw} from './line'
import type {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
const {PI,cos,sin}=Math

export async function course(scene:T.Scene,m:SetMaps,loader:GLTFLoader) {
  const random=rng(310419)
  const [lamp,...trees]=await Promise.all(['street_lamp_01/street_lamp_01','island_tree_01/canopy0','tree_small_02/canopy0',
    'island_tree_01/canopy1','tree_small_02/canopy1'].map(name=>loader.loadAsync('/assets/velocity/park/'+name+'.gltf').then(g=>g.scene)))
  for (const model of [lamp,...trees])model.traverse(mesh=>{
    if(!(mesh instanceof T.Mesh))return
    mesh.castShadow=mesh.receiveShadow=true
    const mat=mesh.material
    if(mat.name.includes('leaves')){
      mat.side=T.DoubleSide
      mat.color.setHex(0xa9bf97)
      mat.emissiveMap=mat.map
      mat.emissive.setHex(0x647047)
    }
  })
  const shade=label(128,128,g=>{
    const d=g.createRadialGradient(64,64,0,64,64,63)
    d.addColorStop(0,'#020711da');d.addColorStop(.28,'#03091382');d.addColorStop(1,'#10192200')
    g.fillStyle=d;g.fillRect(0,0,128,128)
  })
  const contact=batch(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}),false)
  const all:{s:number,near:T.Group,far?:T.Group}[]=[]
  function plant(s:number,x:number,r:number){
    const tree=random()>.52?0:1
    const near=trees[tree].clone(),far=trees[tree+2].clone()
    near.position.copy(road(s,x,-.081));near.scale.set(r,r*(1+.46*random()),r)
    near.rotation.y=2*PI*random()
    far.position.copy(near.position);far.rotation.copy(near.rotation);far.scale.copy(near.scale)
    scene.add(near,far)
    all.push({s,near,far})
    const p=road(s,x,.021)
    contact.add(p.x,p.y,p.z,r*4,r*4,1,0xffffff,0,-PI/2)
  }
  for(const side of [-1,1]){
    for(let s=-14;s<510;s+=20.5){
      if(Math.abs(s-224)<9||Math.abs(s-373)<10||Math.abs(s-165)<9||Math.abs(s-415)<8)continue
      const near=lamp.clone()
      near.position.copy(road(s,side*9.91));near.scale.setScalar(1.23)
      scene.add(near);all.push({s,near})
      if(random()>.13&&Math.abs(s+9-224)>14)plant(s+9,side*10.41,1.09+random()*.44)
    }
    for(let s=519;s<998;s+=7+random()*9){
      if(side===1&&s<594){plant(s,9.8,1.33);continue}
      plant(s,side*(10+random()*3.5),1.22+random()*.94)
      plant(s+7,side*(17+random()*8),1.61+random()*1.12)
      if(side===-1&&s>560&&s<678)continue
      plant(s+4,side*(29+random()*9),2.12+random()*1.4)
    }
    if(side===1)for(let s=1006;s<=1510;s+=22+random()*7)plant(s,11.6,1.37+random()*.51)
  }
  // A deeper canopy across the two straights, visible between the rails.
  for (let i=0;i<20;i++)plant(604+9.71*i,39+random()*28,2.76+random()*1.73)
  for (let i=0;i<8;i++)plant(649+13.4*i,-25-random()*9,2.43+random()*1.18)
  contact.commit()
  const deck=solid(0xe9e3db,.9,0,m.wall)
  const roughness=await new T.TextureLoader().loadAsync('/assets/asphalt_track_arm_1k.jpg')
  roughness.wrapS=roughness.wrapT=T.RepeatWrapping
  roughness.anisotropy=8
  const blacktop=solid(0xa7a9ae,.96,0,m.pavement)
  blacktop.roughnessMap=roughness
  blacktop.normalMap=m.normal
  blacktop.normalScale.setScalar(1.12)
  blacktop.onBeforeCompile=shader=>{
    shader.uniforms.grit={value:m.grit}
    shader.fragmentShader='uniform sampler2D grit;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 wear=texture2D(grit,vMapUv*.291).rgb;
      float lane=abs(fract(vMapUv.x*1.95+.5)-.5);
      float rubber=exp(-pow(abs(lane-.25)*7.,2.));
      vec3 aggregate=texture2D(grit,vMapUv*5.83).rgb;
      diffuseColor.rgb*=(.56+wear*2.66)*(.65+aggregate*2.25)*(.99-.18*rubber);
    `)
  }
  const markings=solid(0xede9d4,.75,0,m.grit)
  markings.color.multiplyScalar(2.55)
  const grass=solid(0x939967,.96,0,m.grass)
  const sidewall=solid(0x9e998f,.84,0,m.wall)
  const field=new T.Mesh(new T.PlaneGeometry(2900,2900),grass)
  field.rotateX(-PI/2);field.position.set(0,-.15,-480)
  const turf=m.grass.clone();turf.repeat.setScalar(415);turf.needsUpdate=true;grass.map=turf
  field.receiveShadow=true;scene.add(field)
  // Sea extends from the breakwater past the last camera.
  const sea=solid(0x254750,.29,.31)
  const reflection=new T.WebGLRenderTarget(1152,648,{type:T.HalfFloatType})
  const mirror=new T.PerspectiveCamera()
  const projection=new T.Matrix4()
  const phase={value:0}
  const plane=new T.Plane(new T.Vector3(0,1,0),.074)
  // Reflect a separate view in the mean water plane, then refract the
  // lookup at two wind scales. The sky still contributes away from shore.
  sea.onBeforeCompile=shader=>{
    shader.uniforms.harbour={value:reflection.texture}
    shader.uniforms.reflectedVP={value:projection}
    shader.uniforms.phase=phase
    shader.vertexShader='uniform mat4 reflectedVP; varying vec4 portUV; varying vec2 waterXY;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 shore=modelMatrix*vec4(transformed,1.);
      portUV=reflectedVP*shore;waterXY=shore.xz;
    `)
    shader.fragmentShader='uniform sampler2D harbour; uniform float phase; varying vec4 portUV; varying vec2 waterXY;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 swell=waterXY*vec2(.071,.24);
      vec2 wake=texture2D(normalMap,swell+vec2(phase*.043,0.)).rg-.5;
      wake+=.34*(texture2D(normalMap,swell*2.94-vec2(0.,phase*.069)).rg-.5);
      vec2 port=portUV.xy/portUV.w*.5+.5+wake*vec2(.026,.081);
      vec3 light=texture2D(harbour,clamp(port,.002,.998)).rgb;
      float fresnel=.061+.78*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      outgoingLight=mix(outgoingLight*vec3(.68,.85,.97),min(light,vec3(4.)),fresnel);
      #include <opaque_fragment>
    `)
  }
  sea.normalMap=m.normal.clone();sea.normalMap.repeat.set(98,365);sea.normalMap.needsUpdate=true
  sea.normalScale.setScalar(.64)
  const water=new T.Mesh(new T.PlaneGeometry(930,1800),sea)
  water.rotation.x=-PI/2;water.position.copy(road(960,-480,-.076));water.position.z-=900
  scene.add(water)
  function reflect(renderer:T.WebGLRenderer,eye:T.PerspectiveCamera){
    mirror.copy(eye)
    const flip=(v:T.Vector3)=>{v.y=-.152-v.y;return v}
    const aim=flip(eye.getWorldDirection(new T.Vector3()).add(eye.position))
    flip(mirror.position)
    mirror.up.set(0,1,0).applyQuaternion(eye.quaternion)
    mirror.up.y*=-1
    mirror.lookAt(aim)
    mirror.updateMatrixWorld()
    projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    const old=renderer.getRenderTarget(),clip=renderer.clippingPlanes
    renderer.clippingPlanes=[plane]
    water.visible=false;field.visible=false
    renderer.setRenderTarget(reflection)
    renderer.render(scene,mirror)
    renderer.setRenderTarget(old)
    renderer.clippingPlanes=clip
    water.visible=true;field.visible=true
  }
  function strip(mat:T.Material,left:number,right:number,y:number,k:number,start=-140,end=1580){
    const pos:number[]=[],uv:number[]=[],idx:number[]=[]
    let j=0
    for(let i=start;i<=end;i+=.5){
      for(const x of [left,right]){
        const p=road(i,x,y);pos.push(p.x,p.y,p.z)
        uv.push(x/k,i/k)
      }
      if(j)idx.push(j-2,j-1,j,j,j-1,j+1)
      j+=2
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(idx);geo.computeVertexNormals()
    const obj=new T.Mesh(geo,mat);obj.receiveShadow=true;scene.add(obj)
  }
  strip(blacktop,-7.55,7.55,0,4.84)
  const white=solid(0xe7dfce),steel=solid(0x626565,.38,.53)
  const box=new T.BoxGeometry()
  const bars=batch(scene,box,steel),paint=batch(scene,box,white,false),walls=batch(scene,box,sidewall)
  const rails=batch(scene,box,solid(0x8e9192,.41,.48))
  const fasteners=batch(scene,new T.SphereGeometry(.5,6,4),steel,false)
  const net=label(128,128,g=>{
    g.strokeStyle='#282c33cb';g.lineWidth=2.6
    for(let a=-128;a<=128;a+=32){
      g.beginPath();g.moveTo(a,0);g.lineTo(a+128,128);g.moveTo(a+128,0);g.lineTo(a,128);g.stroke()
    }
  })
  net.wrapS=net.wrapT=T.RepeatWrapping;net.repeat.set(5,3)
  const fence=batch(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:net,transparent:true,depthWrite:false,side:T.DoubleSide}),false)
  function set(b:typeof bars,s:number,x:number,y:number,w:number,h:number,d:number,c=0xffffff,r=0,pitch=0,roll=0) {
    const at=road(s,x,y)
    b.add(at.x,at.y,at.z,w,h,d,c,yaw(s)+r,pitch,roll)
  }
  // Dark seams, tie-downs, paint, drainage and tangent changes give the
  // camera a metre scale. Flag the two apexes with alternating kerbstones.
  const shadow=label(32,64,g=>{
    const v=g.createLinearGradient(0,0,32,0)
    v.addColorStop(0,'#00000000');v.addColorStop(1,'#020610bf')
    g.fillStyle=v;g.fillRect(0,0,32,64)
  })
  const occlusion=batch(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}),false)
  for(const side of [-1,1]){
    strip(deck,side>0?7:-18,side>0?18:-7,0,4,-100,516)
    strip(deck,side>0?7:-15,side>0?15:-7,0,4,975)
    strip(markings,side*5.91-.074,side*5.91+.074,.003,2.13)
    strip(markings,side*6.14-.026,side*6.14+.026,.0035,2.13)
    for(let s=-80;s<1560;s+=4){
      const park=s>=520&&s<976
      const factor=1+side*7*(yaw(s+2)-yaw(s-2))/4
      if(!park){
        set(walls,s,side*7.16,.516,.45,1.032,3.982*factor,random()>.32?0xffffff:0xe6e6e6)
        set(bars,s+2,side*7.16,.48,.412,.956,.044,0x474444)
        if(s!==224||side<0)set(bars,s,side*7.18,2.13,.074,3.17,.093)
        set(bars,s,side*6.98,3.94,.064,.695,.071,0xffffff,0,0,side*.61)
        if((s!==220&&s!==224)||side<0)set(fence,s+2,side*7.18,2.37,4,2.67,1,0xffffff,PI/2)
        if(s%20===0)set(paint,s,side*6.918,.72,.026,.136,.32,0xff9828)
      }else{
        set(bars,s,side*7.29,.53,.17,1.24,.19)
        if(side===1 && s>=540 && s<=744){
          set(bars,s,side*7.32,2.01,.086,3.92,.076,0xb8b9b8)
          set(fence,s+2,side*7.32,2.51,4.04*factor,2.91,1,0xffffff,PI/2)
        }
        for(const row of [.257,.548,.842]){
          set(fasteners,s,side*6.987,row,.096,.067,.079,0x575857)
          set(fasteners,s-.26,side*6.987,row,.096,.067,.079,0x575857)
        }
        for(let j=0;j<3;j++){
          set(rails,s,side*7.08,.245+j*.3,.16,.26,4.046*factor)
          set(rails,s,side*6.959,.3+j*.3,.092,.055,4.044*factor)
        }
      }
      set(occlusion,s,side*6.43,.009,1.21,4.021*factor,1,0xffffff,side<0?PI:0,-PI/2)
      if(s<480&&s%12===0)set(paint,s,side*2.97,.002,.103,.002,3.4,0xc0b9a7)
    }
    for(let i=0;i<80;i++){
      const s=(side===-1?568:813)+i*.67
      set(paint,s,side*6.364,.032,1.06,.056,.657*(1+side*6*(yaw(s+1)-yaw(s-1))*.5),i%4<2?0xc32a18:0xf1ece0)
    }
  }
  fasteners.commit()
  // Roadside grasses in the tree shade. Batch the bent blades by length.
  const verge=batch(scene,new T.ConeGeometry(.5,1,3,1),solid(0x948455),false)
  for(let i=0;i<4400;i++){
    const s=527+random()*433,x=(random()>.56?1:-1)*(7.7+random()**2*5.4)
    const h=.16+.59*random()**1.77
    const col=random()<.46?0x97a160:0xf0e8ae
    for(let j=0;j<6;j++)set(verge,s+random()*.155,x+random()*.17,h*.45-.13,.052,h*(.61+random()*.45),.058,col,random()*6.2,.18,random()*.82-.47)
  }
  verge.commit()
  for(let s=6;s<48;s+=6){
    const x=s%12===0?2.55:-2.55
    for(const side of [-1,1])set(paint,s,x+side*1.33,.004,.094,.004,1.38)
    set(paint,s+.69,x,.004,2.7,.004,.105)
  }
  // Rubber picked up on the outside of each turn, broken drag marks.
  const rubber=batch(scene,new T.DodecahedronGeometry(.5,0),solid(0x25242a,.92),false)
  for(const [station,side,len] of [[491,1,54],[550,1,112],[773,-1,171],[965,-1,53]]){
    for(let i=0;i<len*6;i++){
      const radius=.009+.046*random()**2
      const x=side*(4.18+2.55*Math.sqrt(random()))
      set(rubber,station+random()*len,x,.005,radius,radius*.48,radius*(random()+1),0xffffff,PI*random())
    }
  }
  rubber.commit()
  const scuff=label(512,1024,g=>{
    for(let i=0;i<1300;i++){
      const x=random()*512,y=random()*1000
      g.fillStyle='rgba(9,8,12,'+(.07*random())+')'
      g.fillRect(x,y,1+random()*10,8+random()*128)
    }
  })
  scuff.wrapS=scuff.wrapT=T.RepeatWrapping
  const marks=batch(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:scuff,opacity:.79,transparent:true,depthWrite:false}),false)
  for(const [start,span] of [[448,150],[552,118],[766,192],[974,43]]){
    for(let run=0;run<9;run++){
      const first=start+random()*span*.63,len=4+random()*.37*span
      const offset=random()*.69-.35
      for(let u=first;u<first+len;u+=2){
        const line=(z:number)=>4.5-9*Math.exp(-(((z-592)/37)**2))-8*Math.exp(-(((z-738)/49)**2))-8*Math.exp(-(((z-974)/57)**2))
        for(const side of [-1,1])set(marks,u,line(u)+offset+side*.82,.0045,.27,2.03,1,0xffffff,-Math.atan((line(u+1)-line(u-1))*.5),-PI/2)
      }
    }
  }
  marks.commit()
  for(let s=8;s<=1500;s+=27){
    for(const x of [-6.56,6.56]){
      set(bars,s,x,.003,.39,.004,.711,0x696969)
      for(let j=-5;j<=5;j++)set(paint,s+j*.061,x,.006,.34,.004,.028,0x27292d)
    }
  }
  const facade=await new T.TextureLoader().loadAsync('/assets/facade-021a.jpg')
  facade.colorSpace=T.SRGBColorSpace
  facade.wrapS=facade.wrapT=T.RepeatWrapping;facade.repeat.set(1,1.45)
  const backdrop=batch(scene,box,solid(0x92959b,.71,.26,facade))
  for(let i=0;i<31;i++){
    const h=11+random()**2*24
    const s=-112-random()*29
    const x=(i%31-15)*12
    if(Math.abs(x)<14)continue
    set(backdrop,s,x,h/2-.56,16+random()*21,h+1.12,17+random()*18,random()>.47?0x656774:0x858588)
  }
  // End the run-up in an offset junction, with shaded, stepped rooflines.
  for (const [s,x,h,w] of [[-167,6,46,31],[-142,-16,21,16],[-117,17,30,22],[-130,6,12,17]]){
    set(backdrop,s,x,h/2,w,h,18,0x788997)
    set(bars,s,x,h+.2,w+1,.41,19,0x5d6060)
    set(bars,s,x+1,h+1.55,w*.66,2.95,9,0x8a8884)
    for(let i=0;i<=h;i+=3.9)set(bars,s,x,i,w+.44,.32,18.37,0x7c776c)
  }
  backdrop.commit()
  const sign=(s:number,x:number,y:number,w:number,h:number,text:string,reverse=false)=>{
    const map=label(1024,192,g=>{
      g.fillStyle='#142129';g.fillRect(0,0,1024,192);g.fillStyle='#ed4421';g.fillRect(0,179,1024,13)
      g.fillStyle='#f7ebd3';g.font='italic 900 132px Arial';g.textAlign='center'
      g.fillText(text,512,144,950)
    })
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),solid(0xffffff,.63,0,map))
    panel.position.copy(road(s,x,y));panel.rotation.y=yaw(s)+(reverse?PI:0)
    scene.add(panel)
  }
  for (const [s,n] of [[431,'150'],[481,'100'],[531,'50']] as const){
    const a=road(s,6.79,2.49)
    const face=label(256,160,g=>{g.fillStyle='#eceae1';g.fillRect(0,0,256,160);g.fillStyle='#14181b';g.font='900 117px Arial';g.textAlign='center';g.fillText(n,128,128)})
    const p=new T.Mesh(new T.BoxGeometry(1.42,.89,.076),solid(0xffffff,.62,0,face))
    p.position.copy(a);scene.add(p)
  }
  for(const s of [57,1196]){
    for(const x of [-7.64,7.64]){
      set(bars,s,x,3.53,.34,7.06,.79)
      set(bars,s,x*.955,4.97,.26,1.94,.53,0xffffff,0,0,Math.sign(x)*.79)
    }
    set(bars,s,0,6.33,16.39,1.57,1.35)
    sign(s-.688,0,6.33,16.32,1.53,'A P E X     /     R A C I N G')
    sign(s+.688,0,6.33,16.32,1.53,'A P E X     /     R A C I N G',true)
    for(let j=0;j<2;j++)for(let i=0;i<44;i++)set(paint,s+j*.32,(i-21.5)*.314,.004,.314,.004,.32,(j+i)%2?0xeeeee3:0x14181a)
  }
  const lights:T.MeshBasicMaterial[]=[]
  for(let i=0;i<5;i++){
    const x=(i-2)*.892
    set(bars,56.81,x,4.59,.852,1.92,.41,0x1f2024)
    const mat=new T.MeshBasicMaterial();lights.push(mat)
    for(let j=0;j<2;j++){
      const bulb=new T.Mesh(new T.CylinderGeometry(.286,.306,.12,32),mat)
      bulb.position.copy(road(56.56,x,4.22+j*.704));bulb.rotation.x=PI/2;scene.add(bulb)
    }
  }
  for(let s=365;s<382;s+=2.7){
    set(bars,s,0,7,34,1.22,.59,0x262c31)
    set(walls,s,0,7.91,34,.62,2.72)
    for(const x of [-9.65,9.65]){
      set(bars,s,x,3.4,.68,6.8,.58)
      for(const dir of [-1,1])set(bars,s,x+dir*1.08,5.36,.46,3.57,.4,0xffffff,0,0,-dir*.72)
    }
  }
  for(let i=-8;i<=8;i+=2){
    for(const s of [364,383]){
      set(bars,s,i,10.4,.12,4.51,.35)
      set(bars,s,i+1,10.41,.143,4.89,.34,0xffffff,0,0,(i%4===0?1:-1)*.451)
      set(bars,s,0,12.53,22,.41,.53)
    }
  }
  // Fabric fixed to the mast, with the waves travelling to the free edge.
  const flags:Array<(t:number)=>void>=[]
  for (const [i,s] of [72,84,96,108,206,213,239,592,649,666,683,700,717,1137,1149,1161,1173,1185,1209,1221].entries()) {
    const x=s<250||s>1100?-9.52:10.49
    set(bars,s,x,3.11,.071,6.24,.071)
    const geo=new T.PlaneGeometry(1,1,18,8), p=geo.getAttribute('position')
    const ink=label(512,256,g=>{
      g.fillStyle=i%3===0?'#18202b':'#d14e1d';g.fillRect(0,0,512,256)
      g.fillStyle='#f6eed7';g.font='italic 900 113px Arial';g.textAlign='center'
      g.fillText('APEX',256,166)
      g.fillRect(0,231,512,5)
    })
    const mat=solid(0xffffff,.96,0,ink)
    mat.side=T.DoubleSide
    const flag=new T.Mesh(geo,mat)
    flag.position.copy(road(s,x,5.46))
    flag.rotation.y=yaw(s)+PI/2+.23
    flag.castShadow=true;flag.receiveShadow=true
    scene.add(flag)
    flags.push(t=>{
      for(let k=0;k<p.count;k++){
        const u=(k%19)/18,v=Math.floor(k/19)/8,phase=9*u-5.8*t+i*2.8+v*.76
        p.setXYZ(k,u*2.31,.58-1.147*v-.27*u+u*.119*cos(phase*.74),
          u*(.248*sin(phase)+.081*sin(phase*2.1+v*.64))+.45*u*sin(t*2+i*.45))
      }
      p.needsUpdate=true
      geo.computeVertexNormals()
    })
  }
  for(const b of [bars,paint,walls,rails,fence,occlusion])b.commit()
  function update(s:number,t:number){
    phase.value=t
    for(const wave of flags)wave(t)
    lights.forEach((l,i)=>l.color.setHex(t>.18+.48*i&&t<3.25?0xff0b04:0x130f0c).multiplyScalar(3.9))
    for(const obj of all){
      const d=Math.abs(s-obj.s)
      obj.near.visible=d<(obj.far?39:100)
      if(obj.far)obj.far.visible=d>=39&&d<167
    }
  }
  return {reflect,update}
}
