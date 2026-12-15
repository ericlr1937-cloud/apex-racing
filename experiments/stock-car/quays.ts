import * as T from 'three'
import { course, finish, lap } from './race'
import { point, stamp } from './track'
import { detail, type Surfaces } from './surfaces'
import { treeMap } from './shanghai-public'
import { gardens } from './shanghai-park'
import { district, Panels } from './quays-atlas'

const steel = 0x424a4e
const bronze = 0x948574
const ivory = 0xddd3bd
const V = T.Vector3
const rightAngle = Math.PI / 2
const offset = (p: T.Vector3, yaw: number) => {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return (x: number, y: number, z = 0) => new V(p.x + c*x + s*z, p.y + y, p.z - s*x + c*z)
}

// Check the actual footprint in the lot's local coordinates. A centreline
// sample is at most half a metre away along the track from any other point.
function survey() {
  const streets = new Map<number, ReturnType<typeof course>[]>()
  const cell = (x: number) => Math.floor(x / 48)
  let west = Infinity, north = Infinity, east = -Infinity, south = -Infinity
  for (let i = 0; i < lap; i++) {
    const s = course(i)
    const key = cell(s.x) * 1024 + cell(s.z)
    if (!streets.has(key)) streets.set(key, [])
    streets.get(key)!.push(s)
    west = Math.min(west, s.x)
    north = Math.min(north, s.z)
    east = Math.max(east, s.x)
    south = Math.max(south, s.z)
  }
  function clear(p: T.Vector3, yaw: number, w: number, d: number) {
    const r = .5 * Math.hypot(w,d) + 16
    const c = Math.cos(yaw), s = Math.sin(yaw)
    for (let i = cell(p.x-r); i <= cell(p.x+r); i++) {
      for (let j = cell(p.z-r); j <= cell(p.z+r); j++) {
        const nearby = streets.get(i*1024+j)
        if (!nearby) continue
        for (const road of nearby) {
          const x = road.x - p.x, z = road.z - p.z
          const dx = Math.max(0, Math.abs(x*c - z*s) - w/2)
          const dz = Math.max(0, Math.abs(z*c + x*s) - d/2)
          if (dx*dx + dz*dz < (Math.max(road.leftWall,road.rightWall)+.95)**2) return false
        }
      }
    }
    return true
  }
  return { clear, west, north, east, south }
}

// A batch per neighbourhood keeps the glass, foliage and street furniture
// independently cullable, including in the rear-view and reflection passes.
function batch(scene: T.Scene, geo: T.BufferGeometry, material: T.Material, size = 275, shadow = false) {
  const cells = new Map<number, { matrix: T.Matrix4; color: T.Color }[]>()
  const q = new T.Quaternion()
  const add = (p: T.Vector3, yaw: number, w: number, h: number, d: number, color: number, roll = 0) => {
    const key = Math.floor((p.x+70)/size)*1024 + Math.floor((p.z+70)/size)
    if (!cells.has(key)) cells.set(key, [])
    q.setFromEuler(new T.Euler(0,yaw,roll))
    const matrix = new T.Matrix4().compose(p,q,new V(w,h,d))
    cells.get(key)!.push({ matrix, color: new T.Color(color) })
  }
  function commit() {
    for (const group of cells.values()) {
      const mesh = new T.InstancedMesh(geo,material,group.length)
      group.forEach(({matrix,color},i) => {
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color)
      })
      mesh.castShadow = shadow
      mesh.receiveShadow = shadow
      scene.add(mesh)
    }
  }
  return { add, commit }
}

export function quays(scene: T.Scene, photos: Surfaces, crown?: HTMLImageElement, foliage?: HTMLImageElement): void {
  let seed = 76153
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const { clear, west, north, east, south } = survey()
  const { glass, lights } = district(photos)
  const cube = new T.BoxGeometry()
  const matte = new T.MeshStandardMaterial({ roughness: .63, metalness: .15 })
  const trim = batch(scene, cube, matte, 295)
  const poles = batch(scene, cube, matte, 322, true)
  const hot = batch(scene, cube, new T.MeshBasicMaterial({ color: new T.Color(4.2,3.5,2.6) }), 520)
  const lens = batch(scene, new T.CylinderGeometry(.18,.18,.085,12).rotateX(rightAngle),
    new T.MeshBasicMaterial({ color:new T.Color(.36,4.6,2.48) }), 1200)
  const grove = foliage && gardens(foliage)
  const trees = grove ? grove.trees.slice(0, 2).map(geo => batch(scene, geo, grove.material, 395, true)) :
    [batch(scene, new T.PlaneGeometry(1,1),
    new T.MeshStandardMaterial({ map:treeMap(1,crown), alphaTest:.42, side:T.DoubleSide, roughness:.95 }),
    310, true)]
  const panels = new Map<number,Panels>()
  const signs = new Panels()
  const box = trim.add
  const glow = hot.add
  const decks = new Map<number, { p:T.Vector3; radius:number }[]>()
  const kerb = stamp(512,512,g => {
    g.fillStyle = '#847f74'
    g.fillRect(0,0,512,512)
    for (let i = 0; i < 512; i += 64) {
      g.fillStyle = '#383533'
      g.fillRect(i,0,1,512)
      g.fillRect(0,i,512,1)
    }
    detail(g, photos.paving, 512, 512, 512, .54)
  })
  kerb.wrapS = kerb.wrapT = T.RepeatWrapping
  kerb.repeat.set(170,170)
  const plaza = new T.Mesh(new T.PlaneGeometry(1700,1700).rotateX(-rightAngle),
    new T.MeshStandardMaterial({ map:kerb, roughness:.84 }))
  plaza.position.set(west-24+850,-.086,north-24+850)
  plaza.receiveShadow = true
  scene.add(plaza)
  box(new V(west-23,-1.61,north+826),0,2,3,1700,steel)
  box(new V(west+826,-1.61,north-23),0,1700,3,2,steel)

  function block(p: T.Vector3, a: number, w: number, d: number, h: number, type: number, side = 0) {
    const key = Math.floor((p.x+70)/345)*1024 + Math.floor((p.z+70)/345)
    if (!panels.has(key)) panels.set(key,new Panels())
    const facades = panels.get(key)!
    const at = offset(p,a)
    const rim = [0x767675,0xcac0ab,0xaf8865,0x566168][type]
    const tint = [0xffffff,0xe1e4e7,0xffedcf,0xcdd6d5][Math.floor(rand()*4)]
    function skin(y: number, height: number, width: number, length: number, cut: number, lobby = false) {
      for (const k of [-1,1]) {
        const v = y + height/2
        facades.panel(at(k*width/2,v), a+k*rightAngle, length-2*cut, height, type, lobby?1:0, tint)
        facades.panel(at(0,v,k*length/2), a+(k<0?Math.PI:0), width-2*cut, height, type, lobby?1:0, tint)
        if (cut) for (const j of [-1,1]) {
          facades.panel(at(k*(width-cut)/2,v,j*(length-cut)/2), a+Math.atan2(k,j),
            Math.SQRT2*cut, height, type, 0, tint)
        }
      }
    }
    const base = side ? 5.75 : -.1
    const cut = type === 1 ? 2.4 : type === 3 ? 1.44 : 0
    skin(base,h,w,d,cut)
    box(at(0,base+h+.16),a,w+.24,.37,d+.24,rim)
    if (h > 65) {
      const upper = 7 + rand()*16
      skin(base+h+.33,upper,w*.74,d*.73,0)
      box(at(0,base+h+upper+.6),a,w*.75,.58,d*.74,steel)
      if (h > 116) {
        box(at(0,base+h+upper+6),a,.33,13,.33,ivory)
        glow(at(0,base+h+upper+12.6),a,.46,.44,.46,0xff3218)
      }
    } else box(at(0,base+h+1.58),a,w*.51,2.6,d*.42,steel)
    if (!side) return
    // Recessed showrooms, stone colonnade and cantilevered sunshades.
    skin(-.1,5.7,w-.1,d-.12,0,true)
    const front = -side*w/2
    box(at(-side*1.42,5.53),a,w+3.28,.46,d+.44,rim)
    box(at(front-side*1.7,5.23),a,2.56,.15,d+.24,steel)
    box(at(front-side*2.88,4.16),a,.21,1.75,d*.61,[0x143134,0x842319,0x162329,0x502e21][type])
    signs.panel(at(front-side*3,4.16), a-side*rightAngle,d*.59,1.67,type,2)
    for (let j = -2; j <= 2; j++) {
      const z = (d-.95)*j/4
      box(at(front-side*2.26,2.57,z),a,.66,5.38,.63,rim)
      box(at(front-side*2.26,.39,z),a,.8,.94,.78,steel)
      box(at(front-side*.18,2.57,z),a,.28,5.34,.17,steel)
      if (j < 2) glow(at(front-side*.58,4.57,z+d/8),a,.09,.072,d*.202,0xffe0ab)
      if (!cut || Math.abs(j) < 2)
        box(at(front,base+h*.5,z),a,.37,h,.3,rim)
    }
    if (type % 2) {
      for (let y = 9.35; y < base+h-1; y += 7.28) {
        box(at(front,y),a,.78,.39,d-2*cut,rim)
        box(at(0,y,d/2),a,w-2*cut,.39,.64,rim)
      }
    } else {
      for (const k of [-1,1]) {
        box(at(0,base+h*.5,k*(d/2-.08)),a,.53,h,.56,rim)
        glow(at(front-side*.2,base+h*.5,k*(d/2-.51)),a,.058,h,.072,0xe7ae70)
      }
    }
  }
  // Buildings follow the tangent of each lot. Keep the ends of blocks open
  // around actual crossings. The sea wall stays open from the grid to turn 2.
  const crossings: number[] = []
  for (let k = 78; k < lap-210; k += 350) crossings.push(finish+k)
  const junction = (s: number, radius: number) => crossings.some(c => Math.abs(s-c)<radius)
  for (const side of [1,-1]) {
    for (let i = 0; i < lap-32; i += 35) {
      const s = finish+i+14, a = course(s).heading
      const w = 19 + rand()*5, d = 24 + rand()*6
      const p = point(s,side*(20.3+w/2+rand()*2.2))
      if (junction(s,21) || p.x < west || p.z < north || !clear(p,a,w+6.3,d+.6)) continue
      const radius = Math.hypot(w+2,d)*.5
      const cell = (x:number) => Math.floor(x/64)
      const key = cell(p.x)*1024 + cell(p.z)
      let crowded = false
      for (let u=-1; u<=1; u++) for (let v=-1; v<=1; v++) {
        if (decks.get(key+u*1024+v)?.some(l => l.p.distanceTo(p) < .82*(radius+l.radius))) crowded = true
      }
      if (crowded) continue
      if (!decks.has(key)) decks.set(key,[])
      decks.get(key)!.push({p,radius})
      const height = (p.x > east-160 ? 13 : 23) + rand()*(p.z > south-160 ? 18 : 48)
      block(p,a,w,d,height,Math.floor(rand()*4),side)
    }
  }
  // A second line of much taller silhouettes breaks up the roofline, with
  // smaller residential towers on the east side and a separated far shore.
  for (let x = west-445; x < east+310; x += 58) {
    for (let z = north-450; z < south+300; z += 59) {
      const p = new V(x+rand()*9,0,z+rand()*10)
      const shore = p.x < west-320 || p.z < north-370
      if (!shore && (p.x < west+48 || p.z < north+48)) continue
      if (shore && Math.abs(p.x-west) < 82 && p.z < north) continue
      const h = 39+rand()**1.55 * (p.x>east-110?61:149)
      const w = 24+rand()*16, d = 27+rand()*14
      if (rand() < .18 || !clear(p,0,w+102,d+102)) continue
      if (shore) box(new V(p.x,-1.15,p.z),0,72,2.1,72,steel)
      block(p,0,w,d,h,Math.floor(rand()*4))
    }
  }

  for (const side of [-1,1]) {
    for (let i = 0; i < lap-10; i += 18) {
      const s = finish+i, a = course(s).heading
      const p = point(s,13.22*side)
      if (junction(s,5) || !clear(p,a,.58,.58)) continue
      const at = offset(p,a)
      poles.add(at(0,4.74),a,.149,9.62,.149,steel)
      poles.add(at(-side*1.75,9.42),a,3.66,.15,.134,steel)
      box(at(-side*3.03,9.34),a,1.32,.18,.48,steel)
      glow(at(-side*3.03,9.24),a,1.21,.07,.383,0xffdfaf)
      const t = point(s+6,16.17*side)
      if (junction(s+6,10) || !clear(t,a,7.2,7.2)) continue
      const root = offset(t,a)
      const h = 8.1+rand()*3.4
      box(root(0,.27),a,2.26,.71,4.05,0xa39784)
      box(root(0,.78),a,2.06,.38,3.84,0x576136)
      const variation = rand()
      if (grove) {
        const tone = [0xf3e5cb,0xc9ddc7,0xffefc7,0xe8f4da][Math.floor(variation*4)]
        const w = 5.4 + variation*1.44
        trees[Math.floor(i/18)%2].add(root(0,.8+h/2),a+variation*3,w,h,w*.94,tone)
      } else {
        const tone = [0xc6b965,0x9bb270,0xd9bc74,0xe5d892][Math.floor(variation*4)]
        for (let j=0;j<3;j++) trees[0].add(root(0,.87+h/2),a+j*Math.PI/3+.11,7.17,h,1,tone)
      }
    }
  }
  crossings.forEach((s,i) => {
    const a = course(s).heading
    const at = offset(point(s,0),a)
    poles.add(at(0,8.46),a,26.4,.23,.29,steel)
    for (const side of [-1,1]) {
      poles.add(at(side*13.06,4.42),a,.27,9.02,.31,steel)
      poles.add(at(side*11.36,7.52),a,3.96,.135,.136,steel,-side*.49)
      for (const d of [3.7,6.88]) {
        const x = side*d
        box(at(x,7.54),a,.6,1.72,.38,0x171f23)
        box(at(x,7.54),a,.68,1.79,.13,steel)
        for (const y of [7.04,7.54,8.04]) box(at(x,y+.21,.26),a,.48,.064,.31,0x151b1e)
        lens.add(at(x,7.04,.207),a,1,1,1,0x62ffae)
      }
    }
    box(at(0,7.56),a,5.45,1.82,.22,steel)
    signs.panel(at(0,7.56,.12),a,5.27,1.74,i%4,3)
  })

  marina(scene,west,north,box,glow,rand)
  for (const walls of panels.values()) walls.commit(scene,glass)
  signs.commit(scene,lights)
  for (const group of [trim,poles,hot,lens,...trees]) group.commit()
}

type Add = ReturnType<typeof batch>['add']
function marina(scene: T.Scene, west: number, north: number, box: Add, glow: Add, rand: () => number) {
  const chop = stamp(512,512,g => {
    g.fillStyle = '#8080ff'
    g.fillRect(0,0,512,512)
    for (let i=0;i<15600;i++) {
      const slant = Math.floor(rand()*50)
      g.fillStyle = 'rgb(' + (112+Math.floor(32*rand())) + ',' + (102+slant) + ',250)'
      g.fillRect(rand()*512,rand()*512,2+rand()*17,1+rand()*3)
    }
  })
  chop.colorSpace = T.NoColorSpace
  chop.wrapS = chop.wrapT = T.RepeatWrapping
  chop.repeat.set(134,134)
  const water = new T.Mesh(new T.PlaneGeometry(3700,3700).rotateX(-rightAngle),
    new T.MeshStandardMaterial({color:0x326370, roughness:.21, metalness:.36, normalMap:chop}))
  water.position.set(west,-1.5,north)
  scene.add(water)
  for (let i=0;i<33;i++) {
    const x = west-65-rand()*196
    const z = north+rand()*980
    const a = .4+rand()*.52
    const at = offset(new V(x,-1.41,z),a)
    const h = 13+rand()*15
    box(at(0,.22),a,4.3,1.56,14,ivory)
    box(at(0,1.63),a,3.52,1.29,7.2,0x34444c)
    box(at(0,2.38),a,3.86,.27,8.1,ivory)
    box(at(0,h/2),a,.143,h,.143,ivory)
    box(at(0,3.57,3.38),a,.16,.14,6.9,ivory)
    glow(at(0,h),a,.185,.162,.185,0xffae7b)
  }
  // The wheel, its boarding pier and the moored boats mark the open side
  // of the start straight. Paired steel rims carry a ring of glazed cabins.
  const yaw = .55
  const at = offset(new V(west-87,0,north+176),yaw)
  const radius = 48, hub = 60, steps = 48
  box(at(0,-.14),yaw,107,3.04,44,steel)
  box(at(0,3.4),yaw,64,4.27,21,0x536775)
  box(at(0,5.62),yaw,67,.37,23,ivory)
  box(at(0,hub),yaw,4,4,17,bronze)
  for (const k of [-1,1]) for (const j of [-1,1])
    box(at(k*12.7,hub/2,j*7),yaw,2.27,65,2.26,ivory,k*.4)
  for (let i=0;i<steps;i++) {
    const a = i*2*Math.PI/steps, b = a+Math.PI/steps
    const x = radius*Math.cos(a), y = radius*Math.sin(a)
    for (const k of [-1,1]) {
      box(at(radius*Math.cos(b),hub+radius*Math.sin(b),k*2.2),yaw,.58,6.68,.61,ivory,b)
      if (i%2===0) box(at(x*.5,hub+y*.5,k*2.2),yaw,radius,.146,.156,ivory,a)
    }
    if (i%2) continue
    box(at(x,hub+y),yaw,3.77,2.98,5.22,0x374859)
    box(at(x,hub+y+1.46),yaw,3.83,.29,5.26,ivory)
    glow(at(x,hub+y-1.46),yaw,3.66,.19,5.27,0xffa965)
  }
}
