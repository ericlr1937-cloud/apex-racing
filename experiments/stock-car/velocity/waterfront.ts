import * as T from 'three'
import { road, yaw } from './line'

// The coast is straight from station 961. Keep all the shoreline work in
// station coordinates so the finish line and the hotel forecourts stay clear.
export async function waterfront(scene:T.Scene):Promise<void> {
  const start = 970
  const district = new T.Group()
  district.name = 'Harbour straight'
  district.position.copy(road(start))
  district.rotation.y = yaw(start)
  const loader = new T.TextureLoader()
  const [wall,windows] = await Promise.all(['precast_concrete_wall_diff_1k.jpg','facade-021a.jpg']
    .map(name => loader.loadAsync('/assets/'+name)))
  for(const tex of [wall,windows]) {
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 4
  }
  wall.wrapS=wall.wrapT=T.RepeatWrapping
  wall.repeat.set(4,2)
  const limestone = new T.MeshStandardMaterial({roughness:.82,map:wall})
  const fluted = new T.MeshStandardMaterial({roughness:.53,metalness:.14,map:windows})
  const glazing = new T.MeshStandardMaterial({roughness:.19,metalness:.52})
  const metal = new T.MeshStandardMaterial({roughness:.44,metalness:.35})
  const stucco = new T.MeshStandardMaterial({roughness:.76})
  const strip = new T.MeshBasicMaterial({color:new T.Color(2.12,1.31,.79)})
  const cube = new T.BoxGeometry()
  const round = new T.CylinderGeometry(.5,.5,1,28)
  const tube = new T.CylinderGeometry(.5,.5,1,8)
  const up = new T.Vector3(0,1,0)
  const pos = (x:number,y:number,s:number) => new T.Vector3(x,y,start-s)
  const paint = 0xd5cbb3, teal=0x435c62, slate=0x3c4246, copper=0x97673e
  let seed=9021
  const rand=()=>(seed=seed*48271%2147483647)/2147483647
  const pick=(values:number[])=>values[Math.floor(rand()*values.length)]
  const batches = new Map<string,{
    geo:T.BufferGeometry,mat:T.Material,cast:boolean,transforms:T.Matrix4[],colors:T.Color[]
  }>()
  function add(geo:T.BufferGeometry,mat:T.Material,at:T.Vector3,size:T.Vector3,
    rotation:T.Quaternion,color:number,cast=false) {
    const key = [geo.id,mat.id,+cast].join('/')
    let group=batches.get(key)
    if(!group) {
      group={geo,mat,cast,transforms:[],colors:[]}
      batches.set(key,group)
    }
    group.transforms.push(new T.Matrix4().compose(at,rotation,size))
    group.colors.push(new T.Color(color))
  }
  function box(x:number,y:number,s:number,w:number,h:number,d:number,color:number,
    mat:T.Material=stucco,cast=false,geo:T.BufferGeometry=cube,spin=0) {
    add(geo,mat,pos(x,y,s),new T.Vector3(w,h,d),new T.Quaternion().setFromAxisAngle(up,spin),color,cast)
  }
  function beam(a:T.Vector3,b:T.Vector3,r:number,color:number,cable=false) {
    const axis=b.clone().sub(a)
    add(cable?tube:cube,metal,a.clone().lerp(b,.5),new T.Vector3(r,axis.length(),r),
      new T.Quaternion().setFromUnitVectors(up,axis.normalize()),color)
  }

  // Container gantries. Two rail trucks, a braced portal with a trolley
  // between its girders, and separate landward and waterward cable stays.
  function crane(s:number,scale:number,red:number) {
    const p=(x:number,y:number,z:number)=>pos(-137+x*scale,y*scale,s+z*scale)
    const girder=(a:T.Vector3,b:T.Vector3,r:number,color=red)=>beam(a,b,r*scale,color)
    for(const side of [-1,1]) {
      const z=side*5.4
      for(const foot of [-1,1]) {
        const x=foot*10
        box(-137+x*scale,1.9,s+z*scale,2.25*scale,1.55,5.9*scale,slate,metal)
        girder(p(x,2,z),p(foot*7.5,25,z),1.37)
        girder(p(x,2,z),p(x,2,-z),.7)
        girder(p(foot*7.5,25,z),p(1.8,42,z*.32),.92)
        girder(p(foot*7.5,25,z),p(foot*10,13,-z),.48)
      }
      girder(p(-17,25,z),p(35,25,z),1.19)
      girder(p(-17,27,z),p(35,27,z),.56,paint)
      for(let j=0;j<17;j++) {
        const x=-16+j*3
        girder(p(x,25,z),p(x+1.5,27,z),.21,paint)
        girder(p(x+1.5,27,z),p(x+3,25,z),.21,paint)
      }
      for (const x of [-16,20,34]) beam(p(1.8,42,z*.32),p(x,27,z),.14,slate,true)
      for (const x of [20,28]) beam(p(x,25,z*.43),p(x,11,z*.29),.085,slate,true)
    }
    girder(p(1.8,42,-2),p(1.8,42,2),1.17)
    girder(p(35,25,-5.4),p(35,25,5.4),.94)
    box(-137-12*scale,28.64*scale,s,8*scale,3.65*scale,8.5*scale,paint)
    box(-137+20*scale,24*scale,s,3.6*scale,2.7*scale,3.5*scale,teal,glazing)
    box(-137+24*scale,11*scale,s,8.5*scale,.57,3.5*scale,0xd48d2c,metal)
  }
  box(-223,-.43,1270,208,2.98,620,0x8e8b79,limestone)
  box(-119,0,1270,1.2,2.21,620,0x5d5b50)
  for(let i=0;i<69;i++) box(-118.23,.1,965+i*8.9,.58,2.82,.92,slate)
  crane(1032,.92,0x9a3e24)
  crane(1081,1.06,0x9a3e24)
  crane(1301,1.14,0xaf4e2d)
  crane(1345,.87,0x945235)
  for (const section of [980,1236,1392]) {
    for(let row=0;row<4;row++) for(let col=0;col<10;col++) {
      const tiers=1+Math.floor(rand()*4)
      for(let j=0;j<tiers;j++) {
        box(-164-row*3,2.34+2.61*j,section+col*6.37,2.49,2.54,6.14,
          pick([0x9c3c22,0x3c565c,0x66493e,0x747873,0x4c6875,0x994e33]),metal)
      }
    }
  }
  for(let j=0;j<6;j++) {
    const s=1124+j*9.35
    box(-153,11.4,s,8.5,21,8.5,0xb2ac99,stucco,false,round)
    box(-153,22,s,8.81,.69,8.81,slate,metal,false,round)
    box(-153,23,s,2.85,2.25,2.85,0x777467,metal,false,round)
  }
  box(-153,24,1147,2.92,1.12,53,0x676561,metal)
  for(let i=0;i<23;i++) {
    const x=-208-rand()*45,s=976+i*26.5,h=7+rand()**2*49
    const w=21+rand()*17,d=17+rand()*9
    const levels=Math.ceil(h/43)
    for(let j=0;j<levels;j++) box(x,(j+.5)*h/levels,s,w-j*4,h/levels,d-j*3,
      pick([0x818c93,0xbc9a77,0xa4aba8,0xe1d0ba]),fluted,false,i%3 ? cube : round)
    box(x,h+1.93,s,w*.58,4.2,d*.6,0x656767,metal,false,round)
    if (i%5===2) box(x,h+10,s,.66,16,.66,slate,metal)
  }

  // Cylindrical hotel wings with separate curtain wall, white floor slabs
  // and guard rails. Rooms alternate opaque blinds with clear sea views.
  function hotel(x:number,s:number,levels:number,rx:number,rz:number,stone:number) {
    const floor=3.43,h=levels*floor
    box(x,2.13,s,rx*2+2.4,4.54,rz*2+4,0xb0a696,limestone,true)
    box(x,4.5+h/2,s,rx*2-1.2,h,rz*2-1.2,0x395059,glazing,true,round)
    for (let j=0;j<=levels;j++) {
      const y=4.51+j*floor
      box(x,y,s,rx*2+1.6,.31,rz*2+1.6,stone,stucco,false,round)
      box(x,y+.65,s,rx*2+1.35,.74,rz*2+1.35,0x53666a,glazing,false,round)
      box(x,y+1.08,s,rx*2+1.4,.078,rz*2+1.4,paint,metal,false,round)
    }
    for(let k=0;k<28;k++) {
      const a=k*2*Math.PI/28
      const c=Math.cos(a),sn=Math.sin(a)
      const sx=x+c*(rx-.5),sz=s+sn*(rz-.5)
      box(sx,4.5+h/2,sz,.16,h,.16,k%4===0 ? stone : slate,metal)
      if (c>.25) continue
      for (let j=0;j<levels;j++) {
        if(rand()<.58) continue
        const y=4.51+j*floor
        box(x+c*(rx-.41),y+2.11,s+sn*(rz-.41),.14,1.95,1.36,
          pick([0x7e7b70,0x536970,0x777d78,0x927f62]),glazing,false,cube,a)
      }
    }
    box(x,6.17+h,s,rx*1.56,3.4,rz*1.43,0x516062,glazing,false,round)
    box(x,7.97+h,s,rx*1.65,.23,rz*1.53,stone,stucco,false,round)
    box(x-rx-1.25,2.08,s,1.49,4.08,rz*1.85,teal,glazing)
    box(x-rx-3,3.74,s,5.8,.41,rz*1.25,stone,metal,true)
    for (const side of [-1,1]) {
      box(x-rx-5.34,1.92,s+side*rz*.52,.29,3.84,.29,copper,metal,true,tube)
      box(x-rx-1.99,1.97,s+side*1.5,.09,3.52,.09,paint,metal)
      const end=s+side*(rz+2.02)
      box(x,2.06,end,rx*1.83,3.72,.15,teal,glazing)
      for(let j=0;j<=12;j++) {
        box(x+(j-6)*rx*.148,2.06,end+side*.18,.105,3.81,.28,copper,metal)
      }
      box(x,3.91,end+side*.29,rx*2.18,.19,.83,stone)
    }
    box(x-rx-4.23,3.51,s,.12,.055,rz,0xffffff,strip)
    for(let i=0;i<7;i++) box(x-rx-2.08,2,s+(i-3)*rz*.26,.12,4,.12,slate,metal)
  }

  function pavilion(s:number,length:number,floors:number,accent:number) {
    const x=32.4
    const h=3.84*floors
    box(x,h/2,s,19,h,length,teal,glazing,true)
    for(let i=0;i<=floors;i++) {
      box(x,i*3.84,s,22.1,.37,length+2.35,paint,stucco,true)
      if(i<1) continue
      box(x-10.88,i*3.84+.61,s,.15,.78,length+2.05,0x455961,glazing)
      box(x-10.88,i*3.84+1.03,s,.17,.065,length+2.05,accent,metal)
    }
    const count=Math.floor(length/2.88)
    for(let j=0;j<=count;j++) {
      const station=s+length*(j/count-.5)
      box(x-9.68,h/2,station,.35,h,.13,accent,metal)
      if(j%3===0) {
        box(x-10.71,h/2,station,.51,h,.31,paint,stucco,true)
        for(let k=0;k<5;k++) box(x-10.09,h/2,station+.33+k*.24,.57,h,.094,accent,metal)
      }
    }
    box(x+2,h+1.92,s,12.5,3.84,length*.65,0x8b8b7f,limestone)
    for(const side of [-1,1]) {
      const end=s+side*(length/2+.09)
      for(let j=0;j<=12;j++) {
        const sx=x+(j-6)*1.55
        box(sx,h/2,end,.11,h,j%3===0 ? .8 : .24,accent,metal)
        if(j===12)continue
        for(let k=0;k<floors;k++) {
          if ((j+k*11)%5<2)
            box(sx+.78,k*3.84+2.86,end,1.42,1.65,.16,0x778588,glazing)
        }
      }
      box(x-10.1,1.75,s+side*length*.365,6.9,3.5,1.52,paint,limestone,true)
      box(x-12.73,3.58,s+side*length*.29,4.34,.34,length*.29,accent,metal,true)
    }
  }

  // The course sidewalk finishes at x=15. The apron meets it and covers
  // the 15 cm step down to the terrain under the hotel lobbies.
  box(85,-.185,1289,140,.367,564,0xa5a394,limestone)
  for (let i=0;i<42;i++)
    box(21.8,-.001,1007+i*12,13.55,.001,.032,slate)
  pavilion(1019,21,2,0x856143)
  hotel(38,1050,9,11.9,14.5,paint)
  hotel(61,1098,15,14.8,17.7,0xc9c2b3)
  pavilion(1114,51,3,0x776048)
  pavilion(1155,23,1,slate)
  // Nothing projects into the finishing gantry's 60 m clearing.
  pavilion(1259,45,3,copper)
  hotel(42,1313,16,13.6,17.1,paint)
  hotel(68,1331,11,10.6,12.7,0xacb2ad)
  pavilion(1370,48,2,slate)
  // Twin pitched roofs and cable stays over the ferry concourse.
  for (const stop of [1358,1382]) {
    box(32.4,15.62,stop,.43,15.9,.43,paint,metal,true,tube)
    for (const side of [-1,1]) {
      const a=pos(32.4,23.22,stop),b=pos(32.4+side*13,9.93,stop)
      beam(a,b,.136,slate,true)
      beam(pos(32.4,15,stop),b,.41,paint)
      box(32.4+side*13,9.91,stop,.32,.32,23.76,paint,metal)
      for (const wing of [-1,1]) {
        beam(pos(32.4,15,stop+wing*10.8),pos(32.4+side*13,9.93,stop+wing*10.8),.38,paint)
        beam(a,pos(32.4+side*13,9.93,stop+wing*10.8),.09,slate,true)
      }
      add(cube,stucco,pos(32.4+side*6.5,12.46,stop),new T.Vector3(13.96,.22,23.55),
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-side*.372),paint,true)
    }
  }
  pavilion(1428,36,4,0x80634a)
  hotel(43,1481,7,13.9,12.9,paint)
  for(let i=0;i<10;i++) {
    const x=92+rand()*34,s=986+i*54,h=22+rand()*52
    box(x,h/2,s,32,h,31,0xc0c1b6,fluted)
    box(x,h+.46,s,32.8,.95,32.3,paint)
    box(x+2,h+2.1,s,22,3.3,16.8,slate)
  }

  // A single lofted hull section narrows to a raised bow. Moored boats
  // have their sails furled. The boats in the channel carry sail.
  const hull=new T.BufferGeometry(),vertices:number[]=[],indices:number[]=[]
  const stations=[[-4.1,1.14],[-3,1.47],[-.5,1.58],[1.9,1.34],[3.5,.68],[4.75,.04]]
  stations.forEach(([z,w],j)=>{
    const y=.86+.016*z*z
    vertices.push(-w,y,-z,-w*.64,-.22,-z,w*.64,-.22,-z,w,y,-z)
    if(j)for(let k=0;k<4;k++){
      const a=(j-1)*4+k,b=(j-1)*4+(k+1)%4
      indices.push(a,a+4,b,b,a+4,b+4)
    }
  })
  indices.push(0,1,2,0,2,3,20,22,21,20,23,22)
  hull.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  hull.setIndex(indices)
  hull.computeVertexNormals()
  const sail=new T.BufferGeometry()
  sail.setAttribute('position',new T.Float32BufferAttribute([0,2,0,0,11.6,0,.2,2.31,3.8],3))
  sail.setIndex([0,1,2])
  sail.computeVertexNormals()
  const canvas=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.84})
  function yacht(x:number,s:number,q:number,open:boolean) {
    const p=(dx:number,y:number,ds:number)=>pos(x+q*dx,y*q,s+ds*q)
    const color=pick([0xd5cbb3,0xc5c2ad,0x28485b,0xf3ede2,0x8c3427])
    box(x,0,s,q,q,q,color,canvas,false,hull)
    box(x,1.04*q,s,2.52*q,.51*q,5.89*q,paint,stucco,false,round)
    box(x,1.48*q,s,1.93*q,.55*q,3.37*q,teal,glazing,false,round)
    box(x,1.77*q,s,2.13*q,.13*q,3.6*q,paint)
    beam(p(0,1.74,0),p(0,12,0),.105,paint,true)
    beam(p(-1,7.7,0),p(1,7.7,0),.064,paint)
    beam(p(0,2.1,0),p(0,2.3,-3.8),.19,open ? paint : teal)
    for(const dir of [-1,1]){
      beam(p(0,11.75,0),p(0,1.11,dir*4),.036,slate,true)
      beam(p(0,11.75,0),p(dir,7.7,0),.028,slate,true)
      beam(p(dir,7.7,0),p(dir*1.42,1,0),.028,slate,true)
    }
    if(open) {
      box(x,0,s,q,q,q,0xffebc5,canvas,false,sail)
      box(x,.05,s,q,.92*q,q*.94,paint,canvas,false,sail,Math.PI)
    }
  }
  for(const centre of [1236,1324,1414,1487]){
    box(-24,.18,centre,17.5,.5,1.73,0x655541)
    box(-32,.18,centre,1.7,.5,47,0x705c48)
    for(let j=-3;j<=3;j++) {
      const s=centre+j*7.45
      box(-31.52,.62,s,.29,1.82,.29,slate,metal,false,tube)
      box(-31.52,1.57,s,.32,.18,.32,paint,metal,false,tube)
    }
    for(const offset of [-17,-6,6,17]) {
      yacht(-34.7,centre+offset,.75+rand()*.31,false)
      if(offset!==-6)yacht(-29.23,centre+offset,.68+rand()*.35,false)
    }
  }
  yacht(-58,1296,1.39,true)
  yacht(-79,1374,1.1,true)
  yacht(-48,1453,1.54,true)
  yacht(-68,1523,1.92,true)
  for(const s of [1214,1287,1367,1454,1510]){
    box(-20,1.81,s,.45,4.1,.45,slate,metal,false,tube)
    for(let i=0;i<3;i++)box(-20,2.6+i*.74,s,.72,.74,.72,i===1?paint:0xa73320,metal,false,tube)
    box(-20,4.62,s,.44,.4,.44,0xffffff,strip,false,tube)
  }

  // A stone mole and a tapered harbour light break up the horizon
  // without placing anything across the end of the racing surface.
  box(-68,.22,1545,100,1.52,7.5,0x665c4c,limestone)
  const rock=new T.DodecahedronGeometry(.5)
  for(let j=0;j<55;j++)box(-119+j*1.78,.4,1541+rand()*2,3+rand()*3,1+rand()*2.13,4,
    pick([0x60564a,0x433e37,0x776755]),stucco,false,rock,rand()*3)
  const tower=new T.CylinderGeometry(1.8,3.2,15,18)
  box(-27,8.4,1545,1,1,1,0xe3d6b9,stucco,false,tower)
  box(-27,12.8,1545,4.46,2.15,4.46,0x963628,metal,false,round)
  box(-27,16,1545,5.23,.52,5.23,slate,metal,false,round)
  box(-27,17.65,1545,3.46,2.93,3.46,teal,glazing,false,round)
  box(-27,19.81,1545,1,1,1,0x92351f,metal,false,new T.ConeGeometry(2.58,1.8,16))
  for(let j=0;j<14;j++){
    const a=2*Math.PI*j/14
    box(-27+2.47*Math.sin(a),16.74,1545+2.47*Math.cos(a),.09,1.17,.09,slate,metal)
  }
  box(-27,17.26,1545,1,1,1,slate,metal,false,new T.TorusGeometry(2.47,.064,6,24).rotateX(Math.PI/2))
  const ridge=new T.IcosahedronGeometry(.5,1)
  for(let i=0;i<24;i++) {
    const x=-330+i*26,h=38+rand()*56
    box(x,-3,1640+rand()*27,88,h,69,pick([0x414943,0x494536,0x383a34]),stucco,false,ridge,rand())
  }
  hotel(45,1543,12,13,16,0xb6b3a5)
  for(const {geo,mat,transforms,colors,cast} of batches.values()) {
    const mesh=new T.InstancedMesh(geo,mat,transforms.length)
    transforms.forEach((matrix,i)=>{
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,colors[i])
    })
    mesh.castShadow=cast
    mesh.receiveShadow=mat!==strip
    district.add(mesh)
  }
  scene.add(district)
}
