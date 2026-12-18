import * as T from 'three'

type Add = (p:T.Vector3, yaw:number, w:number, h:number, d:number, color:number, roll?:number) => void
type At = (x:number, y:number, z?:number) => T.Vector3
const brass = 0xb79463, iron = 0x293136, cream = 0xe6d6b7

// The moving sun shadow only covers a small patch of the race. Bake soft
// contact at the foot of the arcade and furniture in a single pavement mesh.
export function pavementShade() {
  const positions:number[]=[], density:number[]=[], indices:number[]=[]
  function add(p:T.Vector3,w:number,d:number,fade:number,strength:number) {
    const i=positions.length/3
    for (const t of [0,.36,1]) {
      for (const x of [-1,1]) for (const z of [-1,1]) {
        positions.push(p.x+x*(w/2+fade*t),-.08,p.z+z*(d/2+fade*t))
        density.push(strength*(t===0 ? 1 : t===1 ? .36 : 0))
      }
    }
    indices.push(i,i+1,i+2,i+2,i+1,i+3)
    for(const j of [i,i+4]) for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]]) {
      indices.push(j+a,j+a+4,j+b, j+b,j+a+4,j+b+4)
    }
  }
  function commit(scene:T.Scene) {
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    const colors=new Float32Array(density.length*4)
    for(let i=0;i<density.length;i++) colors[4*i+3]=density[i]
    geo.setAttribute('color',new T.BufferAttribute(colors,4))
    geo.setIndex(indices)
    const shade=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
    shade.name='Arcade and promenade contact'
    scene.add(shade)
  }
  return {add,commit}
}

type Shade=ReturnType<typeof pavementShade>['add']

// Lots on the east pavement face -X. Keep the projecting elements inside
// the existing colonnade and leave a clear pedestrian passage under them.
export function arcade(at:At, lot:number, w:number, d:number, h:number, cut:number,
  box:Add, glow:Add, shade:Shade, plant?:Add) {
  const front=-w/2, roof=5.75+h
  shade(at(-.75,0),w+1.5,d,5.5,.63)
  box(at(front-2.81,5.1),0,.34,.21,d*.47,iron)
  box(at(front-2.83,3.26),0,.37,.077,d*.47,brass)
  for(let j=-2;j<=2;j++) {
    const z=(d-.95)*j/4
    const p=at(front-2.26,0,z)
    shade(p,.82,.8,.92,.6)
    box(at(front-2.26,.92,z),0,.79,.075,.77,brass)
    box(at(front-2.26,4.91,z),0,.82,.33,.82,iron)
    for(const y of [1.55,3.66]) box(at(front-2.61,y,z),0,.11,.08,.25,brass)
    box(at(front-2.61,2.61,z),0,.083,2.14,.18,iron)
    glow(at(front-2.664,2.61,z),0,.028,1.88,.065,0xfadc90)
  }
  const cloth=[0x24504a,0x92382d,0x344450,0x287076,0x803526][lot%5]
  for(const end of [-1,1]){
    const z=end*(d-.95)*.375, width=(d-.95)*.25-.64
    // Two canvas wings either side of the entrance. A narrow welt follows
    // the slope of the roof, with a folded piping edge below the valance.
    box(at(front-1.56,4.29,z),0,3.14,.089,width,cloth,.32)
    box(at(front-3.04,3.6,z),0,.089,.41,width,cloth)
    box(at(front-3.09,3.46,z),0,.025,.048,width,cream)
    for(let j=0;j<5;j++) {
      const strip=z+(j-2)*width*.2
      const band=lot%3===1 ? .38 : .052
      box(at(front-1.58,4.34,strip),0,3.14,.02,band,cream,.32)
      box(at(front-3.09,3.61,strip),0,.018,.403,band,cream)
    }
  }
  // A low plinth and a canopy soffit run around both returns. The side
  // windows previously had no physical frames at all in the long lens.
  for(const k of [-1,1]){
    const z=k*d/2
    box(at(0,.21,z),0,w,.58,.22,iron)
    box(at(0,.52,z),0,w,.058,.27,brass)
    for(let i=-2;i<=2;i++) {
      const x=i*(w-.55)/4
      box(at(x,2.84,z),0,.26,4.75,.29,iron)
      box(at(x,2.84,z+k*.154),0,.046,4.72,.031,brass)
    }
    box(at(0,5.13,z),0,w,.17,.69,iron)
    glow(at(0,5.02,z+k*.22),0,w-.24,.042,.068,0xffd899)
  }
  if ((lot%3)===0) {
    // Fluted bronze returns on the corner hotel, including the first
    // exposed bay looking back from the braking zone.
    for(const k of [-1,1]) {
      for(let j=0;j<6;j++) {
        const z=k*(d/2-cut-.23-j*.47)
        box(at(front-.23,5.75+h/2,z),0,.52,h,.116,brass)
        box(at(front+cut+.23+j*.47,5.75+h/2,k*d/2),0,.11,h,.94,brass)
      }
    }
    for (let y=5.91;y<roof;y+=h/Math.round(h/3.65)) {
      box(at(front-.22,y),0,.59,.205,d-2*cut,iron)
      box(at(0,y,-d/2),0,w-2*cut,.205,.46,iron)
    }
    return
  }
  // Wrap the corners of the residential terraces. The soffit, rail,
  // planting troughs and narrower champagne edge all have real depth.
  const floor=h/Math.round(h/3.65)
  const parapet=lot%3===1 ? 0xd6c6a9 : 0xac9278
  for(let i=0;i<6 && i*floor<h-2;i+=(lot%3===1?1:2)){
    const y=5.92+i*floor
    const edge=d/2-cut, length=w-2*cut
    box(at(front-.69,y),0,1.47,.31,2*edge,parapet)
    box(at(front-1.36,y+.25),0,.11,.26,2*edge,iron)
    box(at(front-1.33,y+1.18),0,.083,.084,2*edge,brass)
    for(let k=-6;k<=6;k++)
      box(at(front-1.33,y+.77,k*edge/6),0,.043,.86,.053,iron)
    for(const k of [-1,1]){
      const z=k*(d/2+.69)
      box(at(0,y,z),0,length,.31,1.47,parapet)
      box(at(0,y+.25,z+k*.67),0,length,.26,.11,iron)
      box(at(0,y+1.18,z+k*.64),0,length,.084,.083,brass)
      for(let j=-4;j<=4;j++)
        box(at(j*length/8,y+.77,z+k*.64),0,.053,.86,.043,iron)
      // The outer miter meets the perpendicular edges at 45 degrees.
      const corner=at(front+cut*.5-.36,y,k*(d/2-cut*.5+.36))
      const yaw=-k*Math.PI/4
      box(corner,yaw,Math.SQRT2*(cut+1.42),.318,1.05,parapet)
      box(at(front+cut*.5-.68,y+.28,k*(d/2-cut*.5+.68)),
        yaw,Math.SQRT2*(cut+1.36),.44,.19,iron)
      box(at(front+cut*.5-.67,y+1.18,k*(d/2-cut*.5+.67)),
        yaw,Math.SQRT2*(cut+1.33),.084,.082,brass)
      if(cut) for(const u of [.25,.5,.75]) {
        box(at(front-1.33+(cut+1.33)*u,y+.77,k*(d/2-cut+(cut+1.33)*u)),
          yaw,.06,.85,.053,iron)
      }
      const center=k*(edge*.56+.92*Math.sin(i*3.1+k))
      box(at(front-.94,y+.4,center),0,.83,.48,edge*.57,0x42433c)
      if(plant) {
        for(let j=0;j<3;j++){
          const scale=.78+.27*Math.sin(i*5+k*7+j*3)
          plant(at(front-1.16-j*.11,y+.62+.08*j,center+(j-1)*edge*.176),
            Math.PI/2,.31*edge,scale,1,[0xb9d090,0xc1bb71,0x8eaa69][j],.2*k)
        }
      }
    }
  }
}

export function parasol() {
  const geo=new T.CylinderGeometry(.028,.5,1,8,1,true).toNonIndexed()
  const colors=new T.BufferAttribute(new Float32Array(3*geo.attributes.position.count),3)
  for(let i=0;i<colors.count;i++) {
    const f=Math.floor(i/6)%2 ? .82 : 1
    colors.setXYZ(i,f,f,f)
  }
  geo.setAttribute('color',colors)
  return geo
}

// Use cutouts from the overhead photograph as small secondary crowns.
// A soft fold in each cluster keeps it legible from above and from the road.
export function branches() {
  const geo=new T.PlaneGeometry(1,1,2,2)
  const {position,uv}=geo.attributes
  const colors=new T.BufferAttribute(new Float32Array(3*position.count),3)
  for(let i=0;i<uv.count;i++) {
    const u=uv.getX(i),v=uv.getY(i)
    uv.setXY(i,.503+.494*u,.004+.49*v)
    position.setZ(i,(.5-v)*.76+.21*(1-2*Math.abs(u-.5)))
    const light=.65+.6*v
    colors.setXYZ(i,1.18*light,light,.86*light)
  }
  geo.setAttribute('color',colors)
  return geo
}

// The overhead crown must sit inside the lateral branches. A full-width
// cap leaves a thin projecting line in the road-level telephoto shot.
export function insetCrown(geo:T.BufferGeometry) {
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++) {
    if(uv.getY(i)>.5) continue
    const x=position.getX(i),z=position.getZ(i)
    position.setXYZ(i,x*.71,.37-.24*(x*x+z*z),z*.71)
  }
  return geo
}

export function terrace(at:At,index:number,box:Add,canopy:Add,shade:Shade) {
  const tone=[0x244e51,0xe3cfaa,0xb95132,0xe3cfaa][index%4]
  const timber=0x966547
  shade(at(0,0),1.55,2,1.7,.45)
  box(at(0,1.38),0,.079,2.94,.079,iron)
  canopy(at(0,2.64),index*.72,3.48,.74,3.48,tone)
  box(at(0,3.05),0,.15,.105,.15,brass)
  for(let j=-3;j<=3;j++) {
    box(at(0,.79,j*.134),0,1.38,.067,.119,timber)
    for(const k of [-1,1])
      box(at(j*.18,.405,k*.92),0,.167,.079,.43,timber)
  }
  for(const k of [-1,1]) {
    box(at(k*.49,.33),0,.11,.86,.66,iron)
    for(const j of [-1,1]) box(at(k*.49,.144,j*.92),0,.093,.48,.36,iron)
  }
}
