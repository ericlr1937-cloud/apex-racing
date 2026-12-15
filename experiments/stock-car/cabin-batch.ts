import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function batchTrim(interior: T.Object3D) {
  // Batch only the rigid assemblies. The wheel has independent hand poses.
  const byMaterial = new Map<T.Material, T.Mesh[]>()
  for (const object of interior.children) {
    if (!(object instanceof T.Mesh) || Array.isArray(object.material)) continue
    const group = byMaterial.get(object.material) ?? []
    group.push(object)
    byMaterial.set(object.material, group)
  }
  for (const [material, objects] of byMaterial) {
    if (objects.length < 2) continue
    // Keep shared vertices on high-resolution rims, glass and dial bezels.
    // Three requires uniform indexing within a merged geometry.
    const indexed = objects.every((object) => object.geometry.index)
    const geometries = objects.map((object) => {
      object.updateMatrix()
      const g = !indexed && object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()
      return g.applyMatrix4(object.matrix)
    })
    interior.remove(...objects)
    interior.add(new T.Mesh(mergeGeometries(geometries), material))
  }
}
