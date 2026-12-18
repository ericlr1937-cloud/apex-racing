import * as T from 'three'
import { course, finish, lap } from './race'
import { point } from './track'
import type { Surfaces } from './surfaces'
import { basin, promenade, streetWear } from './quays-shore'
import { treeMap } from './shanghai-public'
import { gardens } from './shanghai-park'
import { crowdMaterial, crowdSection } from './shanghai-crowd'
import { district, Panels } from './quays-atlas'
import { arcade, branches, insetCrown, parasol, pavementShade, terrace } from './quays-arcade'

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
  const hedges = grove && batch(scene,grove.hedge,grove.material,640)
  const leaves = grove && batch(scene,branches(),grove.material,640)
  const shade = pavementShade()
  const trees = grove ? grove.trees.slice(0, 2).map(geo => batch(scene, insetCrown(geo), grove.material, 395, true)) :
    [batch(scene, new T.PlaneGeometry(1,1),
    new T.MeshStandardMaterial({ map:treeMap(1,crown), alphaTest:.42, side:T.DoubleSide, roughness:.95 }),
    310, true)]
  const panels = new Map<number,Panels>()
  const signs = new Panels()
  const box = trim.add
  const glow = hot.add
  const decks = new Map<number, { p:T.Vector3; radius:number }[]>()
  const kerb = promenade(photos)
  streetWear(scene,photos)
  const plaza = new T.Mesh(new T.PlaneGeometry(1700,1700).rotateX(-rightAngle),
    new T.MeshStandardMaterial({ map:kerb, roughness:.84 }))
  plaza.position.set(west-24+850,-.086,north-24+850)
  plaza.receiveShadow = true
  scene.add(plaza)
  box(new V(west-23,-1.61,north+826),0,2,3,1700,steel)
  box(new V(west+826,-1.61,north-23),0,1700,3,2,steel)
  // Two continuous sea walls under the far shore keep tower bases out of the water.
  box(new V(west-420,-1.25,north+366),0,250,2.25,1650,steel)
  box(new V(west+270,-1.25,north-450),0,1130,2.25,202,steel)

  function block(p: T.Vector3, a: number, w: number, d: number, h: number, type: number, side = 0, lot = -1) {
    const key = Math.floor((p.x+70)/345)*1024 + Math.floor((p.z+70)/345)
    if (!panels.has(key)) panels.set(key,new Panels())
    const facades = panels.get(key)!
    const at = offset(p,a)
    if (lot>=0) type=[3,1,0,2,0,2,3,1,0,3][lot]
    const rim = [0x767675,0xcac0ab,0xaf8865,0x566168][type]
    const tint = [0xffffff,0xe1e4e7,0xffedcf,0xcdd6d5][Math.floor(rand()*4)]
    function skin(y: number, height: number, width: number, length: number, cut: number, lobby = false,
      place=at) {
      for (const k of [-1,1]) {
        const v = y + height/2
        facades.panel(place(k*width/2,v), a+k*rightAngle, length-2*cut, height, type, lobby?1:0, tint)
        facades.panel(place(0,v,k*length/2), a+(k<0?Math.PI:0), width-2*cut, height, type, lobby?1:0, tint)
        if (cut) for (const j of [-1,1]) {
          facades.panel(place(k*(width-cut)/2,v,j*(length-cut)/2), a+Math.atan2(k,j),
            Math.SQRT2*cut, height, type, 0, tint)
        }
      }
    }
    const base = side ? 5.75 : -.1
    const cut = lot===3 ? 3.96 : type === 1 ? 2.4 : type === 3 ? 1.44 : 0
    skin(base,h,w,d,cut)
    box(at(0,base+h+.16),a,w+.24,.37,d+.24,rim)
    if (h > 65) {
      // Set back from different streets on each plot. Only a few tall
      // buildings have an aerial. The rest end in terraces and core fins.
      const rise=rand(), upper=5+rise*(type===2?28:15)
      const cw=w*[.87,.73,.52,.84][type], cd=d*[.65,.83,.89,.52][type]
      const peak=offset(at((w-cw)*(.5-rise)*.92,0,(d-cd)*(.5-type/3)*.92),a)
      skin(base+h+.33,upper,cw,cd,0,false,peak)
      const top=base+h+upper+.6
      box(peak(0,top),a,cw+.34,.58,cd+.34,steel)
      if(type===2 || type===0) {
        const height=upper*(type===2?.54:.23)
        box(peak(cw*.26,top+height*.5),a,cw*.34,height,cd*.67,rim)
        if(h>116 && type===2) {
          box(peak(cw*.26,top+height+6),a,.33,13,.33,ivory)
          glow(peak(cw*.26,top+height+12.6),a,.46,.44,.46,0xff3218)
        }
      } else if(type===3) {
        for (const k of [-1,1]) box(peak(k*cw*.48,top-1),a,.75,upper*.84,cd*.97,rim)
      }
    } else box(at(0,base+h+1.58),a,w*.51,2.6,d*.42,steel)
    if (!side) return
    // Recessed showrooms, stone colonnade and cantilevered sunshades.
    skin(-.1,5.7,w-.1,d-.12,0,true)
    const front = -side*w/2
    box(at(-side*1.42,5.53),a,w+3.28,.46,d+.44,rim)
    box(at(front-side*1.7,5.23),a,2.56,.15,d+.24,steel)
    const span=lot<0?.61:.47
    box(at(front-side*2.88,4.16),a,.21,1.75,d*span,[0x143134,0x842319,0x162329,0x502e21][type])
    signs.panel(at(front-side*3,4.16), a-side*rightAngle,d*(span-.02),1.67,type,2)
    for (let j = -2; j <= 2; j++) {
      const z = (d-.95)*j/4
      box(at(front-side*2.26,2.57,z),a,.66,5.38,.63,rim)
      box(at(front-side*2.26,.39,z),a,.8,.94,.78,steel)
      box(at(front-side*.18,2.57,z),a,.28,5.34,.17,steel)
      if (j < 2) glow(at(front-side*.58,4.57,z+d/8),a,.09,.072,d*.202,0xffe0ab)
      if (!cut || Math.abs(j) < 2)
        box(at(front,base+h*.5,z),a,.37,h,.3,rim)
    }
    if(lot>=0) {
      arcade(at,lot,w,d,h,cut,box,glow,shade.add,hedges?.add)
    } else if (type % 2) {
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
  // Paired reflectors on the outer edges. The alloy shoe and inset are
  // part of the existing local batches and clear both painted wheel paths.
  const pitch = lap / Math.round(lap/11.7)
  for (let s=0;s<lap-.01;s+=pitch) {
    if (junction(s+17,8)) continue
    const yaw=course(s).heading
    for(const side of [-1,1]){
      const at=offset(point(s,side*7.62),yaw)
      box(at(0,.011),yaw,.121,.02,.101,0x535454)
      box(at(0,.021,.044),yaw,.086,.015,.017,side<0?0xe3dfcc:0xe79739)
    }
  }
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
      block(p,a,w,d,height,Math.floor(rand()*4),side,side===1 && i<350 ? i/35 : -1)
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
      const yaw=.145*Math.sin(x*.017+z*.024)
      block(p,yaw,w,d,h,Math.floor(rand()*4))
    }
  }

  for (const side of [-1,1]) {
    for (let i = 0; i < lap-10; i += 18) {
      const s = finish+i, a = course(s).heading
      const p = point(s,13.22*side)
      if (junction(s,5) || !clear(p,a,.58,.58)) continue
      const at = offset(p,a)
      poles.add(at(0,4.74),a,.149,9.62,.149,steel)
      if(i<520) {
        box(at(0,.58),a,.31,1.33,.31,0x283038)
        box(at(0,1.22),a,.34,.07,.34,bronze)
        box(at(-side*.68,8.89),a,1.62,.073,.078,steel,-side*.66)
      }
      if(i<520 || i%54===0) {
        // Drain slots are flush with the paved shoulder.
        const grate=offset(point(s,side*10.64),a)
        box(grate(0,-.009),a,.52,.028,.96,0x181b1c)
        for(let n=-4;n<=4;n++) box(grate(0,.008,n*.104),a,.49,.006,.032,steel)
      }
      poles.add(at(-side*1.75,9.42),a,3.66,.15,.134,steel)
      box(at(-side*3.03,9.34),a,1.32,.18,.48,steel)
      glow(at(-side*3.03,9.24),a,1.21,.07,.383,0xffdfaf)
      const avenue = i<360
      const shift = avenue ? 1.52*Math.sin(.18*i+side) : 0
      const t = point(s+6+shift,16.17*side)
      if (junction(s+6,10) || !clear(t,a,7.2,7.2)) continue
      const root = offset(t,a)
      // Keep the sightline from the marina down to the middle lanes.
      const low = side<0 && i<520
      const h = (8.1+rand()*3.4)*(low ? .63 : 1)*(avenue ? .96+.157*Math.sin(i*1.865+side) : 1)
      const length=3.7+1.24*Math.sin(i*1.73)
      box(root(0,.14),a,2.1,.45,length,0x807568)
      box(root(0,.38),a,2.18,.1,length+.08,0xb3a691)
      box(root(0,.44),a,1.92,.054,length-.16,0x40362b)
      if (avenue) {
        shade.add(t,2.1,length,1.28,.59)
        shade.add(root(.55,0,-.54),2.2,length*.67,3.04,.24)
        for(const k of [-1,1]) box(root(k*1.05,.235),a,.076,.13,length-.14,0x58483d)
      }
      const variation = rand()
      if(hedges) {
        for(const k of [-1,1]) {
          hedges.add(root(k*.54,.71),a+rightAngle,length,.86+variation*.51,1,0xded193)
          hedges.add(root(0,.76,k*length*.3),a,2.04,.89+variation*.32,1,0xcacda1)
        }
      }
      if (grove) {
        const tone = [0xf4d3a1,0xbacac6,0xffefc7,0xe5efa7][Math.floor(variation*4)]
        const w = (5.4 + variation*1.44)*(low ? .78 : 1)
        const shape=avenue ? Number(variation>.62) : Math.floor(i/18)%2
        trees[shape].add(root(0,.42+h/2),a+variation*3,w,h,w*(.79+.28*variation),tone)
        if(avenue && leaves) {
          // Offset, folded canopy clusters fill gaps between the two side
          // photographs without broadening the footprint of the tree.
          const count=3+Math.floor(variation*5)
          for(let j=0;j<count;j++){
            const u=variation*13+j*2.4
            const level=.72+.123*Math.sin(3*u)
            const r=w*(.14+.11*Math.cos(u))
            leaves.add(root(r*Math.sin(u),.42+h*level,r*Math.cos(u)),a+u,
              w*(.51+.15*Math.cos(2*u)),h*.32,w*.4,tone,.31*Math.cos(3.2*u))
          }
        }
      } else {
        const tone = [0xc6b965,0x9bb270,0xd9bc74,0xe5d892][Math.floor(variation*4)]
        for (let j=0;j<3;j++) trees[0].add(root(0,.42+h/2),a+j*Math.PI/3+.11,7.17,h,1,tone)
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
    for (const x of [-2.37,0,2.37]) {
      box(at(x,8.62),a,.076,.12,.84,steel)
      box(at(x,8.64,.44),a,.48,.12,.18,0x34383b)
      glow(at(x,8.57,.43),a,.36,.027,.1,0xffeacf)
    }
    for(const z of [6.94,7.56,8.18])box(at(0,z,-.17),a,5.33,.064,.11,bronze)
    if(i===0){
      // Recessed access road, closed to traffic on event days.
      box(at(38,-.061),a,46,.045,9.06,0x404245)
      for(let j=-5;j<=5;j++)box(at(18,-.029,j*.76),a,3,.012,.34,0xcac7b9)
      for(let j=0;j<9;j++)box(at(23+4.36*j,-.029),a,2.08,.011,.12,0xc6c1ab)
      for(const k of [-1,1]){
        box(at(38,-.014,4.58*k),a,46,.14,.24,0xa8a292)
        for(let j=0;j<4;j++){
          box(at(15,.42,k*(.78+j*1.12)),a,.18,.97,.17,steel)
          box(at(15,.79,k*(.78+j*1.12)),a,.19,.091,.18,0xe7b345)
        }
      }
    }
  })

  // A series of small cafe terraces occupy the wide gaps between tree
  // beds. Keep the floating pontoon entrances and the crossing open.
  const umbrellas=batch(scene,parasol(),new T.MeshStandardMaterial({
    roughness:.91,vertexColors:true,side:T.DoubleSide}),640)
  for(const [j,s] of [151,157,184,189,241,256,277,281,310,317,350,354,381,390].entries()){
    terrace(offset(point(s,-19.35),0),j,box,umbrellas.add,shade.add)
  }
  umbrellas.commit()
  // Gardens across the head of the service road frame the gap between
  // the two corner buildings without closing the through pavement.
  for (const [x,z] of [[24,-105],[33,-104],[43,-106],[53,-105],[53,-123],[54,-132],[39,-125],[30,-125]]) {
    const root=offset(new V(x,0,z),0)
    const h=8+2*Math.sin(x*z)
    shade.add(root(0,0),3.6,3.62,3.82,.63)
    box(root(0,.17),0,3.66,.49,3.66,0x8e7b63)
    box(root(0,.42),0,3.43,.08,3.43,0x413531)
    if (grove) trees[x%2].add(root(0,.44+h/2),z*.5,6.9,h,7.3,0xdec98a)
    if (hedges) for(const k of [-1,1]){
      hedges.add(root(1.24*k,.85),rightAngle,3.61,1.11,1,0xdfd7a3)
      hedges.add(root(0,.85,1.24*k),0,3.61,1.22,1,0xc4dd9a)
    }
  }
  marina(scene,west,north,box,glow,rand)
  promenadeFans(scene,box,shade.add)
  shade.commit(scene)
  for (const walls of panels.values()) walls.commit(scene,glass)
  signs.commit(scene,lights)
  hedges?.commit()
  leaves?.commit()
  for (const group of [trim,poles,hot,lens,...trees]) group.commit()
}

type Add = ReturnType<typeof batch>['add']
// Leave gaps by the crossings and place the audience behind the concrete
// barrier. Share the circuit's swaying spectator mesh and its daylight shader.
function promenadeFans(scene:T.Scene,box:Add,shade:ReturnType<typeof pavementShade>['add']) {
  const shirts=['#243f4b','#dac3a0','#283449','#af3921','#53778b','#c1baae','#c48c36']
  const material=crowdMaterial()
  for(const side of [-1,1]){
    const group=crowdSection(7326+side)
    const stands=side===1?[148,168,185,202,237,258,275,296,328,353,369,399]:[155,179,196,228,246,293,328,374]
    for(const [i,s] of stands.entries()){
      const count=3+(i*7%5)
      for(let j=0;j<count;j++){
        const p=point(s+j*.82,side*(12.52+.21*Math.sin(i+4*j)))
        group.seat({offset:0,shirt:shirts[(5*j+i)%shirts.length],cap:j%3===0,standing:true,
          skin:['#c19072','#93624b','#d5a07e'][(i+j)%3],hair:j%4?'#2e2825':'#8d6240',
          cheer:(7*i+13*j)%29/29},-side*p.x,-.08,-side*p.z,false)
      }
      if(side===1&&[1,5,7,10].includes(i)){
        const at=offset(point(s+1,15.4),course(s).heading)
        shade(at(0,0),1.5,5.32,1.34,.58)
        for(const z of [-2.4,2.4])box(at(0,1.42,z),0,.082,2.97,.082,steel)
        box(at(0,2.91),0,2.54,.14,5.16,ivory)
        box(at(0,2.78),0,2.51,.17,5.12,i%4===1?0x264e53:0x82362d)
        box(at(.02,.52),0,.71,1.14,4.7,0x443b35)
        box(at(.02,1.11),0,1.13,.078,4.89,0x99704f)
        for(let j=-4;j<=4;j++){
          box(at(-.49,1.02,j*.48),0,.11,.083,.41,bronze)
          box(at(-.89,2.99,j*.552),0,.73,.041,.22,0xa98a5a)
        }
        for(const k of [-1,1]){
          box(at(.16,1.43,k*1.66),0,.51,.57,.72,steel)
          box(at(.16,1.74,k*1.66),0,.57,.063,.77,ivory)
          box(at(-.13,1.43,k*1.66),0,.071,.163,.39,bronze)
        }
        for(const k of [-1,1]) box(at(.94,2.64,k*.81),0,.059,.28,.062,bronze)
        box(at(.94,1.89),0,.11,1.42,2.24,steel)
        for(let j=0;j<5;j++) box(at(.88,2.38-j*.22),0,.031,.039,j===0?1.73:1.13,ivory)
      }
    }
    const crowd=group.build(material)
    crowd.rotation.y=side===1?Math.PI:0
    crowd.visible=true
    crowd.name='Harbour spectators'
    scene.add(crowd)
  }
}

function marina(scene: T.Scene, west: number, north: number, box: Add, glow: Add, rand: () => number) {
  basin(scene,west,north)
  const rings=batch(scene,new T.TorusGeometry(.34,.078,6,24).rotateY(rightAngle),
    new T.MeshStandardMaterial({roughness:.56}),1200)
  const timber=0x996748
  // Leave a gate in the balustrade at each floating pontoon.
  for(let z=-436;z<100;z+=4) {
    const at=offset(new V(west-23.46,0,z),0)
    box(at(0,-.05),0,1.1,.29,3.974,0xc3b39d)
    box(at(0,.56,-2),0,.095,1.08,.075,steel)
    if([-93,-164,-237,-288].some(d=>Math.abs(z-d)<3))continue
    for(const y of [.46,.72,1.04])
      box(at(0,y),0,.072,.059,4.01,y>1?bronze:steel)
    if(z%32===0){
      box(at(-.62,-.76),0,.36,1.76,.44,0x312c2a)
      box(at(-.62,.22),0,.41,.24,.47,0xbeb2a1)
      box(at(.3,.63),0,.09,1.38,.11,steel)
      rings.add(at(.415,.94),0,1,1,1,0xf26426)
      for(const k of [-1,1]) box(at(.43,.94+k*.34),0,.16,.16,.128,ivory)
    }
    if(z%24===0){
      for(const k of [-1,1]) box(at(2,.13,k*.79),0,.56,.43,.11,steel)
      for(let i=0;i<4;i++)box(at(1.79+.138*i,.37),0,.119,.072,2.16,timber)
      for(const k of [-1,1])box(at(2.28,.62,k*.79),0,.064,.61,.08,steel)
      for(const y of [.66,.84])box(at(2.24,y),0,.069,.145,2.16,timber)
    }
  }
  rings.commit()
  const hullGeo=new T.SphereGeometry(.5,16,8)
  const vertices=hullGeo.attributes.position
  for(let i=0;i<vertices.count;i++){
    const z=vertices.getZ(i)
    vertices.setX(i,vertices.getX(i)*(1+.65*z))
  }
  hullGeo.computeVertexNormals()
  const hull=batch(scene,hullGeo,new T.MeshStandardMaterial({roughness:.34,metalness:.13}),1400)
  for (let i=0;i<33;i++) {
    const x = west-64-rand()*193
    const z = north+40+i*28+rand()*6
    if(Math.abs(z-north-176)<65 && x>west-157) continue
    const a = .4+rand()*.52
    const at = offset(new V(x,-1.41,z),a)
    const h = 13+rand()*15
    hull.add(at(0,.12),a,4.78,2.41,16,i%3?ivory:0x244255)
    hull.add(at(0,.74),a,4.52,1.45,15.8,ivory)
    box(at(0,1.66),a,3.12,.89,7.2,0x34444c)
    box(at(0,2.14),a,3.46,.19,7.71,ivory)
    box(at(0,h/2),a,.143,h,.143,ivory)
    for(const k of [-1,1]){
      box(at(k*.94,.5*h),a,.044,h-1.74,.044,steel,k*Math.atan(1.88/(h-1.74)))
      box(at(0,h*.47,k*3.05),a+rightAngle,.05,Math.hypot(6.1,h*.94-2),.05,bronze,
        -k*Math.atan(6.1/(h*.94-2)))
    }
    box(at(0,3.57,3.38),a,.16,.14,6.9,ivory)
    glow(at(0,h),a,.185,.162,.185,0xffae7b)
  }
  hull.commit()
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
