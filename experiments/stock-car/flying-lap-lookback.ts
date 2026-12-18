import * as T from 'three'
import { helmet } from './racing-helmet'
import { mirror } from './crosscut-rig'
import { stamp } from './track'

// A single rigid camera on the driver's side. Only the driver's glance and
// focus pull are choreographed. The M4 moves through frame on the lap spline.
export function lookback(yellow:T.Group,blue:T.Group,cube:T.Texture){
  const chassis=yellow.getObjectByName('Chassis')!
  const wide=chassis.getObjectByName('458 driver')!
  const close=new T.Group()
  close.position.copy(wide.position)
  chassis.add(close)
  const head=helmet({main:0xf0eee9,stripe:0xe44216,rim:0x141c2a})
  head.traverse(part=>{
    if(part instanceof T.Mesh && part.material instanceof T.MeshStandardMaterial &&
      (part.material.name==='Helmet visor'||part.material.name==='Helmet lacquer')){
      const lens=part.material.clone()
      mirror(lens,cube)
      if(lens.name==='Helmet visor')lens.color.setRGB(1.35,1.65,1.65)
      part.material=lens
    }
  })
  close.add(head)
  const fabric=stamp(256,256,c=>{
    c.fillStyle='#b1b1b1'
    c.fillRect(0,0,256,256)
    for(let i=0;i<256;i+=4){
      c.fillStyle='#f9f9f9'
      c.fillRect(i,0,1,256)
      c.fillStyle='#6f6f6f'
      c.fillRect(0,i,256,1)
    }
  })
  fabric.wrapS=fabric.wrapT=T.RepeatWrapping
  fabric.repeat.set(8,5)
  const suit=new T.MeshStandardMaterial({map:fabric,color:0x414654,roughness:.85})
  const belt=new T.MeshStandardMaterial({map:fabric,color:0xff531b,roughness:.59})
  const stitch=new T.MeshStandardMaterial({color:0xe7dcbd,roughness:.73})
  const ball=new T.SphereGeometry(1,48,32)
  function pad(x:number,y:number,z:number,w:number,h:number,d:number){
    const mesh=new T.Mesh(ball,suit)
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    mesh.castShadow=mesh.receiveShadow=true
    close.add(mesh)
    return mesh
  }
  pad(0,.625,.19,.211,.282,.145).rotation.x=.18
  pad(0,.787,.195,.236,.097,.136)
  pad(0,.863,.17,.105,.12,.112)
  const V=T.Vector3
  function seam(points:T.Vector3[],radius:number,material:T.Material){
    const curve=new T.CatmullRomCurve3(points)
    const tube=new T.Mesh(new T.TubeGeometry(curve,32,radius,10),material)
    tube.castShadow=tube.receiveShadow=true
    close.add(tube)
  }
  for(const side of [-1,1]){
    pad(side*.19,.705,.102,.075,.18,.082).rotation.x=.65
    pad(side*.186,.722,-.13,.06,.218,.057).rotation.x=-1.05
    pad(side*.154,.804,-.315,.049,.07,.06)
    const strap=[
      new V(side*.135,.818,.244),new V(side*.133,.876,.194),
      new V(side*.117,.871,.103),new V(side*.1,.794,.045),
      new V(side*.082,.677,.017),new V(side*.068,.49,-.003)
    ]
    // Flatten the harness across the shoulders, with parallel edge stitches.
    const web=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(strap),40,.029,24),belt)
    const pos=web.geometry.getAttribute('position')
    const spine=web.geometry.parameters.path
    for(let i=0;i<=40;i++){
      const p=spine.getPointAt(i/40)
      for(let j=0;j<=24;j++){
        const k=i*25+j
        pos.setY(k,p.y+.24*(pos.getY(k)-p.y))
        pos.setZ(k,p.z+.24*(pos.getZ(k)-p.z))
      }
    }
    web.geometry.computeVertexNormals()
    web.castShadow=web.receiveShadow=true
    close.add(web)
    for(const edge of [-1,1]){
      seam(strap.map((p,i)=>new V(p.x+edge*.021,p.y+(i<3?.006:0),p.z-(i>=2?.005:0))),.001,stitch)
    }
  }
  function pose(u?:number){
    wide.visible=u===undefined
    close.visible=!wide.visible
    if(u===undefined)return
    const glance=T.MathUtils.smoothstep(u,.15,.34)-T.MathUtils.smoothstep(u,.52,.75)
    // Let the head settle as the car unwinds out of the hairpin.
    const load=chassis.rotation.z
    head.position.set(-.015*glance+load*.54,1.013-.009*glance,.143-.009*glance)
    head.rotation.set(-.04-.115*glance,.44*glance,.046*glance-load*1.5,'YXZ')
  }
  function mount(camera:T.PerspectiveCamera,u:number){
    chassis.updateWorldMatrix(true,false)
    const local=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).applyMatrix4(chassis.matrixWorld)
    camera.position.copy(local(-1.38,1.286,-.357))
    camera.up.set(0,1,0).transformDirection(chassis.matrixWorld)
    camera.lookAt(local(-.58,1.055,.643))
    camera.fov=47
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    // Interpolate optical power using camera-space depth on this oblique axis.
    const near=-head.localToWorld(new T.Vector3(-.086,.009,-.126)).applyMatrix4(camera.matrixWorldInverse).z
    const far=-blue.localToWorld(new T.Vector3(0,.74,-1.85)).applyMatrix4(camera.matrixWorldInverse).z
    return 1/T.MathUtils.lerp(1/near,1/far,T.MathUtils.smoothstep(u,.385,.652))
  }
  return {pose,mount}
}
