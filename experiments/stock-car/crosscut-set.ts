import * as T from 'three'

export type SetMaps = Record<'leaf'|'wall'|'pavement'|'normal'|'grass'|'grit', T.Texture>
export const rng = (seed: number) => () => (seed=seed*16807%2147483647)/2147483647
export function pick<V>(random:()=>number, items:V[]) { return items[Math.floor(random()*items.length)] }
export function label(w:number,h:number,paint:(g:CanvasRenderingContext2D)=>void){
  const c=document.createElement('canvas')
  c.width=w
  c.height=h
  paint(c.getContext('2d')!)
  const result=new T.CanvasTexture(c)
  result.colorSpace=T.SRGBColorSpace
  result.anisotropy=4
  return result
}
export const solid = (color:number, roughness=.8, metalness=0, map:T.Texture|null=null) =>
  new T.MeshStandardMaterial({color,roughness,metalness,map})

// Batch static scenery by geometry and material. Parameters use world units.
export function batch(scene:T.Scene, geo:T.BufferGeometry, mat:T.Material, shadows=true) {
  const matrices:T.Matrix4[]=[], colours:T.Color[]=[]
  return {
    add(x:number,y:number,z:number,w:number,h:number,d:number,tint=0xffffff,yaw=0,pitch=0,roll=0) {
      const rotation = new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'))
      matrices.push(new T.Matrix4().compose(new T.Vector3(x,y,z),rotation,new T.Vector3(w,h,d)))
      colours.push(new T.Color(tint))
    },
    commit() {
      const group = new T.InstancedMesh(geo,mat,matrices.length)
      for(let i=0;i<matrices.length;i++) {
        group.setMatrixAt(i,matrices[i])
        group.setColorAt(i,colours[i])
      }
      group.castShadow=shadows
      group.receiveShadow=true
      scene.add(group)
    }
  }
}
