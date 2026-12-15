import * as T from 'three'
import { batch, label, pick, rng, solid, type SetMaps } from './crosscut-set'

// A four-lane avenue, with cross streets every 82 m. The tower skins are tiled
// windows, with geometry for reveals, street-level columns, shops and lights.
function facade(style: number) {
  const rand = rng(7756 + style)
  const cool = ['#33434a','#546472','#75635a','#465960'][style]
  const c = label(768,1536, g => {
    const shade = g.createLinearGradient(0,0,0,1536)
    shade.addColorStop(0,['#acb8c1','#b9c8d4','#cab3a4','#b6c4bf'][style])
    shade.addColorStop(.8, cool)
    shade.addColorStop(1,'#243032')
    g.fillStyle = shade
    g.fillRect(0,0,768,1536)
    for(let floor=0; floor<24; floor++){
      const y=floor*64
      g.fillStyle = '#14172199'
      g.fillRect(0,y,768,style===1 ? 15:6)
      g.fillStyle = '#f9d4a381'
      g.fillRect(0,y,768,2)
      const cols = style === 2 ? 12 : 16
      for(let i=0;i<cols;i++){
        const width = 768 / cols, x=i*width
        g.fillStyle = rand()<.12 ? 'rgba(255,209,135,' + (.16 + rand()*.48) + ')' :
          'rgba(12,21,31,' + (.04 + rand()*.52) + ')'
        g.fillRect(x,y+5,width-1,57)
        if (rand()<.41){
          g.fillStyle=rand()<.65 ? '#c5afa039':'#17232b59'
          g.fillRect(x,y+6,width-1,4+rand()*31)
        }
        g.fillStyle='#111e25be'
        g.fillRect(x,y,3,64)
        g.fillStyle='#ffd7a67a'
        g.fillRect(x+3,y,1,64)
        if (style===2 || style===3){
          g.fillStyle=style===2 ? '#786858':'#52666e'
          g.fillRect(x,y,style===2?8:4,64)
          g.fillStyle='#fce1c190'
          g.fillRect(x,y,1,64)
        }
      }
    }
  })
  return new T.MeshStandardMaterial({color:0xffffff, map:c, metalness:.42, roughness:.31})
}

export function city(scene: T.Scene, maps: SetMaps) {
  const rand = rng(74858)
  const street = batch(scene, new T.BoxGeometry(),solid(0xffffff))
  const stone = batch(scene,new T.BoxGeometry(),solid(0xffffff,.67,.05,maps.wall))
  const markings = batch(scene,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),solid(0xffffff,.84),false)
  const glow = batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(4.5,3.1,1.9)}),false)
  const glass = [0,1,2,3].map(i=>batch(scene,new T.BoxGeometry(),facade(i)))
  const treeGeo = new T.PlaneGeometry(1,1).translate(0,.5,0)
  const treeUV = treeGeo.attributes.uv
  for (let i=0;i<treeUV.count;i++) treeUV.setY(i,.109+.891*treeUV.getY(i))
  const crown = batch(scene,treeGeo,
    new T.MeshStandardMaterial({map:maps.leaf,side:T.DoubleSide,alphaTest:.48,roughness:.96}))
  const steel = 0x3e4a54
  const road = new T.Mesh(new T.PlaneGeometry(640,944).rotateX(-Math.PI/2),new T.MeshStandardMaterial({
    color:0x8a8891,map:maps.pavement,normalMap:maps.normal,normalScale:new T.Vector2(.22,.22),
    roughness:.59,metalness:.08
  }))
  const uv = road.geometry.attributes.uv
  for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*88,uv.getY(i)*130)
  road.position.z=-104
  road.name='road'
  road.receiveShadow=true
  scene.add(road)
  const distance = (s:number) => Math.abs(s-82*Math.round((s-25)/82)-25)
  for (let s=-199; s<451; s+=9) {
    if (distance(s)<12) continue
    for (const side of [-1,1]) markings.add(side*4,.009,-s,.12,1,3,0xeee4d1)
  }
  const titles = ['M O T O R   C L U B', 'A P E X', 'P A R K   H O U S E', 'A R C H I V E', 'A T L A S']
  const signs = titles.map((title, i) => {
    const map = label(768,96,g=>{
      g.fillStyle=i%3===0?'#66221d':'#182029'
      g.fillRect(0,0,768,96)
      g.fillStyle='#ffedc5'
      g.textAlign='center'
      g.font='600 46px Arial'
      g.fillText(title,384,66)
    })
    return new T.MeshBasicMaterial({map,color:new T.Color(1.8,1.8,1.8)})
  })
  const traffic = batch(scene,new T.CylinderGeometry(.14,.14,.07,18).rotateX(Math.PI/2),
    new T.MeshBasicMaterial({color:new T.Color(.105,5.4,2.4)}),false)
  for (let block=-3;block<=5;block++){
    const s = 25 + 82*block
    for (const q of [-1,1]){
      markings.add(q*.12,.008,-s-41,.105,1,57,0xf6b437)
      markings.add(0,.009,-s+12*q,16,1,.32,0xe6dac9)
      for(let i=-7;i<=7;i++) markings.add(i,.008,-s+9*q,.52,1,3.2,0xeee2ce)
      markings.add(8*q,.009,-s-41,.16,1,63,0xe5ded2)
      // Pavement and narrow curb joints, drains, planted strips.
      stone.add(q*15,.042,-s-41,13.5,.23,67,0xb8b2a7)
      for(let j=0;j<34;j++){
        street.add(q*8.27,.098,-s-8-2*j,.24,.193,1.977,pick(rand,[0xc3b69f,0x9d9990,0xb6aca2]))
        if (j%5===1) {
          street.add(q*8.21,.482,-s-8-2*j,.125,.78,.125,steel)
          street.add(q*8.21,.774,-s-8-2*j,.13,.085,.13,0xffd994)
        }
      }
      for (let i=0;i<3;i++){
        const p = s+17+23.5*i
        const h = 17 + rand()*62
        const w = 16 + 5*rand()
        const type = Math.floor(rand()*4)
        const rib = pick(rand,[0xb6a58b,0xc7b9ad,0x64594d,0x4d575c])
        const trim = pick(rand,[0xcbbbaa,0x878887,0x8c7963,0x495460])
        glass[type].add(q*24,5.2+h*.5,-p,20,h,w)
        glass[(type+1)%4].add(q*24,2.65,-p,20,4.95,w)
        stone.add(q*24,h+5.45,-p,20.1,.5,w+.3,rib)
        if(rand()>.6){
          glass[type].add(q*24,h+11,-p,13,11,w*.71)
          street.add(q*24,h+20,-p,.135,12,.135,steel)
        }
        street.add(q*23.1,5.07,-p,21.95,.43,w+.4,rib)
        street.add(q*23.1,4.8,-p,21.85,.2,w+.3,steel)
        for(let u=-2;u<=2;u++){
          const z=-p+w*.238*u
          stone.add(q*13.12,2.48,z,.66,4.83,.67,trim)
          if (type>1||Math.abs(u)===2) street.add(q*13.93,5.2+h*.5,z,.32,h,.31,trim)
          street.add(q*13.92,2.42,z,.21,4.8,.11,steel)
          glow.add(q*13.77,3.37,z,.07,.047,w*.185)
        }
        if(type<2) for (let y=9;y<h+5;y+=4.2) {
          street.add(q*13.94,y,-p,.31,.26,w+.08,rib)
          street.add(q*24,y,-p+w*.5,20,.23,.27,rib)
          street.add(q*24,y,-p-w*.5,20,.23,.27,rib)
        }
        const sign=new T.Mesh(new T.PlaneGeometry(8,1),pick(rand,signs))
        sign.rotation.y=-q*Math.PI*.5
        sign.position.set(q*12.65,4.05,-p)
        scene.add(sign)
      }
      // Traffic arm on the far side of each crossing, facing both approaches.
      const z = -s + q*7.9
      street.add(q*8.73,3.26,z,.14,6.52,.14,steel)
      street.add(q*5.09,6.15,z,7.42,.134,.16,steel)
      for(const x of [2,6]){
        street.add(x*q,5.75,z,.52,1.29,.34,0x272b2a)
        traffic.add(x*q,5.39,z+.192,.97,.97,1)
        traffic.add(x*q,5.39,z-.192,.97,.97,1)
      }
      for(let j=0;j<4;j++){
        const zp=-s-14-17.5*j
        street.add(8.91*q,4.32,zp,.118,8.64,.118,steel)
        street.add(7.55*q,8.59,zp,2.85,.121,.165,steel)
        street.add(6.54*q,8.49,zp,1.42,.153,.365,0x555357)
        glow.add(6.54*q,8.382,zp,1.25,.055,.294)
        const size=7.5+rand()*3.4
        const x=q*10.7
        stone.add(x,.37,zp-4.35,1.75,.65,3.62,0xb9b3ac)
        street.add(x,.77,zp-4.35,1.62,.32,3.43,0x586037)
        for(let a=0;a<3;a++) {
          crown.add(x,.6,zp-4.35,size*.87,size,1,pick(rand,[0xc1b369,0x9e9657,0xbab375]),a*Math.PI/3+.2)
        }
      }
    }
  }
  for(const q of [-1,1]) for (let i=0;i<130;i++){
    const x=47+rand()*220
    const h=39+rand()*107
    const z=rand()*775-447
    const w=19+rand()*22
    glass[i%4].add(q*x,h/2,z,w,h,31)
    if(i%3) street.add(q*x,h+4,z,w*.51,8,19,steel)
  }
  for(const group of [street, stone, glow, markings, crown, traffic, ...glass]) group.commit()
}
