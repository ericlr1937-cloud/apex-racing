import * as T from 'three'
import { stamp } from '../track'

type Point = [number, number, number]
const {PI,sin,cos}=Math
const fabric=(color:number,roughness=.75,metalness=0)=>
  new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})

function part(group:T.Group,geo:T.BufferGeometry,mat:T.Material) {
  const mesh=new T.Mesh(geo,mat)
  mesh.receiveShadow=mesh.castShadow=true
  group.add(mesh)
  return mesh
}

// Cross-sections are expressed in the millimetres of the F26 chassis.
function loft(group:T.Group,mat:T.Material,n:number,section:(i:number,a:number)=>Point) {
  const points:number[]=[],faces:number[]=[]
  const sides=80
  for(let i=0;i<n;i++)for(let j=0;j<sides;j++){
    points.push(...section(i,2*PI*j/sides))
    const a=i*sides+j,b=i*sides+(j+1)%sides
    if(i)faces.push(a-sides,b-sides,a,b-sides,b,a)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return part(group,g,mat)
}

function airbox(body:T.Object3D,group:T.Group) {
  // Only this car loses the front cap. The shared field geometry stays intact.
  const shell=body.getObjectByName('Intake_Chassis')
  if(!(shell instanceof T.Mesh))return
  const geometry:T.BufferGeometry=shell.geometry
  const pos=geometry.getAttribute('position'),index=geometry.getIndex()!
  const cap=(i:number)=>Math.abs(pos.getZ(i)-.271)<.00015&&pos.getY(i)>.78
  const keep:number[]=[]
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(!(cap(a)&&cap(b)&&cap(c)))keep.push(a,b,c)
  }
  shell.geometry=geometry.clone().setIndex(keep)
  const duct=new T.Group()
  group.add(duct)
  duct.position.y=876.5
  const profile=(v:number)=>Math.sign(v)*Math.abs(v)**.89
  function lip(rows:Point[],material:T.Material){
    loft(duct,material,rows.length,(i,a)=>{
      const [z,w,h]=rows[i]
      return [w*profile(cos(a)),h*profile(sin(a)),z]
    })
  }
  lip([[279,111,98],[269,107,93],[265,104,91],[263,100,87],[264,96,83],[266,94,81]],
    fabric(0x282a30,.29,.52))
  lip([[266,94,81],[269,92,79],[288,85,73],[298,84,72]],fabric(0x0c1016,.45,.1))
  lip([[270,92,79],[270.7,91.3,78.3],[271.5,91.4,78.4]],fabric(0x51535a,.38,.65))
  const grille=stamp(512,512,g=>{
    g.fillStyle='#030406'
    g.fillRect(0,0,512,512)
    g.lineWidth=2.25
    g.strokeStyle='#9298a1'
    for(let i=-1;i<32;i++)for(let j=-1;j<29;j++){
      g.beginPath()
      for(let k=0;k<7;k++)g.lineTo(i*18+12*cos(k*PI/3), (j+.5*(i&1))*20.785+12*sin(k*PI/3))
      g.stroke()
    }
    const shade=g.createRadialGradient(212,189,55,256,256,244)
    shade.addColorStop(0,'#02030612')
    shade.addColorStop(1,'#010206da')
    g.fillStyle=shade
    g.fillRect(0,0,512,512)
  })
  grille.anisotropy=8
  const screen=part(duct,new T.PlaneGeometry(180,156),new T.MeshBasicMaterial({map:grille,side:T.DoubleSide}))
  screen.position.z=296
  part(duct,new T.BoxGeometry(4,158,22),fabric(0x191d23,.4,.43)).position.z=284
}

function hands(group:T.Group,orange=false){
  const red=fabric(orange?0xff730b:0xb11124,.59),pad=fabric(0x24242a,.72),thread=fabric(0xece8d8),trim=fabric(orange?0x9d420a:0x610b18)
  const cloth=fabric(0x3d3941,.65)
  for(const side of [-1,1]){
    const hand=new T.Group()
    hand.scale.x=side
    group.add(hand)
    function seam(mat:T.Material,r:number,...points:Point[]){
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
      part(hand,new T.TubeGeometry(curve,20,r,10),mat)
    }
    function padAt(mat:T.Material,p:Point,r:Point){
      const mesh=part(hand,new T.SphereGeometry(1,24,16),mat)
      mesh.position.set(...p)
      mesh.scale.set(...r)
      return mesh
    }
    // Tailored sleeve over the original tapered arm. Keep the wrist under
    // the heel of the palm, with compression folds before the cuff.
    function sleeve(mat:T.Material,rows:[number,number][]){
      loft(hand,mat,rows.length,(i,a)=>{
        const [z,r]=rows[i],u=(z+300)/376
        return [134+18*u+r*cos(a),536-53*u+r*sin(a),z+2*sin(a*3+i)]
      })
    }
    sleeve(cloth,[[-204,58],[-191,61],[-186,59],[-178,63],[-161,61],[-153,65],
      [-145,62],[-124,66],[-102,66],[-79,70],[-40,73],[15,78]])
    sleeve(pad,[[-277,42],[-249,46],[-222,52],[-201,55],[-196,53]])
    sleeve(thread,[[-221,53],[-217,54]])
    sleeve(red,[[-214,55],[-204,59],[-199,59]])
    padAt(pad,[141,550,-278],[31,48,46]).rotation.x=-.25
    padAt(red,[158,556,-281],[17,42,39]).rotation.x=-.25
    // Curl from the back of the glove across the outer edge of the wheel.
    for(let i=0;i<4;i++){
      const y=597-19*i,z=-312+5*i,r=10.8-.5*i
      seam(red,r,[152,y-13,-263],[163,y-4,z+19],[165,y,z-7],[160,y,z-27])
      seam(pad,r-.5,[161,y,z-23],[154,y,z-36],[142,y-1,z-42],[130,y-4,z-41])
      seam(thread,1.05,[172,y-3,z+17],[175-i*.5,y+1,z-4],[172-i*.5,y+2,z-19])
      padAt(trim,[171-i*.5,y-1,z+5],[4.5,6,10])
    }
    seam(red,13,[150,561,-264],[136,578,-265],[116,588,-279],[106,582,-291])
    seam(pad,9,[115,591,-280],[106,586,-289],[102,579,-295])
    seam(thread,1.8,[144,589,-266],[130,593,-273],[118,598,-281])
    seam(thread,1.55,[166,578,-252],[174,566,-272],[175,550,-281],[172,536,-277])
  }
}

// Both models batch the rim, paddles and switches by material. Reparent
// just the wheel region in chassis metres, leaving the shared GLBs intact.
function column(body:T.Object3D,arms:T.Group){
  const parts=new T.Group()
  parts.scale.setScalar(1000)
  arms.add(parts)
  for(const mesh of body.children){
    if(!(mesh instanceof T.Mesh))continue
    const g:T.BufferGeometry=mesh.geometry,p=g.getAttribute('position'),idx=g.getIndex()
    if(!idx)continue
    const inside=(k:number)=>Math.abs(p.getX(k))<.175&&p.getY(k)>.49&&p.getY(k)<.625
      &&p.getZ(k)>-.36&&p.getZ(k)<-.257
    const fixed:number[]=[],moving:number[]=[]
    for(let n=0;n<idx.count;n+=3){
      const a=idx.getX(n),b=idx.getX(n+1),c=idx.getX(n+2)
      const faces=inside(a)&&inside(b)&&inside(c)?moving:fixed
      faces.push(a,b,c)
    }
    if(!moving.length)continue
    const wheel=mesh.clone(false)
    wheel.geometry=g.clone().setIndex(moving)
    mesh.geometry=g.clone().setIndex(fixed)
    parts.add(wheel)
  }
}

export function gloves(root:T.Group,steering=0,driver?:16|81):void {
  const body=root.getObjectByName(driver===81?'Driver':'Chassis')
  if(!body)return
  const grip=body.userData.grip16 as T.Group|undefined
  if(grip){grip.rotation.z=steering;return}
  const rig=new T.Group()
  rig.name='Driver '+(driver??16)+' cockpit'
  rig.scale.setScalar(.001)
  if(driver!==81)airbox(body,rig)
  // The wheel centre is fixed to the cockpit. Turn the two wrists around
  // the same axis, with the upper sleeves hidden under the cockpit sides.
  const hub=new T.Group(),arms=new T.Group()
  hub.position.set(0,553,-312)
  hub.rotation.z=steering
  arms.position.copy(hub.position).negate()
  rig.add(hub)
  hub.add(arms)
  if(driver)column(body,arms)
  hands(arms,driver===81)
  body.add(rig)
  body.userData.grip16=hub
}
