import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { label } from '../crosscut-set'

// Rear recess measured after rigBMW. The boot panel falls 26.6 mm in Z
// per 100 mm of rise. The black mounting pad takes up its shallow crown.
export function plate(car:T.Group):void {
  const trunk=car.getObjectByName('Chassis')
  if(!trunk || trunk.getObjectByName('APEX rear plaque'))return
  const base=new T.Group()
  base.name='APEX rear plaque'
  base.position.set(0,.771,2.1344)
  base.rotation.x=-Math.atan(.266)
  trunk.add(base)
  const trim=new T.MeshStandardMaterial({color:0xa5adb1,metalness:.78,roughness:.29})
  const rubber=new T.MeshStandardMaterial({color:0x0a1015,roughness:.78})
  function layer(w:number,h:number,z:number,d:number,m:T.MeshStandardMaterial){
    const body=new T.Mesh(new RoundedBoxGeometry(w,h,d,4,Math.min(.0075,d*.49)),m)
    body.position.z=z
    base.add(body)
  }
  layer(.496,.129,-.0008,.018,rubber)
  layer(.488,.121,.007,.009,trim)
  const ink=label(1024,244,g=>{
    g.fillStyle='#070b12'
    g.fillRect(0,0,1024,244)
    g.fillStyle='#ff832d'
    g.transform(1,0,-.18,1,26,0)
    for(const x of [67,108])g.fillRect(x,46,25,151)
    g.fillStyle='#fafaf6'
    g.font='900 204px Arial, sans-serif'
    g.translate(161,196)
    g.scale(739/g.measureText('APEX').width,1)
    g.fillText('APEX',0,0)
  })
  const print=new T.MeshStandardMaterial({map:ink,roughness:.52,metalness:.1,
    emissive:0xffffff,emissiveMap:ink,emissiveIntensity:.21})
  const face=new T.Mesh(new T.PlaneGeometry(.476,.111),print)
  face.position.z=.01165
  base.add(face)
  for(const x of [-.221,.221]){
    const bolt=new T.Mesh(new T.CylinderGeometry(.0052,.0065,.0033,6),trim)
    bolt.position.set(x,0,.013)
    bolt.rotation.x=Math.PI/2
    base.add(bolt)
  }
}
