import * as T from 'three'
import { batch, label, pick, rng, solid, type SetMaps } from './crosscut-set'
import { streetLighting, paving, type Masonry } from './relay-alley'
import { chassisShadow } from './relay'
import { gardens } from './shanghai-park'

// A compressed perspective set, with a 3-D lattice in the distant gap.
// Heights of the platforms are expressed as fractions of the full spire.
function landmark(scene:T.Scene,street=false){
  const steel=batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial({fog:false}),false)
  const S=74, x0=street?-16.2:3.3, z0=-398
  const beam=(x:number,y:number,X:number,Y:number,w:number,z:number,color=0x987b6d)=>{
    steel.add(x0+(x+X)*S/2,(y+Y)*S/2,z0+z*S,w*S,Math.hypot(x-X,y-Y)*S,w*S,color,0,0,Math.atan2(x-X,Y-y))
  }
  const levels=[[0,.189,.053],[.055,.161,.048],[.115,.131,.044],[.175,.105,.041],[.26,.073,.036],
    [.353,.055,.035],[.434,.041,.032],[.552,.03,.028],[.694,.022,.022],[.838,.018,.018],[.882,.019,.018]]
  for(const side of [-1,1]){
    for(const depth of [-1,1]){
      for(let j=1;j<levels.length;j++){
        const [y,x,w]=levels[j-1], [Y,X,W]=levels[j], n=Math.ceil((Y-y)*41)
        for(let k=0;k<n;k++){
          const pos=(i:number,u:number)=>[side*T.MathUtils.lerp(x-w*u,X-W*u,i/n),y+(Y-y)*i/n]
          const [a,b]=pos(k,0), [c,d]=pos(k+1,0), [e]=pos(k,1), [f]=pos(k+1,1)
          const z=depth*.016
          beam(a,b,c,d,.006,z)
          beam(e,b,f,d,.005,z)
          beam(a,b,f,d,.0031,z)
          beam(e,b,c,d,.0023,z)
          beam(a,b,e,b,.0029,z)
        }
      }
    }
    for(let k=0;k<15;k++){
      const a=k*Math.PI/30,b=a+Math.PI/30,x=side*.136*Math.sin(a),y=.016+.138*Math.cos(a)
      beam(x,y,side*.136*Math.sin(b),.016+.138*Math.cos(b),.0065,0)
      if(y>.084)beam(x,y,x,.175,.002,0)
    }
  }
  for(const [y,w,h] of [[.18,.228,.017],[.193,.213,.005],[.354,.125,.016],[.37,.114,.011],[.858,.047,.014],[.89,.041,.019],[.92,.016,.046],[.962,.006,.084]]){
    steel.add(x0,S*y,z0,w*S,h*S,w*S,0x927567)
  }
  steel.commit()
}

function banister(){
  const map=label(1024,256,g=>{
    g.fillStyle=g.strokeStyle='#211d1b'
    for(const y of [0,13,49,206,240,250])g.fillRect(0,y,1024,y===0?10:5)
    for(let i=0;i<16;i++){
      const x=i*64
      g.fillRect(x,0,5,256)
      g.lineWidth=4
      for(const y of [31,226]){
        g.beginPath(); g.arc(x+33,y,16,0,Math.PI*2); g.stroke()
      }
      for(const side of [-1,1]){
        g.beginPath()
        g.moveTo(x+32,52)
        g.bezierCurveTo(x+side*83+32,108,x-side*50+32,155,x+32,206)
        g.stroke()
      }
      g.fillRect(x+27,120,11,16)
    }
  })
  return new T.MeshStandardMaterial({map,alphaTest:.35,side:T.DoubleSide,metalness:.47,roughness:.46})
}

function casement(warm:boolean,curtain:boolean){
  const map=label(384,640,g=>{
    const tint=g.createLinearGradient(0,0,72,640)
    tint.addColorStop(0,warm?'#39261e':'#101820')
    tint.addColorStop(.41,warm?'#bb7945':'#344151')
    tint.addColorStop(.46,warm?'#c58354':'#465369')
    tint.addColorStop(1,warm?'#4d3426':'#1d2129')
    g.fillStyle=tint; g.fillRect(0,0,384,640)
    if(curtain)for(const side of [0,1]){
      for(let i=0;i<94;i++){
        g.fillStyle='rgba(220,195,160,'+(.23+.16*Math.sin(.29*i))+')'
        g.fillRect(side?383-i:i,0,1,640)
      }
    }
    g.fillStyle='#121419'
    for(let j=0;j<4;j++)g.fillRect(0,10+j*203,384,17)
    g.fillRect(177,0,30,640)
    g.fillStyle='#afa493'
    for(const i of [6,184,370])g.fillRect(i,0,12,640)
    for(let j=0;j<4;j++)g.fillRect(0,11+j*203,384,8)
    g.lineWidth=17; g.strokeStyle='#242426'; g.strokeRect(0,0,384,640)
  })
  return new T.MeshStandardMaterial({map,roughness:.24,metalness:.24,emissiveMap:map,
    emissive:0xffffff,emissiveIntensity:warm?1.46:.043})
}

const tenants=[
  ['LE PASSAGE','#571514'],['MAISON ROSE','#213335'],['ÉDITIONS','#162d42'],
  ['L’ATELIER','#28241c'],['BRASSERIE','#742516'],['FLEURS','#2a4334']
] as const
function boutique(index:number,streetCut=false){
  const [name,wood]=tenants[index]
  const rnd=rng(659+index)
  const map=label(1536,640,g=>{
    g.fillStyle=wood; g.fillRect(0,0,1536,640)
    g.strokeStyle='#b69964'; g.lineWidth=3
    g.strokeRect(21,9,1494,104)
    g.fillStyle='#ffe7ad'; g.textAlign='center'; g.font='600 72px "Times New Roman",serif'
    if(streetCut&&index===5){
      // The fast pan crosses this florist at a shallow angle. A single
      // gilded rosette survives the shutter better than narrow lettering.
      g.save()
      g.translate(768,61)
      for(let k=0;k<8;k++){
        g.rotate(Math.PI/4)
        g.beginPath();g.ellipse(0,-24,7,15,0,0,Math.PI*2);g.fill()
      }
      g.fillRect(-390,-2,317,4);g.fillRect(73,-2,317,4)
      g.restore()
    }else g.fillText(Array.from(name).join(' '),768,86,1320)
    for(let j=0;j<5;j++){
      const x=42+j*294
      if((j===2&&index%2===1)||(j===4&&index===0)){
        g.fillStyle='#181d1c';g.fillRect(x,142,276,492)
        g.lineWidth=11;g.strokeStyle='#594839';g.strokeRect(x+18,150,240,470)
        g.fillStyle='#805737';g.fillRect(x+42,180,192,276)
        g.fillStyle='#141414';g.fillRect(x+135,180,9,282)
        g.fillStyle='#caa366';g.fillRect(x+39,363,11,106)
        g.lineWidth=2; g.strokeStyle='#b69964'
        continue
      }
      const lit=g.createLinearGradient(x,108,x,572)
      lit.addColorStop(0,'#181819'); lit.addColorStop(.55,index%2?'#442c19':'#8c4c1d')
      lit.addColorStop(1,'#131819')
      g.fillStyle=lit; g.fillRect(x,141,276,413)
      for(let r=0;r<3;r++){
        const y=390+r*57
        g.fillStyle='#1b120c'; g.fillRect(x,y,276,8)
        for(let k=0;k<17;k++){
          const h=9+28*rnd()
          g.fillStyle=pick(rnd,['#1b1715','#21271c','#753619','#cf9455','#a88b6d'])
          g.fillRect(x+4+16*k,y-h,11,h)
          g.fillRect(x+7+16*k,y-h-8,5,10)
        }
      }
      const grad=g.createRadialGradient(x+141,255,9,x+141,255,115)
      grad.addColorStop(0,'#ffefbf'); grad.addColorStop(.19,'#ffba55a6'); grad.addColorStop(1,'#ff9d3000')
      g.fillStyle=grad; g.fillRect(x,146,276,220)
      g.fillStyle='#17110f'; g.fillRect(x+138,158,5,85);g.fillRect(x+107,239,67,11)
      if(index===2||index===5||j===0){
        g.fillStyle=index===2?'#141414bf':'#373b31c4'; g.fillRect(x,141,276,410)
        for(let row=0;row<13;row++){
          g.fillStyle='#bfb7a752'; g.fillRect(x,146+row*21,276,4)
        }
      }
      g.fillStyle='#dde7ff15'
      g.beginPath(); g.moveTo(x,381);g.lineTo(x+276,152);g.lineTo(x+276,365);g.lineTo(x,500);g.fill()
      g.fillStyle=wood;g.fillRect(x,198,276,13); g.fillRect(x+132,144,13,413)
      g.lineWidth=2;g.strokeRect(x-4,137,284,421); g.strokeRect(x,574,276,49)
    }
  })
  return new T.MeshStandardMaterial({map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.72,roughness:.37})
}

function parking(scene:T.Scene,models:T.Group[]){
  const colors=[0x3a474e,0x172431,0x767168,0x3a2024,0xadb6b7,0x304044,0x25242a]
  // Keep the centre lane and all three pedestrian crossings clear.
  const layout=[[-1,6],[1,18],[-1,26],[1,45],[-1,49],[1,60],[-1,78],[1,90],[-1,106],[1,123],[-1,131],[-1,156],[-1,173]]
  for(const [i,[side,s]] of layout.entries()){
    const hatch=(i*7%5)<3
    const car=models[hatch?0:1].clone()
    car.position.set(side*(3.58+.10*Math.cos(s)),.009,-s)
    car.rotation.y=(side<0?Math.PI:0)+.035*Math.sin(s)
    car.traverse(obj=>{
      if(!(obj instanceof T.Mesh))return
      const mat=obj.material as T.MeshStandardMaterial
      if(mat.name==='LED'||mat.name==='Lens'||mat.name==='Reflector'){
        obj.material=mat.clone()
        obj.material.emissiveIntensity=0
        obj.material.color.multiplyScalar(.39)
      }else if(mat.name==='paint'){
        obj.material=mat.clone()
        obj.material.color.setHex(colors[i%colors.length])
        obj.material.roughness=.29
      }
      obj.castShadow=!mat.transparent
      obj.receiveShadow=true
    })
    chassisShadow(car).scale.set(.95,.92,1)
    const id=label(256,64,g=>{
      g.fillStyle='#1e2125'; g.fillRect(0,0,256,64)
      g.fillStyle='#e6e5df'; g.fillRect(4,4,248,56)
      g.fillStyle='#1a3d87'; g.fillRect(4,4,18,56); g.fillRect(234,4,18,56)
      g.fillStyle='#161615';g.textAlign='center';g.font='bold 39px sans-serif'
      g.fillText(['RN','MA','CP','TR'][i%4]+'-'+(183+56*i)+'-'+['AT','PO','GT'][i%3],128,46,202)
    })
    const backing=new T.Mesh(new T.BoxGeometry(.51,.128,.064),solid(0x202022))
    const plate=new T.Mesh(new T.PlaneGeometry(.51,.128),solid(0xffffff,.43,.16,id))
    plate.position.z=.033
    backing.add(plate)
    backing.rotation.y=side>0?0:Math.PI
    backing.position.set(0,side>0?.441:.412,side>0?(hatch?2.054:2.17):hatch?-2.057:-2.108)
    car.add(backing)
    scene.add(car)
  }
}

export async function riveGauche(scene:T.Scene,renderer:T.WebGLRenderer,maps:SetMaps,stone:Masonry,models:T.Group[]){
  const streetCut=scene.userData.impulseStreet===true
  const rnd=rng(302052)
  const lighting=streetLighting()
  const grove=gardens(await new T.ImageLoader().loadAsync('/assets/Shanghai-park.webp'))
  const trees=grove.trees.map(geo=>batch(scene,geo,grove.material))
  const loader=new T.TextureLoader()
  const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor_gl','rough'].map(async kind=>{
    const t=await loader.loadAsync('/assets/large_sandstone_blocks_'+kind+'_1k.jpg')
    t.anisotropy=8
    t.colorSpace=kind==='diff'?T.SRGBColorSpace:T.NoColorSpace
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.repeat.set(4.5,5.3)
    return t
  }))
  const stonework=new T.MeshStandardMaterial({map,normalMap,roughnessMap,normalScale:new T.Vector2(.45,.45),roughness:.93})
  // The scanned stone is a dark quay wall. Lift the albedo and mix in pale
  // dressing while preserving the discoloured joints in the normal map.
  stonework.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb=.38*vColor.rgb+1.09*diffuseColor.rgb;')
  }
  const box=new T.BoxGeometry(),plane=new T.PlaneGeometry()
  const wall=batch(scene,box,stonework)
  const lime=batch(scene,box,solid(0xffffff,.84,.015,maps.wall))
  const trim=batch(scene,box,solid(0xffffff,.74,.025))
  const shutter=batch(scene,box,solid(0xffffff,.77,.12,label(64,512,g=>{
    g.fillStyle='#d4d4d4';g.fillRect(0,0,64,512)
    for(let j=1;j<38;j++){
      g.fillStyle='#555';g.fillRect(3,j*13,58,3)
      g.fillStyle='#fff';g.fillRect(3,j*13+3,58,2)
    }
  })))
  const zinc=batch(scene,box,solid(0xffffff,.51,.36))
  const rod=batch(scene,new T.CylinderGeometry(.5,.5,1,12),solid(0xffffff,.42,.49))
  const lit=batch(scene,new T.SphereGeometry(.5,12,9),new T.MeshBasicMaterial({color:new T.Color(4.8,2.92,1.24)}),false)
  const rail=batch(scene,plane,banister(),false)
  const plaque=batch(scene,plane,solid(0xffffff,.4,.13,label(512,304,g=>{
    g.fillStyle='#0d4736'; g.fillRect(0,0,512,304)
    g.fillStyle='#152c55'; g.fillRect(12,12,488,280)
    g.strokeStyle='#e5ede7';g.lineWidth=6;g.strokeRect(15,15,482,274)
    g.fillStyle='#f3eee1';g.textAlign='center';g.font='bold 41px Georgia,serif'
    g.fillText('7ᵉ ARRᵀ',256,76)
    g.font='bold 56px sans-serif';g.fillText('RUE',256,153)
    g.fillText('SAINT-DOMINIQUE',256,238,449)
  })),false)
  const tyre=batch(scene,new T.TorusGeometry(.332,.019,7,36),solid(0x232120,.72))
  const spokes=batch(scene,new T.TorusGeometry(.306,.011,7,36),solid(0xb7b4a6,.3,.51))
  const glass=[0,1,2,3].map(i=>batch(scene,plane,casement(i>=2,i%2===0),false))
  const shops=tenants.map((_,i)=>batch(scene,plane,boutique(i,streetCut),false))
  // Side streets extend under the cobbles. A solid slab here capped the
  // reflected camera from above, so it could only see the underside of asphalt.
  const tar=batch(scene,plane,solid(0xffffff,.83,0,maps.grit),false)
  const leaves=batch(scene,new T.IcosahedronGeometry(.5,1),solid(0xffffff,.78,0,maps.grass))
  const awning=label(512,128,g=>{
    for(let i=0;i<16;i++){
      g.fillStyle=i%2?'#ffe5b5':'#932323'; g.fillRect(32*i,0,32,128)
    }
  })
  const cloth=batch(scene,box,solid(0xffffff,.96,0,awning))
  const iron=0x292725,linen=0xc8b9a2
  const mirror=paving(scene,renderer,stone,lighting)
  // Paint each crossing into the stone rather than covering its contact
  // shadows and reflections with a separate strip of geometry.
  const junctions=[2,6,9]
  const road=scene.getObjectByName('road') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const mat=road.material, base=mat.onBeforeCompile, key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'-crosswalks'
  mat.onBeforeCompile=(shader,gl)=>{
    base.call(mat,shader,gl)
    shader.uniforms.crossings={value:junctions.map(j=>j*19+11.2+1.8+1.14*1.5)}
    shader.fragmentShader='uniform vec3 crossings;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 delta=abs(streetPoint.z+crossings);
      float d=min(delta.x,min(delta.y,delta.z));
      float stripe=min(abs(d-.57),abs(d-1.71));
      float blur=clamp(fwidth(streetPoint.z)*.57,.01,.32);
      float paint=(1.-smoothstep(.23-blur,.23+blur,stripe))*(1.-smoothstep(4.36,4.4,abs(streetPoint.x)));
      float wear=smoothstep(.018,.114,diffuseColor.g);
      diffuseColor.rgb+=vec3(.44,.409,.339)*paint*(.24+.73*wear);
    `)
  }
  tar.add(0,-.013,-65,78,620,1,0x655d58,0,-Math.PI/2)
  // A pair of return streets and a distant row of rooftops close the
  // reverse angle. None of the long lenses should look off the road mesh.
  for(const dir of [1,-1]){
    for(let k=-3;k<=3;k++){
      const x=k*10.1,z=dir*(dir===1?67:259)+rnd()*4.41,h=(dir===1?12:6)+rnd()*(dir===1?15:4)
      const colour=pick(rnd,[0xcdbca7,0xb8afa1,0xaaa298,0xb4a899])
      wall.add(x,h/2,z,10.08,h,12,colour)
      zinc.add(x,h+.75,z,10.08,1.85,11.4,0x454958)
      for(let f=1;f<h/3;f++){
        trim.add(x,3*f-.89,z-dir*6.07,10.1,.18,.46,colour)
        for(let k=-1;k<=1;k++)glass[f===1?2:0].add(x+3*k,3*f+.61,z-dir*6.03,1.51,2.36,1,0xffffff,dir===1?Math.PI:0)
      }
      for(const dx of [-3,3])lime.add(x+dx,h+2.42,z,1.11,1.94,.76,0x7a493c)
    }
    for(let k=0;k<22;k++){
      const h=dir===1?7+rnd()*11:3+rnd()*4
      trees[k%3].add((rnd()-.5)*85,h/2,dir*(dir===1?49:236)+rnd()*7.8,h*.89,h,h,0xbc995f,rnd()*6.28)
    }
  }
  for(const side of [-1,1]){
    const yaw=-side*Math.PI/2
    for(let j=-3;j<13;j++){
      const street=junctions.includes(j)||(streetCut&&(j===-1||j===4&&side>0))
      const edge=-j*19, width=street?11.2:18.98,z=edge-width/2
      const court=streetCut&&((j===1||j===8||j===-2)&&side<0||(j===5||j===0)&&side>0)
      const arcade=streetCut&&side<0&&(j===3||j===4)
      const x=7.49+rnd()*.9+(court?5.9:arcade?2.25:streetCut&&j%3===0?1.45:0)
      const shade=pick(rnd,[0x94a69d,0xb6b4a5,0x7f8987,0xe3cfac,0x52514d,0x5c756f])
      const withShutters=rnd()>.33
      const floors=court?3:arcade?4:streetCut&&j%4===2?6:rnd()>.29?5:4
      const rise=3.16+.18*rnd(),h=3.87+floors*rise
      const tint=pick(rnd,[0xe6d3bb,0xffefde,0xe3ddcd,0xdac0a7,0xeae1cf,0xe5d7c0])
      wall.add(side*(x+5.9),h/2,z,11.8,h,width,tint)
      if(streetCut){
        lime.add(side*(x+8)/2,.074,z,x-7.64,.15,width,0x837c70)
        // Return the windows around the corner instead of ending at a blank wall.
        for(const end of [-1,1]){
          const face=z+end*(width/2+.023)
          for(let column=0;column<4;column++){
            const X=side*(x+1.58+column*2.76)
            for(let f=0;f<floors;f++){
              glass[(column+f)%4].add(X,5.84+rise*f,face,1.36,2.24,1,0xffffff,end>0?0:Math.PI)
              trim.add(X,4.64+rise*f,face,1.69,.13,.38,linen)
            }
            trim.add(X,1.87,face,1.6,3.21,.13,0x302f2e)
          }
        }
      }
      if(court){
        // A planted courtyard interrupts the shopfronts. Leave a path to the entrance.
        for(const end of [-1,1]){
          const p=z+5.83*end
          lime.add(side*8.74,.39,p,3.55,.5,6.28,0x817969)
          leaves.add(side*8.74,.94,p,3.23,.97,6.13,0x384833)
          for(const d of [-1.68,1.68]){
            const ht=7.8+1.5*Math.sin(p+d)
            trees[d<0?0:2].add(side*8.7,.4+ht/2,p+d,5.5,ht,4.9,0xc9b687,d)
          }
          for(let n=-10;n<=10;n++)rod.add(side*6.94,.92,p+n*.313,.045,1.06,.045,iron)
          zinc.add(side*6.94,1.35,p,.08,.069,6.46,iron)
          for(const k of [-1,1])lime.add(side*6.94,.88,p+k*3.26,.4,1.55,.4,linen)
        }
      }
      if(street){
        wall.add(side*29,8,z-6,14,16,43,0xb7ada2)
        if(!streetCut)for(let k=0;k<4;k++){
          // Opposing faces at the corner, beyond the pedestrian crossing.
          trim.add(side*(x+1.9+k*2.45),1.86,edge-width-.04,1.75,2.95,.1,0x42413e)
          for(let f=0;f<floors;f++){
            const p=side*(x+1.9+k*2.45), y=5.66+rise*f
            glass[(k+f)%3].add(p,y,edge-width-.067,1.29,2.19,1,0xffffff,Math.PI)
            trim.add(p,y-1.17,edge-width-.15,1.67,.12,.4,linen)
          }
        }
        plaque.add(side*(x-.59),3.33,edge-width+.68,1.11,.66,1,0xffffff,yaw)
        plaque.add(side*(x+.65),3.31,edge-width-.19,1.11,.66,1,0xffffff,Math.PI)
      }
      // Projecting, stepped sills and drip edges cast actual shadows.
      for(const y of [.4,3.85,3.99,h-.32,h,h+.19]){
        trim.add(side*(x-.138),y,z,.39,.146,width,tint)
        zinc.add(side*(x-.22),y-.108,z,.22,.057,width,0x726359)
      }
      for(const end of [-1,1]){
        const Z=z+end*(width*.5-.24)
        lime.add(side*(x-.09),h/2,Z,.24,h,.51,tint)
        rod.add(side*(x-.28),h*.5,Z+.21*end,.128,h,.128,0x53483e)
      }
      const bays=street?4:streetCut?(court?5:j%2===0?6:7):6
      const slate=pick(rnd,[0x505860,0x484c50,0x414649,0x5b6266])
      zinc.add(side*(x+.68),h+1.52,z,.27,3.6,width,slate,0,0,-side*.448)
      zinc.add(side*(x+6.7),h+3.13,z,10.8,.45,width,slate)
      for(let k=0;k<bays;k++){
        const pz=z+((k+.5)/bays-.5)*width
        if(k%2){
          trim.add(side*(x+.51),h+1.51,pz,1.08,2.09,1.37,tint)
          glass[0].add(side*(x-.04),h+1.51,pz,1.04,1.62,1,0xffffff,yaw)
          zinc.add(side*(x+.55),h+2.63,pz,1.56,.19,1.58,slate)
        }else{
          lime.add(side*(x+1.97),h+3.33,pz,.85,2.17,1.04,tint)
          for(const q of [-.27,0,.27])rod.add(side*(x+1.97),h+4.64,pz+q,.186,.51,.186,0x86442a)
        }
      }
      for(let i=0;i<floors;i++){
        const y=4.14+i*rise, balcony=streetCut?(i===floors-1||i===1&&j%3!==0):i===1||i===floors-1
        if(balcony){
          lime.add(side*(x-.43),y,z,1.02,.24,width,tint)
          trim.add(side*(x-.4),y-.18,z,.96,.13,width,linen)
          zinc.add(side*(x-.89),y+1.07,z,.092,.064,width,iron)
          for(let m=0;m<bays;m++){
            rail.add(side*(x-.89),y+.58,z+((m+.5)/bays-.5)*width,width/bays,.965,1,0xffffff,yaw)
          }
        }
        for(let k=0;k<bays;k++){
          const pz=z+((k+.5)/bays-.5)*width, hh=balcony?2.49:2.18, py=y+.17+(balcony?0:.31)
          const win=rnd()<.119?2:0
          trim.add(side*(x-.036),py+hh/2,pz,.1,hh+.11,1.47,0x37312f)
          if(withShutters){
            for(const q of [-1,1])shutter.add(side*(x-.121),py+hh/2,pz+q*1.12,.096,hh,.538,shade)
          }
          glass[win+(rnd()>.4?1:0)].add(side*(x-.101),py+hh/2,pz,1.338,hh,1,0xffffff,yaw)
          for(const q of [-1,1])lime.add(side*(x-.13),py+hh/2,pz+q*.777,.28,hh+.27,.137,0xdaccbb)
          lime.add(side*(x-.18),py+hh+.145,pz,.38,.172,1.916,0xe2d6c6)
          lime.add(side*(x-.249),py+hh+.19,pz,.34,.28,.254,tint)
          trim.add(side*(x-.188),py-.084,pz,.43,.123,1.871,linen)
          if(!balcony){
            rail.add(side*(x-.349),py+.328,pz,1.61,.66,1,0xffffff,yaw)
            zinc.add(side*(x-.349),py+.665,pz,.07,.049,1.64,iron)
          }else{
            trim.add(side*(x-.34),y-.39,pz,.71,.393,.309,tint,0,0,side*.41)
            if(rnd()>.73){
              trim.add(side*(x-.72),y+.26,pz,.276,.21,.95,0x8b4830)
              for(let r=0;r<4;r++)leaves.add(side*(x-.72),y+.42,pz-.38+.25*r,.34,.25+rnd()*.21,.38,0x7b924d)
            }
          }
        }
      }
      if(arcade){
        // A single deep colonnade faces the camera during the side pass.
        trim.add(side*(x-.27),1.99,z,.59,3.68,width,0x262927)
        zinc.add(side*(x-1.69),3.5,z,3.4,.18,width,0x334440)
        zinc.add(side*(x-3.37),3.31,z,.15,.32,width,0x1e332e)
        for(let k=0;k<5;k++){
          const p=edge-(k+.5)*width/5
          for(const d of [-1,0,1]){
            glass[k%3].add(side*(x-.62),1.78,p+d,1.02,2.98,1,0xffffff,yaw)
            zinc.add(side*(x-.68),1.78,p+d+.49,.11,3.14,.069,iron)
          }
          lit.add(side*(x-2.11),3.12,p,.32,.37,.32)
          lighting.pool(side*6.8,p,3.4,2.9,.79,0xffb46b)
          rod.add(side*(x-3.14),1.8,p+1.83,.154,3.42,.154,0x293932)
          rod.add(side*(x-3.14),.56,p+1.83,.37,.91,.37,iron)
          for(const q of [-1,1])zinc.add(side*(x-3.14),2.94,p+1.83+q*.49,.1,1.36,.08,iron,0,q*.82)
        }
        continue
      }
      const parts=street?2:streetCut&&j%2===0?2:3
      for(let k=0;k<parts;k++){
        const pz=z+((k+.5)/parts-.5)*width, w=width/parts-.42
        const idx=streetCut?Math.abs(j*7+k*3+side+8)%6:Math.floor(rnd()*6)
        const wood=new T.Color(tenants[idx][1]).getHex()
        if((j+k*2+side+10)%4===0||rnd()<.134||court&&k===1){
          const door=pick(rnd,[0x304342,0x292825,0x3a2722,0x203237,0x714938])
          lime.add(side*(x-.094),1.91,pz,.36,3.81,w+.39,0xd8cbbb)
          trim.add(side*(x-.325),1.81,pz,.178,3.35,2.78,door)
          for(const q of [-1,1]){
            for(let row=0;row<3;row++){
              trim.add(side*(x-.428),.76+row*.84,pz+q*.617,.112,.74,1.12,door)
              for(const offset of [-.29,.29])
                zinc.add(side*(x-.491),.76+row*.84+offset,pz+q*.617,.075,.036,.946,0x826c47)
            }
            lime.add(side*(x-.28),1.82,pz+q*1.59,.52,3.41,.37,0xc1ae93)
            glass[1].add(side*(x-.433),3.072,pz+q*.63,1.23,.579,1,0xffffff,yaw)
            rod.add(side*(x-.542),1.35,pz+q*.16,.049,.38,.049,0xab8b59)
          }
          lime.add(side*(x-.55),.192,pz,.72,.15,3.084,0x8b8071)
          continue
        }
        shops[idx].add(side*(x-.24),1.984,pz,w,3.445,1,0xffffff,yaw)
        for(const q of [-1,1]){
          trim.add(side*(x-.15),1.985,pz+q*w/2,.386,3.53,.215,wood)
          zinc.add(side*(x-.24),.314,pz+q*w/2,.36,.37,.33,iron)
        }
        lighting.pool(side*6.13,pz,3.8,w*.58,.92,0xffb367)
        if(streetCut?(!court&&(idx===1||j===7&&side===1||j===2&&k===0)):(idx===0||idx===4||idx===1)){
          const stripe=streetCut?j===2&&k===0:idx===0
          const mat=stripe?cloth:trim, color=stripe?0xffffff:wood
          mat.add(side*(x-1.31),2.74,pz,2.35,.071,w-.045,color,0,0,side*.237)
          mat.add(side*(x-2.447),2.36,pz,.055,.209,w-.053,color)
          for(const q of [-1,1]){
            zinc.add(side*(x-1.22),2.209,pz+q*(w/2-.128),2.28,.049,.048,iron,0,0,-side*.186)
            const p=pz+q*w*.246
            rod.add(side*6.03,.557,p,.065,.83,.065,iron)
            rod.add(side*6.03,.976,p,.697,.059,.697,0xcab79f)
            rod.add(side*6.03,.189,p,.356,.052,.356,iron)
            for(const u of [-1,1]){
              rod.add(side*6.11,.61,p+u*.59,.401,.061,.401,0xa2774c)
              for(const back of [-1,1])rod.add(side*(6.11+back*.15),.594,p+.72*u,.038,.905,.038,0x815533)
              trim.add(side*6.11,.922,p+u*.75,.359,.191,.066,0x98724c)
            }
          }
        }
      }
    }
    for(let i=-27;i<142;i++){
      const z=-i*1.61
      const cross=[-53,-129,-186].some(a=>Math.abs(a-z)<3.34)
      if(cross)continue
      lime.add(side*6.54,.078,z,3.64,.15,1.602,pick(rnd,[0x938c84,0x827a71,0x7f7974]))
      trim.add(side*4.733,.083,z,.273,.167,1.601,0xa1998c)
      if(streetCut?(i%11===1||i%13===7||i%17===9):i%3===0){
        rod.add(side*4.99,.588,z,.101,.92,.101,iron)
        rod.add(side*4.99,.274,z,.179,.27,.179,iron)
        rod.add(side*4.99,1.05,z,.15,.074,.15,0x777364)
      }
      if((i+side*4)%17===2){
        const a=side*5.05
        rod.add(a,2.34,z,.116,4.4,.116,iron)
        for(const [y,d,h] of [[.253,.432,.21],[.69,.293,.85],[1.13,.211,.27],[4.16,.243,.123],[4.37,.373,.065],[4.98,.515,.084],[5.1,.263,.176],[5.29,.076,.251]]){
          rod.add(a,y,z,d,h,d,0x262826)
        }
        lit.add(a,4.671,z,.338,.548,.338)
        for(const q of [-1,1])for(const r of [-1,1])
          zinc.add(a+q*.146,4.68,z+r*.146,.033,.588,.033,iron)
        lighting.pool(a,z,4.5,5.5,.84,0xffcb94)
      }
    }
  }
  for(const [side,s,h] of [[1,7,7],[-1,17,9.3],[-1,32,8.4],[1,38,7],[-1,56,8.6],[1,72,7.1],
      [-1,85,7.8],[1,110,9],[-1,116,8.4],[1,139,7.8],[-1,152,8.9],[1,171,6.3],[-1,191,8],[1,210,10]]){
    const x=side*5.28
    trees[Math.floor(rnd()*3)].add(x,.16+h/2,-s,5,h,5.1,0xd7bc8c,rnd()*Math.PI)
    zinc.add(x,.164,-s,1.05,.026,1.51,iron)
    for(const q of [-1,1])rod.add(x,.98,-s+q*.57,.058,1.75,.058,iron)
    for(const y of [.37,1.71])zinc.add(x,y,-s,.053,.053,1.19,iron)
  }
  for(const [side,s,color] of [[1,25,0x314a49],[-1,36,0x784c33],[1,63,0x8d4423],[-1,76,0x333e3c],[1,86,0x8b6b44],[-1,141,0x583931],[1,163,0x414e5c]]){
    const x=side*5.16
    for(const q of [-1,1]){
      tyre.add(x,.51,-s+.524*q,1,1,1,0xffffff,Math.PI/2)
      spokes.add(x,.51,-s+.524*q,1,1,1,0xffffff,Math.PI/2)
      for(let j=0;j<7;j++)rod.add(x,.51,-s+.524*q,.004,.613,.004,0xaaa298,0,j*Math.PI/7)
    }
    for(const [y,z,Y,Z] of [[.51,-.524,.91,-.37],[.51,-.524,.515,.068],[.515,.068,.91,-.37],[.515,.068,1.09,.256],[.51,.524,1.24,.21],[.91,-.37,1.09,.256],[.51,-.524,1.185,-.295]]){
      rod.add(x,(y+Y)/2,-s+(z+Z)/2,.037,Math.hypot(Y-y,Z-z),.037,color,0,Math.atan2(Z-z,Y-y))
    }
    zinc.add(x,1.194,-s-.31,.195,.067,.276,iron)
    zinc.add(x,1.258,-s+.28,.61,.039,.062,iron)
  }
  for(const group of [wall,lime,trim,zinc,rod,lit,rail,...trees,...glass,...shops,tar,leaves,cloth,shutter,plaque,tyre,spokes])group.commit()
  landmark(scene,streetCut)
  if(models.length)parking(scene,models)
  return mirror
}
