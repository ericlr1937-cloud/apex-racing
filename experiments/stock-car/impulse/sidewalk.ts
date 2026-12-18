import * as T from 'three'

// Both cameras pass the same parked cars. Keys are the original bay distances
// in riveGauche. Keep the curb offsets and each car's attached shadow and plate.
const bays=new Map<number,[number,number]>([
  [6,[6,0x293238]], [18,[19,0x273236]], [26,[32,0x66332b]],
  [60,[63,0x8a9995]], [78,[76,0x323e49]], [106,[106,0x604d44]],
  [123,[121,0x373d40]], [156,[157,0x9c9786]], [173,[173,0x274750]]
])

export function sidewalk(scene:T.Scene,models:T.Group[],approach=false) {
  const west=new Map<number,[number,number]>([[45,[-24,0x3a4346]],[49,[-9,0x805e52]]])
  const parts=new Set<T.BufferGeometry>()
  for(const model of models)model.traverse(o=>{if(o instanceof T.Mesh)parts.add(o.geometry)})
  for(const car of scene.children){
    if(!(car instanceof T.Group))continue
    let parked=false
    car.traverse(o=>{if(o instanceof T.Mesh&&parts.has(o.geometry))parked=true})
    if(!parked)continue
    const bay=bays.get(-car.position.z)??(approach?west.get(-car.position.z):undefined)
    if(!bay){
      car.visible=false
      continue
    }
    car.position.z=-bay[0]
    car.traverse(o=>{
      // parking() gives each clone its own paint material.
      if(o instanceof T.Mesh&&o.material.name==='paint')o.material.color.setHex(bay[1])
    })
  }
}
