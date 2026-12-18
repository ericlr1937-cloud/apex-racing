import * as T from 'three'
import { batch, solid, rng, type SetMaps } from './crosscut-set'

// Side-open avalanche gallery on a coastal causeway. Light travels between
// actual piers. Their alternating shadows reach the road and the 911.
export function gallery(scene:T.Scene,maps:SetMaps){
  const rand=rng(276)
  const box=new T.BoxGeometry()
  const concrete=batch(scene,box,solid(0xffffff,.83,.025,maps.wall))
  const metal=batch(scene,box,solid(0xffffff,.44,.43))
  const light=batch(scene,box,new T.MeshBasicMaterial({color:new T.Color(5.6,3.86,2.01)}),false)
  const ink=batch(scene,box,solid(0xffffff,.75,.09),false)
  const salt=0xd7d2c3, iron=0x414240, zinc=0x9f9d8e
  const tint=0x928b7d
  const tarmac=maps.pavement.clone(),relief=maps.normal.clone()
  tarmac.repeat.set(3,90)
  relief.repeat.copy(tarmac.repeat)
  const surface=new T.MeshStandardMaterial({roughness:.75,map:tarmac,
    normalMap:relief,normalScale:new T.Vector2(1.8,1.8)})
  surface.color.setRGB(2.21,2.76,3.04)
  surface.onBeforeCompile=shader=>{
    shader.uniforms.survey={value:maps.grit}
    shader.fragmentShader='uniform sampler2D survey;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 deck=(vMapUv-vec2(1.5,0.))*4.333333;
        float fine=texture2D(survey,deck/8.).g;
        float lane=texture2D(survey,deck*vec2(.125,.04)).r;
        float path=1.-smoothstep(.07,.6,abs(abs(deck.x)-.82)+lane*.33);
        float join=abs(mod(deck.y+1.76,21.84)-10.92);
        float gap=1.-smoothstep(.022,.095+.39*fwidth(deck.y),join);
        float edge=smoothstep(3.94,4.89,abs(deck.x));
        float age=clamp(.34+lane*3.+fine*2.1,.47,1.65);
        diffuseColor.rgb*=age*(1.-.17*path-.52*gap-.44*edge);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.55+.26*lane+.39*fine-.11*path+.16*edge,.36,.95);
      `)
  }
  const road=new T.Mesh(new T.PlaneGeometry(13,390).rotateX(-Math.PI/2),surface)
  road.position.z=-129
  road.name='road'
  road.receiveShadow=true
  scene.add(road)
  const sea=new T.Mesh(new T.PlaneGeometry(1500,1500).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x365b6a,metalness:.46,roughness:.165,normalMap:relief,normalScale:new T.Vector2(.41,.22)}))
  sea.position.set(-50,-5,-100)
  scene.add(sea)
  for(let j=0;j<3;j++){
    const bank:number[]=[]
    for(let i=0;i<=150;i++){
      const x=-210-j*90+34*rand()
      const z=-490+5.1*i
      const y=7+15*j+11*Math.sin(z*.026+j*3.6)+3*Math.cos(z*.073)+4*rand()
      bank.push(x,-8,z,x,y,z)
    }
    const cliff=new T.BufferGeometry()
    cliff.setAttribute('position',new T.Float32BufferAttribute(bank,3))
    const ids=[]
    for(let i=0;i<300;i+=2)ids.push(i,i+1,i+3,i,i+3,i+2)
    cliff.setIndex(ids)
    cliff.computeVertexNormals()
    scene.add(new T.Mesh(cliff,solid(0x4e5360)))
  }
  for(const k of [-1,1]){
    ink.add(k*4.18,.003,-129,.117,.005,389,0xe9dac1)
    concrete.add(k*5.6,.092,-129,1.61,.18,390,tint)
    metal.add(k*4.94,.54,-129,.082,.177,390,zinc)
    metal.add(k*4.945,.36,-129,.071,.074,390,iron)
    for(let i=-8;i<49;i++){
      const z=-i*6.72
      metal.add(k*5.03,.41,z,.09,.65,.124,iron)
      light.add(k*4.938,.52,z,.018,.083,.045,k===1?0xfd3804:0xffcf94)
      metal.add(k*4.928,.09,z,.27,.16,.34,iron)
      ink.add(k*4.53,.004,z,.47,.009,.81,0x292928)
      for(let slot=-3;slot<=3;slot++)metal.add(k*4.53,.01,z+.098*slot,.45,.008,.029,zinc)
    }
  }
  for(let i=-6;i<=28;i++){
    const z=4.5-i*5.46
    concrete.add(5.87,3.33,z,.56,6.69,5.438,i%3===0?0xa7a299:tint)
    concrete.add(-5.82,3.33,z,.79,6.66,1.06,salt)
    concrete.add(-5.22,5.8,z,1.84,.67,1.036,salt,0,0,.82)
    concrete.add(0,6.72,z,12.93,.49,5.44,salt)
    concrete.add(.1,6.18,z,11.8,.65,.61,0xbdb6ad)
    for(const x of [-2.74,2.74]){
      metal.add(x,5.71,z,.14,.17,5.47,iron)
      metal.add(x,5.52,z,.38,.18,2.23,zinc)
      light.add(x,5.42,z,.32,.07,2.06,0xffdbab)
    }
    for(const y of [.86,1.03,3.88,4.05])metal.add(5.47,y,z,.081,.078,5.47,iron)
    metal.add(5.38,2.61,z,.072,3.23,.141,zinc)
    if(i%3===0){
      metal.add(5.13,1.85,z+1.25,.48,.94,.66,0xb93218)
      metal.add(4.88,1.93,z+1.25,.034,.51,.47,0x323b3b)
      ink.add(4.85,1.51,z+1.25,.029,.059,.33,salt)
    }
    for(let k=0;k<2;k++)ink.add(-2.18,.003,z+k*2.73,.097,.006,1.35,0xc9a365)
  }
  for(let z=-156;z>-288;z-=2.73) ink.add(-2.18,.003,z,.097,.006,1.35,0xc9a365)
  // As the roof clears the lens, the opposite quay is already visible
  // across the water. Use the existing batches even for its window strips.
  concrete.add(0,-2.79,-358,520,6.2,135,0x9a8e79)
  for(let row=0;row<2;row++){
    for(let j=-8;j<=8;j++){
      if(!row && !j)continue
      const x=24*j+row*10+rand()*4-2,z=-305-48*row-rand()*10
      const w=10+rand()*11,d=13+rand()*7
      const floors=3+Math.floor(rand()*(row?19:12))
      const h=3.3*floors
      const glass=rand()<.5?0x435161:0x696262
      metal.add(x,h*.5,z,w,h,d,glass)
      concrete.add(x,h+.89,z,w*.59,2,d*.74,0xb8a890)
      for(let floor=1;floor<=floors;floor++){
        const y=floor*3.3
        concrete.add(x,y,z,w+.23,.41,d+.18,0xbeb1a1)
        if(rand()<.25)light.add(x+.18*w,y-1.27,z+d*.5+.02,w*.21,.68,.09,0x965e30)
      }
      for(let k=-2;k<=2;k++)concrete.add(x+k*w*.249,h*.5,z+d*.5,.36,h,.51,salt)
    }
  }
  for(let k=0;k<6;k++){
    const z=-163-k*27
    metal.add(5.51,3.79,z,.14,7.68,.14,iron)
    metal.add(4.24,7.58,z,2.63,.091,.142,iron)
    light.add(3.29,7.46,z,.87,.14,.17,0xffce89)
  }
  concrete.commit()
  metal.commit()
  light.commit()
  ink.commit()
}
