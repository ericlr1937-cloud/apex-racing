import * as T from 'three'
import { cast } from '../feature/cast.js'
import { fit } from '../feature/wardrobe.js'

const {sin,cos,atan2} = Math
const {smoothstep: ease}=T.MathUtils

// Cut and stitched shell. The slack folds accumulate at the collar and
// straighten over the crown. Camera and hands remain outside the opening.
function rainShell(trunk){
  const profile=new T.CatmullRomCurve3([
    [.41,-.064,.083],[.452,-.061,.146],[.483,-.047,.179],
    [.51,-.031,.146],[.532,-.031,.153],[.57,-.01,.133],
    [.65,.024,.131],[.735,.035,.132],[.791,.041,.115],
    [.826,.049,.082],[.847,.056,.046],[.853,.059,.001]
  ].map(p=>new T.Vector3(...p)))
  const stitch=new T.MeshStandardMaterial({color:0x323b42,roughness:.57})
  function panel(a,u,lift=0){
    const v=profile.getPoint(u), r=v.z
    const hem=.48+.52*cos(2*a+1.4)
    const folds=(.0042*sin(13*a+7*u)+.0029*cos(17*a-5*u)
      +.008*sin(55*u+sin(3*a)+a*1.43)+.004*sin(88*u-4*a))*(1-ease(u,.39,.88))
    const rad=r+lift+folds+.002*cos(21*a+u*6)*sin(Math.PI*u)
    return new T.Vector3(v.y-1.192*rad*cos(a),v.x+.024*sin(a-.7)*sin(4*u)*(1-u)+.009*hem*sin(u*5),rad*sin(a))
  }
  const g=new T.PlaneGeometry(1,1,110,87)
  const xyz=g.attributes.position
  for(let i=0;i<xyz.count;i++){
    const u=xyz.getY(i)+.5
    const arc=2.14+.992*ease(u,.72,.92)
    const p=panel(-xyz.getX(i)*arc*2,u)
    xyz.setXYZ(i,p.x,p.y,p.z)
  }
  g.computeVertexNormals()
  const cloth=new T.MeshPhysicalMaterial({color:0x19222b,roughness:.58,
    metalness:.04,sheen:.35,sheenColor:new T.Color(0x59636a),sheenRoughness:.61,side:T.DoubleSide})
  const shell=new T.Mesh(g,cloth)
  shell.castShadow=shell.receiveShadow=true
  trunk.add(shell)
  for(const a of [-.58,.57]){
    const path=new T.CatmullRomCurve3(Array.from({length:72},(_,j)=>panel(a,j/72,.0011)))
    trunk.add(new T.Mesh(new T.TubeGeometry(path,93,.00163,6,false),stitch))
  }
  let seed=71729
  const rnd=()=>(seed=16807*seed%2147483647)/2147483647
  const count=475
  const beads=new T.InstancedMesh(new T.SphereGeometry(1,6,4),new T.MeshPhysicalMaterial({
    color:0x37474f,metalness:.35,roughness:.16,clearcoat:.9}),count)
  const o=new T.Object3D()
  for(let i=0;i<count;i++){
    const u=.13+.851*rnd(), a=(rnd()-.5)*4.13
    const size=.0006+.00145*rnd()**3
    o.position.copy(panel(a,u,.00061))
    o.scale.set(size,size*(1+.85*rnd()),size)
    o.updateMatrix()
    beads.setMatrixAt(i,o.matrix)
  }
  trunk.add(beads)
}

// Street-level scale in metres. The leading road car disturbs the pigeons.
// They clear the tarmac above the following car and leave at different heights.
export function street(scene){
  const birds = [
    [.19,4.46,27.26,3.49,2.48,3.75,.98],
    [.33,4.37,26.43,4.08,2.29,3.42,1.05],
    [.31,4.07,28.08,2.14,2.86,3.86,1.15],
    [.425,4.26,27.67,3.32,2.38,4.62,.935],
    [.47,4.47,29.14,3.76,2.55,4.38,.91]
  ].map(([start,x,z,lateral,up,ahead,scale],i)=>{
    const bird=cast('pigeon')
    bird.scale.setScalar(scale)
    scene.add(bird)
    const turn=atan2(ahead,-1.51*lateral)
    return t=>{
      const a=Math.max(0,t-start)
      const lift=ease(a,0,.12)
      const beat=a*(1.12+.11*i)+.034*i
      const flight=a-.33*(1-Math.exp(-3.03*a))
      bird.position.set(x-1.51*lateral*flight,.012+.76*up*(a-.22*flight)+.04*sin(30*beat)*lift,-z-ahead*flight)
      bird.rotation.set(.11*sin(3.9*beat),turn-.31*(1-lift),lift*(.36+.38*cos(1.5*a)),'YXZ')
      bird.userData.act(beat,lift)
      bird.visible=t<2.28
    }
  })
  const photo=fit(cast('photographer'))
  photo.position.set(5.5,.157,-149.42)
  photo.rotation.y=-2.12
  scene.add(photo)
  const torso=photo.getObjectByName('Camera mount').parent
  rainShell(torso)
  return (t,x,s)=>{
    for(const bird of birds)bird(t)
    photo.visible=t>5.3
    if(!photo.visible)return
    const lift=ease(t,6.548,7.214)*(1-.44*ease(t,9.08,9.65))
    photo.userData.act(t,lift)
    // Feet stay planted, rotation is distributed across spine and shoulders.
    torso.rotation.y=Math.max(-1.47,atan2(149.42-s,x-5.5)*-1+2.12+(s>149.42?-2*Math.PI:0))
    torso.rotation.z=-.074*lift-.017*sin(4*t)
  }
}
