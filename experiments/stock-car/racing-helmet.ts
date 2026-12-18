import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stamp } from './track'

const { PI, cos, sin, abs } = Math
const { lerp, smoothstep } = T.MathUtils

// Both GLBs batch the driver by finish. A visor shares its material with
// mirrors and buttons, and the suit shares its finish with the helmet trim.
// Select complete, disconnected parts inside the original helmet envelope.
// This runs once per GLB, prior to cloning the cars for the film.
export function removeBakedHelmet(driver: T.Object3D) {
  driver.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const finish = o.material.name.replace(/^Driver_/, '')
    if (finish === 'Ceramic') {
      o.visible = false
      return
    }
    if (!['Carbon', 'Intake', 'Pearl', 'Titanium', 'Visor'].includes(finish)) return
    const g: T.BufferGeometry = o.geometry
    const p = g.getAttribute('position'), idx = g.getIndex()!
    const parent = Uint32Array.from({ length: p.count }, (_, k) => k)
    const root = (k: number) => {
      while (parent[k] !== k) k = parent[k] = parent[parent[k]]
      return k
    }
    for (let i = 0; i < idx.count; i += 3) {
      const a = root(idx.getX(i))
      parent[root(idx.getX(i + 1))] = a
      parent[root(idx.getX(i + 2))] = a
    }
    const keep = new Uint8Array(p.count)
    // The separate neck cap is black ('Intake') and sits below the chin vents.
    const bottom = finish === 'Intake' ? .626 : .576
    for (let k = 0; k < p.count; k++) {
      if (abs(p.getX(k)) > .148 || p.getY(k) < bottom || p.getY(k) > .875 ||
          p.getZ(k) < -.132 || p.getZ(k) > .19) keep[root(k)] = 1
    }
    const remaining: number[] = []
    for (let i = 0; i < idx.count; i++) {
      const k = idx.getX(i)
      if (keep[root(k)]) remaining.push(k)
    }
    if (remaining.length !== idx.count) o.geometry = g.clone().setIndex(remaining)
  })
}

// Millimetres in head space, looking down -Z. From the rolled lower edge
// through the chin, cheek, brow and crown: height, half-width, forward reach.
const profile = new T.CatmullRomCurve3([
  [-148, 94, 146], [-146, 103, 165], [-139, 110, 177], [-124, 114, 179],
  [-104, 119, 175], [-84, 124, 162], [-62, 127, 152], [-48, 129, 148],
  [-23, 131, 146], [7, 133, 145], [36, 133, 143], [52, 131, 140],
  [75, 124, 134], [104, 106, 118], [128, 78, 87], [143, 42, 47], [149, .08, .09],
].map(([y, w, f]) => new T.Vector3(y, w, f)), false, 'catmullrom', .46)

type Point = [number, number, number, number, number]
function shell(a: number, k: number, lift = 0): Point {
  const { x: y, y: width, z: front } = profile.getPoint(k / 16)
  const c = cos(a), s = sin(a)
  const jaw = 1 - smoothstep(k, 2, 8)
  const slope = 1.57 * smoothstep(k, 10, 16)
  const d = lift * cos(slope)
  const radius = c > 0 ? front : width * (1.1 - .17 * jaw)
  return [
    s * (width * (1 + (.04 + .18 * jaw) * c * c) + d),
    y + (1 - c) * 29 * (1 - smoothstep(k, 0, 7)) + lift * sin(slope),
    -c * (radius + d),
    .5 - a / (2 * PI), k / 16,
  ]
}

function tooling() {
  const paint: T.BufferGeometry[] = [], trim: T.BufferGeometry[] = []
  const rubber: T.BufferGeometry[] = [], metal: T.BufferGeometry[] = [], lens: T.BufferGeometry[] = []
  function skin(batch: T.BufferGeometry[], cols: number, rows: number,
    at: (u: number, v: number) => Point) {
    const xyz: number[] = [], uv: number[] = [], indices: number[] = []
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const [x,y,z,s,t] = at(i / cols, j / rows)
      xyz.push(x,y,z)
      uv.push(s,t)
      if (i === cols || j === rows) continue
      const p = j * (cols + 1) + i, q = p + cols + 1
      indices.push(p,p+1,q,q,p+1,q+1)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    batch.push(geo)
  }
  skin(paint, 96, 52, (u,v) => shell((1-2*u)*PI, 16*v))
  skin(rubber, 96, 5, (u,v) => shell((1-2*u)*PI, 1.16*v, 1.6*sin(PI*v)+.55))

  // A curved shield with a recessed rubber bed, a polished bevel and
  // narrow corners swept up toward the two pivots.
  function shield(batch: T.BufferGeometry[], margin: number, depth: number) {
    skin(batch, 72, 14, (u,v) => {
      const edge = 2*u-1, h = 2*v-1
      const a = -edge * (1.61 + margin/134 - .12*h**6)
      const taper = abs(edge)**3
      const low = 7.12 + 1.09*taper + .17*cos(5*a) - margin/26
      const high = 10.57 - .53*taper + margin/20
      const bulge = (1 - h*h) * (5.9 - taper*4.3)
      const [x,y,z] = shell(a, lerp(low, high, v), depth + bulge)
      return [x,y,z,u,v]
    })
  }
  shield(rubber, 6.3, 2.6)
  shield(trim, 3.5, 4.4)
  shield(lens, 0, 5.8)
  // A small pull tab just under the left edge of the shield.
  skin(trim,10,6,(u,v) => shell(-.84 - .174*u - .052*v,6.98+.64*v,2+6.9*sin(PI*u)**.4))
  skin(metal,7,2,(u,v) => shell(-.875 - .12*u,7.04+.084*v,9.1))

  // Each fastener has a dark seat, a tapered metal shoulder and a hex socket.
  function stud(a: number, k: number, depth: number, r: number) {
    const axis = new T.Vector3(sin(a), 0, -cos(a))
    const [x,y,z] = shell(a, k, depth)
    const origin = new T.Vector3(x,y,z)
    const rot = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), axis)
    function ring(batch: T.BufferGeometry[], back: number, face: number, lo: number, hi: number, sides = 28) {
      const g = new T.CylinderGeometry(r*face, r*back, r*(hi-lo), sides)
      const centre = origin.clone().addScaledVector(axis,r*(hi+lo)/2)
      batch.push(g.applyQuaternion(rot).translate(centre.x,centre.y,centre.z))
    }
    ring(rubber,1,.92,-.43,.09)
    ring(metal,.84,.78,.09,.23)
    ring(trim,.65,.65,.23,.25)
    ring(metal,.49,.42,.25,.32,6)
    ring(rubber,.22,.22,.32,.33,6)
  }
  for (const side of [-1,1]) {
    stud(side*1.568, 9.09, 8, 15.5)
    stud(side*1.11, 8.64, 11, 5.3)
    stud(side*2.13, 5.45, 4, 11.6)

    // Raised cheek ducts with a rolled rim and a shaded throat.
    for (let j=0; j<3; j++) {
      const centre = .46 + j*.123
      const duct = (u:number,v:number,d:number) =>
        shell(side*(centre + .116*v + .071*(u-.5)*(1-.46*(2*v-1)**6)),
          4.07 + .095*j + v*1.58, d)
      skin(trim, 7, 9, (u,v) => duct(u,v,1.1+3.1*sin(PI*v)**.34*sin(PI*u)**.33))
      skin(rubber, 4, 6, (u,v) => duct(.14+.72*u,.085+.83*v,4.05+.22*sin(PI*u)))
    }
    // Split frontal air inlet with three horizontal slats.
    const inlet = (u:number,v:number,d:number) =>
      shell(side*(.024 + u*(.251-.055*v)), 4.04 + .22*u + v*1.38, d)
    skin(trim,9,9,(u,v) => inlet(u,v,.8+3.3*sin(PI*u)**.31*sin(PI*v)**.29))
    skin(rubber,7,6,(u,v) => inlet(.072+.85*u,.09+.8*v,4.17))
    for (let j=1; j<=3; j++) {
      skin(trim,8,2,(u,v) => inlet(.07+.86*u,j*.204+.048*v+.056,4.4+1.27*v))
    }
    // The crown channels rise behind the leading lip, then blend back into
    // the shell. Keep the air gap visible from the frontal three-quarter view.
    const scoop = (u:number,v:number,d:number) =>
      shell(side*(.43+.27*v+(u-.5)*.36), 12.55+1.94*v+.11*u, d)
    skin(paint,12,10,(u,v) => scoop(u,v, (.6 + 9.2*sin(PI*u)**.54)*(1-v*v)))
    skin(rubber,12,3,(u,v) => scoop(u,0,.22+9.45*v*sin(PI*u)**.54))
    skin(trim,12,2,(u,v) => scoop(u,.018*v,.72+9.55*sin(PI*u)**.54))
  }
  // Low trailing ridge, following the crown instead of crossing the headrest.
  skin(trim,48,7,(u,v) => shell(PI+(u-.5)*2.56, 11.98+(.18+.69*sin(PI*u))*v-.26*sin(PI*u),
    .34 + 8.5*sin(PI*u)*sin(PI*v)**.43))
  const batch = (parts:T.BufferGeometry[]) => mergeGeometries(parts).scale(.001,.001,.001)
  return { body:batch(paint), edge:batch(trim), seals:batch(rubber), fittings:batch(metal), glass:batch(lens) }
}

type Paint = { main:number, stripe:number, rim:number, number?:number, road?:'classic'|'rally' }
const ink = (n:number) => '#' + n.toString(16).padStart(6,'0')
const signature = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('signature') === '1'

// Keep the graphic within the band seen above the cockpit lip. The visor
// hinges are at ±511,442 on this unwrapped shell. Only mirror the paint,
// then lay down the two race numbers the right way round.
function signaturePaint(id:81|16|'classic'|'rally') {
  const ivory='#fff5df', carbon='#111e2b', red='#dc1722'
  const width = id===81 || id===16 ? 2048 : 1024
  return stamp(width,width/2,g=>{
    g.scale(width/2048,width/2048)
    g.translate(1024,0)
    g.fillStyle=id===81?carbon:ivory
    g.fillRect(-1024,0,2048,1024)
    if(id===81){
      // Twill is subtle in a macro, disappearing into the base coat on a pan.
      const tile=document.createElement('canvas')
      tile.width=tile.height=16
      const c=tile.getContext('2d')!
      for(let x=0;x<4;x++) for(let y=0;y<4;y++){
        const warp=(x+y)%4<2
        c.fillStyle=warp?'#1d2938':'#0d1925'
        c.fillRect(x*4,y*4,warp?3:4,warp?4:3)
      }
      g.fillStyle=g.createPattern(tile,'repeat')!
      g.fillRect(-1024,0,2048,1024)
    }
    for(const side of [-1,1]){
      g.save()
      g.scale(side,1)
      if(id===81){
        // A rising disc on either temple and a third rolled over the brow.
        // The top pole wraps all the way around the texture at y=0.
        const disc=g.createLinearGradient(0,156,0,526)
        disc.addColorStop(0,'#ff8416')
        disc.addColorStop(.62,'#ff5b0b')
        disc.addColorStop(1,'#fa3321')
        g.fillStyle=disc
        g.beginPath()
        g.ellipse(626,340,218,197,-.13,0,2*PI)
        g.fill()
        g.beginPath()
        g.moveTo(-1,-1)
        g.lineTo(1025,-1)
        g.lineTo(1025,73)
        g.bezierCurveTo(510,73,274,138,-1,258)
        g.fill()
        g.strokeStyle=ivory
        g.lineWidth=8
        g.beginPath()
        g.moveTo(-1,280)
        g.bezierCurveTo(274,160,510,95,1025,95)
        g.stroke()
        // The stripe tracks the shield edge, cutting each sun just above
        // the fastener. The bottom of the chin echoes the painted crown.
        g.fillStyle=carbon
        g.fillRect(-1,350,1026,22)
        g.fillStyle=ivory
        g.fillRect(-1,357,1026,7)
        g.fillStyle='#ff5411'
        g.fillRect(-1,872,1026,152)
      }else if(id===16){
        // An angular white spear, widening into the white rear quarters.
        g.fillStyle=red
        g.beginPath()
        g.moveTo(-1,26)
        g.lineTo(990,26)
        g.lineTo(0,333)
        g.fill()
        g.beginPath()
        g.moveTo(-1,344)
        g.lineTo(1025,698)
        g.lineTo(1025,1024)
        g.lineTo(-1,1024)
        g.fill()
        g.strokeStyle=carbon
        g.lineWidth=12
        g.beginPath()
        g.moveTo(-1,325)
        g.lineTo(1025,679)
        g.stroke()
      }else if(id==='classic'){
        // Two oxblood stripes over the crown. The touring helmet is also
        // worn in the M4, so keep its side inscription model-independent.
        g.fillStyle='#9d1025'
        g.fillRect(22,0,111,1024)
        g.fillRect(891,0,111,1024)
        g.fillStyle=carbon
        g.fillRect(148,0,11,1024)
        g.fillRect(865,0,11,1024)
      }else{
        g.transform(1,-.32,0,1,0,0)
        g.fillStyle='#123c41'
        g.fillRect(-1,156,1026,240)
        g.fillStyle='#ffad15'
        g.fillRect(-1,415,1026,102)
      }
      g.restore()
      g.fillStyle=carbon
      g.font='italic 900 126px Arial, sans-serif'
      g.textAlign='center'
      g.textBaseline='middle'
      const mark=id==='classic'?'APEX':id==='rally'?'27':String(id)
      if(id==='classic') g.font='italic 900 57px Arial, sans-serif'
      g.fillText(mark,side*(id===81?532:640),id===81?277:id===16?393:456,id===81?122:167)
    }
  })
}

// Wrap the graphics in shell coordinates. The chin is at the centre
// of this drawing, with the driver number on each rear quarter.
function lacquer({main,stripe,rim,number}:Paint) {
  const size = number === 81 ? 2048 : 1024
  return stamp(size, size/2, g => {
    g.scale(size/2048,size/2048)
    g.translate(1024,0)
    g.fillStyle = ink(main)
    g.fillRect(-1024,0,2048,1024)
    for (const side of [-1,1]) {
      g.save()
      g.scale(side,1)
      const sweep = (offset:number, color:string) => {
        g.save()
        g.translate(0,offset)
        g.fillStyle = color
        g.beginPath()
        g.moveTo(-1,861)
        g.bezierCurveTo(428,807,565,675,873,306)
        g.lineTo(1024,306)
        g.lineTo(1024,1024)
        g.lineTo(-1,1024)
        g.fill()
        g.restore()
      }
      sweep(-27,ink(stripe))
      sweep(-19,ink(main))
      sweep(-9,'#f5f2dc')
      sweep(6,ink(stripe))
      sweep(85,ink(rim))
      sweep(98,'#121821')
      const crown = (offset:number, color:string) => {
        g.save()
        g.translate(0,offset)
        g.beginPath()
        g.moveTo(-1,339)
        g.bezierCurveTo(486,352,462,275,858,159)
        g.lineTo(1024,159)
        g.lineTo(1024,-90)
        g.lineTo(-1,-90)
        g.fillStyle = color
        g.fill()
        g.restore()
      }
      crown(18,ink(stripe))
      crown(11,ink(main))
      crown(0,'#f6f1dc')
      crown(-14,ink(stripe))
      crown(-71,ink(rim))
      crown(-84,ink(main))
      g.fillStyle=ink(stripe)
      g.beginPath()
      g.moveTo(-1,289)
      g.lineTo(52,289)
      g.lineTo(142,-2)
      g.lineTo(-1,-2)
      g.fill()
      g.restore()
      if (number !== undefined) {
        g.save()
        g.translate(side*624,524)
        g.rotate(-side*.24)
        g.font='italic 900 108px Arial, sans-serif'
        g.textAlign='center'
        g.textBaseline='middle'
        g.lineJoin='round'
        g.lineWidth=12
        g.strokeStyle='#111722'
        g.strokeText(String(number),0,0,143)
        g.fillStyle='#fff9eb'
        g.fillText(String(number),0,0,143)
        g.restore()
      }
    }
  })
}

function visorFinish(silver=false) {
  return new T.MeshPhysicalMaterial({
    name:'Helmet visor', side:T.DoubleSide, metalness:.9, roughness:.075,
    clearcoat:.7, clearcoatRoughness:.085, iridescence:.28, iridescenceIOR:1.36,
    map:stamp(1024,256,g => {
      const coating = g.createLinearGradient(0,26,0,256)
      coating.addColorStop(0,silver?'#18304a':'#2e1e5c')
      coating.addColorStop(.33,silver?'#679bc3':'#20528e')
      coating.addColorStop(.68,silver?'#c1ecff':'#00a5c4')
      coating.addColorStop(1,silver?'#1b4972':'#092444')
      g.fillStyle=coating
      g.fillRect(0,0,1024,256)
      g.fillStyle='#090c15'
      g.fillRect(0,0,1024,40)
      g.fillStyle='#f6eee3'
      g.fillRect(55,38,914,2)
      g.font='italic 900 31px Arial, sans-serif'
      g.textAlign='center'
      g.fillText('A P E X',512,30)
    }),
  })
}

function sharedParts() {
  const geometry = tooling()
  const finish = (color:number, roughness:number, metalness:number) =>
    new T.MeshStandardMaterial({color, roughness, metalness, side:T.DoubleSide})
  return { geometry, visor:visorFinish(), trim:finish(0x191c23,.29,.57),
    rubber:finish(0x08090c,.69,.05), alloy:finish(0xb4b5b4,.24,.87) }
}
let common: ReturnType<typeof sharedParts> | undefined
let silverVisor: T.MeshPhysicalMaterial | undefined
export function helmet(paint:Paint) {
  const {geometry,visor,trim,rubber,alloy} = common ??= sharedParts()
  const identity=signature && (paint.number===81 || paint.number===16 ? paint.number : paint.road)
  const group = new T.Group()
  group.name = 'Racing helmet'
  const coat = new T.MeshPhysicalMaterial({
    name:'Helmet lacquer', map:identity?signaturePaint(identity):lacquer(paint), roughness:.25, metalness:.2,
    clearcoat:.86, clearcoatRoughness:.129, side:T.DoubleSide,
  })
  function add(geo:T.BufferGeometry, material:T.Material) {
    const mesh = new T.Mesh(geo,material)
    mesh.castShadow = material === coat
    mesh.receiveShadow = true
    group.add(mesh)
  }
  add(geometry.body,coat)
  add(geometry.edge,trim)
  add(geometry.seals,rubber)
  add(geometry.fittings,alloy)
  add(geometry.glass,identity===81?(silverVisor??=visorFinish(true)):visor)
  return group
}

export function fitFormulaHelmet(driver:T.Object3D, number:number, colors:number[], second:boolean) {
  const [primary, secondary, accent] = colors
  const paint = number === 81 ? {main:0xff7205,stripe:0x0b1930,rim:0x59e4ea}
    : number === 4 ? {main:0xd6f600,stripe:0x0b1930,rim:0xff7205}
    : {main:second ? accent : primary,stripe:secondary,rim:second ? primary : accent}
  const hat = helmet({...paint,number})
  hat.position.set(0,.723,.037)
  driver.add(hat)
}

// Outside views of the two closed cars. Work in chassis millimetres to
// register the hands to the real 930 rim and the rally car's instrument pod.
function roadDriver(mountain:boolean) {
  const V = T.Vector3
  const pieces: T.BufferGeometry[] = []
  const suit = mountain ? 0x263339 : 0x252936
  const harness = mountain ? 0xdd5226 : 0xd12b17
  const gloves = mountain ? 0xf2ddac : 0xe9dfd2
  const leather = 0x131419
  const column = mountain ? new V(-395,905,-414) : new V(-302,778,-309)
  const incline = new T.Euler(mountain ? -.31 : -.49,0,0)
  const radius = mountain ? 173 : 177
  const x = mountain ? -374 : -322, y = mountain ? 1070 : 993
  const anchor = new V(-340,y,40)
  function add(g:T.BufferGeometry, tint:number) {
    const colour = new T.Color(tint)
    const array = new Float32Array(g.getAttribute('position').count*3)
    for (let i=0; i<array.length; i+=3) colour.toArray(array,i)
    g.setAttribute('color',new T.BufferAttribute(array,3))
    pieces.push(g)
  }
  const form = (tint:number,p:T.Vector3,rx:number,ry:number,rz:number,angle=0) =>
    add(new T.SphereGeometry(1,20,12).scale(rx,ry,rz).rotateX(angle).translate(p.x,p.y,p.z),tint)
  function link(tint:number,p:T.Vector3,q:T.Vector3,r:number,end=r) {
    const dir=q.clone().sub(p), centre=p.clone().lerp(q,.5)
    const g = new T.CylinderGeometry(end,r,dir.length(),16)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),dir.normalize()))
    add(g.translate(centre.x,centre.y,centre.z),tint)
  }
  form(suit,new V(x,y-350,55),205,249,137,.17)
  form(suit,new V(x,y-215,76),243,99,122)
  link(leather,new V(x,y-235,88),new V(-340,y-84,65),100,87)

  // The 930 already supplies its upper half. Complete the lower arc only.
  const rim = new T.TorusGeometry(radius,15,12,64,mountain ? 2*PI : PI)
  rim.rotateZ(PI).applyQuaternion(new T.Quaternion().setFromEuler(incline))
  add(rim.translate(column.x,column.y,column.z),leather)
  link(leather,column,column.clone().add(new V(0,-71,-212)),40,36)
  form(leather,column,63,58,31)
  for (const s of [-1,1]) {
    const at = (angle:number,r:number,z:number) =>
      new V(s*r*cos(angle),r*sin(angle),z).applyEuler(incline).add(column)
    link(leather,column,at(-.21,radius,0),22,14)
    const strap = new T.CatmullRomCurve3([
      new V(x+s*124,y-173,128),new V(x+s*134,y-138,51),
      new V(x+s*116,y-205,-45),new V(x+s*78,y-372,-80),
    ])
    add(new T.TubeGeometry(strap,16,23,10),harness)
    const shoulder=new V(x+s*184,y-203,59)
    const elbow=new V(x+s*228,y-344,mountain ? -160 : -96)
    const grip=at(.48,radius,8)
    const wrist=grip.clone().add(new V(s*12,-34,64))
    link(suit,shoulder,elbow,73,61)
    form(suit,shoulder,73,69,80)
    form(suit,elbow,61,61,61)
    link(suit,elbow,wrist,60,42)
    link(gloves,elbow.clone().lerp(wrist,.76),wrist,50,42)
    link(harness,elbow.clone().lerp(wrist,.79),elbow.clone().lerp(wrist,.84),51)
    link(leather,wrist,grip,42,38)
    form(gloves,at(.48,radius+11,19),38,50,35)
    form(leather,at(.57,radius-21,8),19,25,29)
    for (let j=0;j<4;j++) {
      const a=.315+.108*j
      const curl=new T.CatmullRomCurve3([
        at(a,radius+26,17),at(a,radius+20,-15),at(a,radius,-23),at(a,radius-18,-17),
      ])
      add(new T.TubeGeometry(curl,9,9,8),gloves)
    }
  }
  const g = mergeGeometries(pieces).translate(-anchor.x,-anchor.y,-anchor.z).scale(.001,.001,.001)
  const body = new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.74}))
  body.castShadow = body.receiveShadow = true
  return body
}

export function roadHelmet(mountain:boolean): T.Group {
  const hat = helmet(mountain ? {main:0xf7d592,stripe:0x923523,rim:0x142325,road:'rally'}
    : {main:0xf1e8d7,stripe:0x1a2736,rim:0xe33210,road:'classic'})
  hat.scale.set(.99,1.065,1.01)
  const driver=new T.Group()
  driver.add(roadDriver(mountain),hat)
  return driver
}
