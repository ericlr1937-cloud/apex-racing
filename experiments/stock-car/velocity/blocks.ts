import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptSimplifier } from 'meshoptimizer'

// Both kits use a 3 m grid, with the origin at the lower right of each
// module. The glTF layout is a parts catalogue, including matching reveals.
const sources = ['modular_factory_facade', 'modular_urban_apartments_facade']
const turn = Math.PI / 2
const white = 0xffffff
const iron = 0x323433
const brass = 0xb79762
const V = T.Vector3
const M = T.Matrix4

async function kit(name: string) {
  const [{scene}] = await Promise.all([
    new GLTFLoader().loadAsync('/assets/velocity/blocks/' + name + '/' + name + '_1k.gltf'),
    MeshoptSimplifier.ready
  ])
  const modules = new Map<string, T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]>()
  for (const part of scene.children) {
    const meshes: T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[] = []
    part.traverse(child => {
      if (!(child instanceof T.Mesh)) return
      const m = child.material as T.MeshStandardMaterial
      for (const tex of [m.map,m.normalMap,m.roughnessMap]) if (tex) tex.anisotropy = 4
      // The Blender export's glass alpha is lost in JPEG. Give the upper
      // windows real environment reflections without sorting hundreds of panes.
      if (m.name.endsWith('_glass')) {
        m.transparent = false
        m.depthWrite = true
        m.map = m.roughnessMap = m.metalnessMap = null
        m.color.set(0x47525b)
        m.normalScale.set(.08,.08)
        m.metalness = .6
        m.roughness = .18
      }
      // Keep the full door hardware. Elsewhere bound the geometric error
      // to about 2.4 mm on a 3 m bay before repeating it down the street.
      const g = child.geometry as T.BufferGeometry
      const p = g.getAttribute('position')
      if (!part.name.startsWith('door_') && g.index && MeshoptSimplifier.supported && p.array instanceof Float32Array) {
        const [indices] = MeshoptSimplifier.simplify(
          Uint32Array.from(g.index.array),p.array,3,42,.0008)
        g.setIndex(new T.BufferAttribute(indices,1))
      }
      meshes.push(child)
    })
    modules.set(part.name,meshes)
  }
  return modules
}

// Local x runs along the frontage, local +z faces out into the street.
function frame(x: number, y: number, z: number, yaw = 0) {
  return new M().makeRotationY(yaw).setPosition(x,y,z)
}

function sign(text:string, paint:number, ink:string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 128
  const g = canvas.getContext('2d')!
  g.fillStyle = '#' + new T.Color(paint).getHexString()
  g.fillRect(0,0,1024,128)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = ink
  g.font = 'bold 65px Georgia,serif'
  g.fillText(text.split('').join(' '),512,69,942)
  g.fillRect(12,8,1000,2)
  g.fillRect(12,118,1000,2)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshStandardMaterial({map,roughness:.55})
}

export async function blocks(scene:T.Scene): Promise<void> {
  const [[factory,apartments],facade] = await Promise.all([
    Promise.all(sources.map(kit)),new T.TextureLoader().loadAsync('/assets/facade-021a.jpg')
  ])
  facade.colorSpace = T.SRGBColorSpace
  facade.anisotropy = 8
  const cladding = new T.MeshStandardMaterial({map:facade,roughness:.55,metalness:.13})
  let seed = 17239
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647
  const choose = <A,>(xs:A[]) => xs[Math.floor(random()*xs.length)]
  const boxGeo = new T.BoxGeometry()
  const cylinder = new T.CylinderGeometry(.5,.5,1,12)
  const plane = new T.PlaneGeometry()
  const shade = new T.CylinderGeometry(.17,.5,1,14)
  const trim = new T.MeshStandardMaterial({roughness:.62,metalness:.14})
  const enamel = new T.MeshStandardMaterial({roughness:.36,metalness:.42})
  const panes = new T.MeshStandardMaterial({roughness:.21,metalness:.54})
  const display = new T.MeshStandardMaterial({color:0x7992a4,roughness:.12,metalness:.45,
    transparent:true,opacity:.26,depthWrite:false})
  const glow = new T.MeshBasicMaterial({color:new T.Color(2.7,1.94,1.09)})
  const stone = new T.MeshStandardMaterial({roughness:.86})
  const batch = new Map<string, {
    geo:T.BufferGeometry, mat:T.Material, shadow:boolean, matrices:T.Matrix4[], colors:T.Color[]
  }>()
  function put(geo:T.BufferGeometry,mat:T.Material,world:T.Matrix4,color:number,shadow=false) {
    const zone = Math.floor((-world.elements[14]+35)/135)
    const key = [zone,geo.id,mat.id,+shadow].join('/')
    let list = batch.get(key)
    if (!list) {
      list = {geo,mat,shadow,matrices:[],colors:[]}
      batch.set(key,list)
    }
    list.matrices.push(world)
    list.colors.push(new T.Color(color))
  }
  function shopfront(base:T.Matrix4) {
    function piece(x:number,y:number,z:number,w:number,h:number,d:number,color:number,
      mat:T.Material=trim,geo:T.BufferGeometry=boxGeo,shadow=false,pitch=0) {
      const local = new M().makeRotationX(pitch).setPosition(x,y,z).scale(new V(w,h,d))
      put(geo,mat,new M().multiplyMatrices(base,local),color,shadow)
    }
    function part(set:typeof factory,name:string,right:number,bottom:number,depth:number,
      width:number,height:number,tint=white) {
      const members = set.get(name)
      if (!members) throw new Error('Missing facade module ' + name)
      const local = frame(right,bottom,depth).scale(new V(width/3,height/3,1))
      const matrix = new M().multiplyMatrices(base,local)
      for (const mesh of members) {
        const mat = mesh.material
        const color = mat.name.endsWith('_glass') ? choose([0x969fa8,0x777f80,0xcdc8bf,0x626970,0x525862])
          : /(_brick|_plaster)$/.test(mat.name) ? tint : white
        put(mesh.geometry,mat,matrix,color)
      }
    }
    return {piece,part}
  }

  // The plate glass sits inside the masonry line. A passing camera sees
  // through to shelves, the return wall and lamps at three different depths.
  function store(base:T.Matrix4,w:number,name:string,paint:number,cafe:boolean) {
    const {piece:b,part} = shopfront(base)
    const bays = Math.max(2,Math.round(w/3))
    const span = w/bays
    const wood = cafe ? 0x855133 : 0x574537
    const door = cafe ? 0 : Math.floor(bays/2)
    b(0,2,-5.25,w,4,.28,0x28231f,stone,boxGeo,true)
    b(0,3.91,-2.65,w,.18,5.3,0x604d38,stone,boxGeo,true)
    b(0,.09,-2.61,w,.18,5.2,0x978778,stone)
    for (const side of [-1,1]) b(side*(w/2-.09),2,-2.68,.18,4,5.3,0x463a34,stone,boxGeo,true)
    for (let i=0;i<=bays;i++) {
      const x = -w/2+i*span
      const columnTop = cafe ? 2.82 : 3.23
      b(x,(columnTop+.15)/2,-.72,.18,columnTop-.15,1.12,paint,trim,boxGeo,true)
      b(x,.4,-.57,.27,.48,1.23,iron)
      b(x,2.43,-.71,.27,.08,1.16,brass,enamel)
      if (i===bays) break
      const sx = x+span/2
      if (i===door) {
        part(apartments,'door_centered_large_01',x+span,.18,-1.38,span,3.13)
        for (const sign of [-1,1]) b(sx+sign*span*.415,1.67,-1.42,span*.18,3,.16,paint)
        b(sx,3.16,-1.4,span,.23,.22,paint)
        b(sx,.22,-1.14,span,.085,.75,0xa39a88)
        continue
      }
      b(sx,1.84,-1.09,span,2.7,1,white,display,plane)
      b(sx,.36,-1.08,span,.4,.22,paint)
      b(sx,.58,-1.01,span,.066,.33,brass,enamel)
      for (const offset of [-1,0,1]) b(sx+offset*span*.32,1.85,-1.065,.034,2.6,.052,paint)
      b(sx,2.63,-1.04,span,.055,.085,paint)
      for (const offset of [-.25,.25]) {
        const px = sx+offset*span
        const y = 2.36+.22*random()
        b(px,(3.88+y)/2,-2.35,.018,3.88-y,.018,iron)
        b(px,y,-2.35,.39,.26,.39,cafe ? brass : iron,enamel,shade)
        b(px,y-.13,-2.35,.305,.06,.305,white,glow,cylinder)
        if (cafe) {
          b(px,.46,-1.91,.08,.56,.08,iron,enamel,cylinder)
          b(px,.77,-1.91,.82,.08,.82,wood,trim,cylinder)
          b(px,.88,-1.91,.1,.14,.1,0xf5e4ca,trim,cylinder)
          for (const side of [-1,1]) {
            b(px+side*.54,.36,-2.06,.06,.38,.06,iron,enamel,cylinder)
            b(px+side*.54,.55,-2.06,.37,.07,.37,wood,trim,cylinder)
          }
        } else {
          b(px,.51,-1.86,.56,.66,.56,0x978775)
          b(px,1.1,-1.86,.26,.52,.26,offset<0 ? paint : brass,enamel,shade)
        }
      }
      for (let i=0;i<4;i++) {
        const top = .91+i*.41
        b(sx,top,-4.58,span-.06,.058,.77,wood)
        if (i===3) continue
        for(let j=0;j<11;j++) {
          const h=.13+random()*.21
          b(x+(.7+j)*span/11.4,top+.03+h/2,-4.46,.145,h,.145,
            choose([0x9e6239,0x644b2e,0xc6ae78,0x664c42,0x183c37]),trim,cafe ? cylinder : boxGeo)
        }
      }
      b(sx,2.23,-4.54,span*.8,.03,.03,white,glow)
    }
    b(0,3.56,-.47,w,.85,1.05,paint,trim,boxGeo,true)
    b(0,3.6,.06,Math.min(w*.84,5.75),.64,1,white,sign(name,paint,'#ebd7af'),plane)
    for (const y of [3.22,3.96]) b(0,y,.03,w,.057,.18,brass,enamel)
    if (cafe) {
      b(0,2.95,-.41,w-.025,.072,1.37,paint,trim,boxGeo,true,.34)
      b(0,2.62,.213,w-.025,.26,.056,paint)
      for (const y of [2.51,2.57]) b(0,y,.247,w-.025,.018,.012,0xe1c8a5)
    }
  }

  // Curtain walls have projecting fins and spandrels, several recess depths
  // and a stepped crown. The far buildings use continuous reflective ribbons.
  function tower(side:number,s:number,setback:number,w:number,d:number,h:number,index:number,far=false) {
    const base = frame(side*setback,0,-s,-side*turn)
    const {piece:b} = shopfront(base)
    const finish = [0x998d7c,0x6b7275,0xb4afa1,0x454341,0xb7b9b5][index%5]
    const tint = [0x39454c,0x54676e,0x4b5153,0x394240,0x45565d][index%5]
    const lobby = far ? 0 : 4
    b(0,(h+lobby)/2,-d/2,w-.8,h-lobby,d-.8,tint,panes,boxGeo,!far)
    const floors = Math.max(2,Math.round((h-lobby)/3.68))
    const fh = (h-lobby)/floors
    for (const edge of [-1,0,1]) {
      const face = edge ? frame(edge*w/2,0,-d/2,edge*turn) : new M()
      const {piece:f} = shopfront(base.clone().multiply(face))
      const width = edge ? d : w
      const fluted = index%3===0 && h>22
      const count = Math.round(width/(far ? 5.7 : (index%2 ? 1.65 : 2.26)))
      const span = width/count
      if (!far && edge) f(0,2,-.47,width,4,.79,tint,panes)
      if (fluted) {
        const stacks=Math.ceil((h-lobby)/45), dh=(h-lobby)/stacks
        for (let j=0;j<stacks;j++) f(0,lobby+(j+.5)*dh,-.16,width,dh,.3,white,cladding)
        for (let i=0;i<=16;i+=4) f((i/16-.5)*width,(h+lobby)/2,.05,.26,h-lobby,.38,finish)
        continue
      }
      for(let j=0;j<floors;j++) {
        const y=lobby+j*fh
        f(0,y+fh/2,-.25,width-.09,fh-.027,.4,tint,panes)
        f(0,y+.24,-.037,width,index%2 ? .65 : .32,.21,index%2 ? 0x48494a : finish,enamel)
        if (!far && j<8) for (let i=0;i<count;i++) {
          if (random()<.43) continue
          const hh = random()<.41 ? fh*.7 : .46+random()*1.3
          f(-width/2+(i+.5)*span,y+fh-hh/2,-.04,span-.08,hh,.04,
            choose([0x586368,0x727675,0x393e40,0x565856,0x3c484e]),panes)
        }
      }
      for (let i=0;i<=count;i++) {
        const bold = !far && (i%4===0 || i===count)
        f(-width/2+i*span,(h+lobby)/2,-.065,bold ? .21 : .071,h-lobby,bold ? .51 : .28,finish,enamel)
      }
    }
    b(0,h+.2,-d/2,w+.22,.4,d+.22,finish)
    b(0,h+1.7,-d*.58,w*.63,3.3,d*.61,0x555855)
    if (!far) {
      b(0,2,-d/2-2.73,w,4,d-5.48,0x464137,stone,boxGeo,true)
      b(0,2,-1.56,w-.2,3.72,1,white,display,plane)
      for (const sign of [-1,1]) {
        b(sign*.351*w,1.96,-3.93,w*.25,3.92,.12,index%2 ? 0x684530 : 0x384646)
        for (let j=0;j<14;j++)
          b(sign*.351*w+(.5-(j+.5)/14)*w*.25,1.96,-3.79,.057,3.92,.19,finish,enamel)
        b(sign*.276*w,1.32,-2.66,.065,2.51,.065,white,glow)
      }
      if (index%2===1) {
        b(0,3.64,-.7,w*.98,.79,1.49,iron,enamel)
        b(0,3.64,.052,5.2,.62,1,white,sign(index===1?'CROWN PIER':'EXCHANGE',iron,'#e4d8b2'),plane)
      }
      b(0,.12,-.79,w,.24,1.61,0x837f74,stone)
      for (let i=0;i<=12;i++) {
        const x = (i/12-.5)*(w-.52)
        b(x,2,-1.52,.063,4,.1,iron,enamel)
        if (i%3===0) b(x,2,-.41,.49,4,.76,finish,stone,index%2 ? boxGeo : cylinder,true)
        if (i<12) b(x+w/24,3.66,-2.6,w/19,.06,.11,white,glow)
      }
      b(0,3.2,-.96,w*.61,.14,2.4,finish,enamel,boxGeo,true)
      for (const x of [-1,0,1]) b(x,1.59,-1.42,.066,3,.07,finish,enamel)
      for (const x of [-.15,.15]) b(x,1.46,-1.34,.038,.61,.05,brass,enamel)
      b(0,1.08,-4,w*.38,1.02,1.25,0x7e7466)
    }
  }

  function wharf(side:number,start:number,end:number,floors:number,style:number,
    shops?:[string,number,boolean][]) {
    const urban = style<0
    const set = urban ? apartments : factory
    const w = end-start, depth = 15.6
    const base = frame(side*11.96,0,-(start+end)/2,-side*turn)
    const {piece:b} = shopfront(base)
    const ground = shops ? 4 : 3.64
    const fh = urban ? 3.18 : 3.37
    const h = ground+(floors-1)*fh
    const tone = urban ? (style===-1 ? 0xe0d9c8 : 0xc4b7a1) :
      [0xffcab3,0xc1af9e,0xfff1dc,0xc48970,0xb3a89a][style]
    const top = style%2 ? 0x59534a : 0xa29883
    const lower = shops ? ground : 0
    b(0,(lower+h)/2,-depth/2,w-1.14,h-lower,depth-1.14,0x352f2d,stone,boxGeo,true)
    if (shops) {
      const span=w/shops.length
      shops.forEach(([name,paint,cafe],i) =>
        store(base.clone().multiply(frame((i+.5)*span-w/2,0,0)),span,name,paint,cafe))
      b(0,2,-(depth+5.5)/2,w-1.14,4,depth-5.5,0x564337,stone,boxGeo,true)
    }
    for(const edge of [-1,0,1]) {
      const face = edge ? frame(edge*w/2,0,-depth/2,edge*turn) : new M()
      const {piece:f,part} = shopfront(base.clone().multiply(face))
      const width = edge ? depth : w
      const bays = Math.round(width/(edge ? 3.95 : 3.29))
      const span = width/bays
      for(let level=0;level<floors;level++) {
        const y = level ? ground+(level-1)*fh : 0
        const height = level ? fh : ground
        if (!level && !edge && shops) continue
        for(let i=0;i<bays;i++) {
          const left = -width/2+i*span
          // Gable walls and alley returns have blind brick bays between
          // service entrances. The street-facing windows retain their reveals.
          if (edge && i!==1 && (i!==2 || level!==0)) {
            part(set,'wall_standard_standard_01',left+span,y,0,span,height,tone)
            continue
          }
          let module = urban ? 'window_centered_large_02' :
            ['window_centered_large_01','window_centered_double_02','window_centered_medium_03',
              'window_centered_large_04','window_centered_small_03'][style]
          let size=1
          if (!level && !urban && !edge && i===1 && bays>=4) {
            module = style%2 ? 'door_garage_door_01' : 'door_garage_centered_01'
            size=2
          } else if (!level && (i===bays-1 || (edge && i===1))) {
            module = urban ? 'door_centered_small_01' : 'door_recessed_small_01'
          } else if (!urban && level===1 && !edge && style%2===0) module='window_tall_large_01'
          for (const name of ['wall_'+module,module]) part(set,name,left+span*size,y,0,span,height,tone)
          if (level===floors-1) {
            for(let j=0;j<size;j++) part(set,'crown_standard_standard_01',left+span*(j+1),h,0,span,3)
          }
          i+=size-1
        }
      }
      f(0,ground,-.07,width+.08,.19,.51,top,trim,boxGeo,true)
      for (let i=0;i<=bays;i++) {
        const x = i*span-width/2
        if (i===0 || i===bays || (i%3===0 && style!==1)) {
          f(x,(h+ground)/2,.006,.26,h-ground,.19,top)
          f(x,h-.22,.036,.38,.26,.27,top)
        }
        if (i===0 || i===bays) {
          f(x,ground/2,.02,.3,ground,.26,top)
          f(x,.32,.02,.44,.64,.37,iron)
        }
      }
      if (!edge) {
        const x = -w/2+.29
        f(x,h/2,.137,.122,h,.122,iron,enamel,cylinder)
        for(let j=.6;j<h;j+=2.12) f(x,j,.137,.157,.09,.157,iron,enamel,cylinder)
        if (!shops && !urban) {
          const dock = -w/2+2*span
          f(dock,3.95,.08,3.88,.74,.15,iron,enamel)
          f(dock,3.95,.167,3.75,.55,1,white,sign('PIER  '+Math.round(start/11),iron,'#ded8c5'),plane)
          for (const dir of [-1,1]) {
            f(dock+dir*2.34,.61,.24,.15,1.22,.15,0xad731b,enamel,cylinder)
            f(dock+dir*2.34,.94,.24,.157,.22,.157,iron,enamel,cylinder)
          }
        }
      }
    }
    b(0,h,-depth/2,w,.16,depth,top)
    b(0,h+.81,-depth*.59,w*.43,1.65,depth*.41,0x454444)
    if (!urban) {
      for(let i=0;i<(style%3)+1;i++) {
        const x=w*.32, z=-3-i*1.29
        b(x,h+1.27,z,.76,2.53,.76,0x665c4c,enamel,cylinder)
        b(x,h+2.46,z,.93,.19,.93,iron,enamel,cylinder)
      }
    }
  }

  for (const side of [-1,1]) {
    const heights = side===1 ? [55,26,70,33,24] : [36,58,23,48,35]
    for(let i=0;i<5;i++) {
      tower(side,-7+i*36,12.1+random()*4,30+random()*4,23,heights[i],side===1 ? i : i+2)
    }
    for(let i=0;i<14;i++) {
      const s=-35+i*43
      if (side<0 && s>=490) break
      tower(side,s,49+random()*29,25+random()*13,29,(s<275 ? 54 : 19)+random()*(s<275 ? 67 : 27),i,true)
    }
  }
  wharf(-1,175,200,5,-1)
  wharf(-1,203,222,4,0,[['BELL & QUAY',0x862e22,true],['LINEN HOUSE',0x283837,false]])
  wharf(-1,224,246,6,1,[['EAST WHARF',0x26383d,false],['PROVISIONS',0x4a5341,true]])
  wharf(1,174,198,6,2)
  wharf(1,202,221,5,-2,[['PRINT WORKS',0x303434,false],['FERRY',0x8b5436,true]])
  wharf(1,224,246,4,3,[['PORTER & CO',0x214138,true],['THE LOFT',0x492a25,false]])
  for (const side of [-1,1]) {
    const shift = side===1 ? 0 : 5
    wharf(side,249+shift,279+shift,4,side===1 ? 1 : 4)
    wharf(side,282+shift,301+shift,6,side===1 ? 0 : -1)
    wharf(side,305+shift,330,3,side===1 ? 2 : 3)
    wharf(side,333,362,5,side===1 ? 4 : 1)
    wharf(side,384,406,4,side===1 ? 3 : 0)
    wharf(side,425,447+shift,5,side===1 ? -2 : 2)
    wharf(side,451+shift,478+shift,3,side===1 ? 0 : 3)
    wharf(side,480+shift,503,4,side===1 ? 2 : 1)
  }
  wharf(1,510,533,3,4)
  wharf(1,537,570,2,1)
  wharf(1,572,599,2,3)
  const group = new T.Group()
  group.name = 'Exchange Street / warehouse district'
  for(const {geo,mat,matrices,colors,shadow} of batch.values()) {
    const mesh = new T.InstancedMesh(geo,mat,matrices.length)
    matrices.forEach((matrix,i) => {
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,colors[i])
    })
    mesh.castShadow = shadow
    mesh.receiveShadow = mat!==glow
    group.add(mesh)
  }
  scene.add(group)
}
