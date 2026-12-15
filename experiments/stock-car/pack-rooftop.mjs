// node pack-rooftop.mjs hvac.glb vent.glb
// https://www.innerscene.com/api/library/rooftop-packaged-air-conditioning-unit-9e9a0ddd/download
// https://tevy.dev/models/rooftop-vent-stacks/v1/lod0.glb
// Both CC0. Bake the two models into a single instanced, texture-free service skid.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'

const [ac, vent] = process.argv.slice(2)
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const positions = [], normals = [], colors = [], indices = []
async function append(path, digest, offset, scale, palette) {
  const bytes = await readFile(path)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest)
  // Preserve the binary chunk offsets, skip PNG/KTX2 decoding completely.
  const end = 20 + bytes.readUInt32LE(12)
  const info = JSON.parse(bytes.subarray(20, end))
  info.materials = info.materials.map(({ name }) => ({ name }))
  for (const key of ['textures', 'images', 'samplers']) delete info[key]
  for (const key of ['extensionsRequired', 'extensionsUsed'])
    info[key] = info[key]?.filter(x => x !== 'KHR_texture_basisu')
  const json = JSON.stringify(info)
  assert(Buffer.byteLength(json) <= end - 20)
  bytes.fill(32, 20, end).write(json, 20)
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
  scene.traverse(o => {
    if (!o.isMesh) return
    const paint = palette.find(([key]) => o.material.name.startsWith(key))
    if (!paint) return // Omit sub-pixel door handles and hinges.
    const g = o.geometry, start = positions.length / 3
    const m = new T.Matrix3().getNormalMatrix(o.matrixWorld)
    const { position, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const p = new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)
        .multiplyScalar(scale).add(offset)
      const n = new T.Vector3().fromBufferAttribute(normal, i).applyNormalMatrix(m)
      const c = new T.Color(paint[1]).multiplyScalar(0.58 + 0.42 * Math.min(1, Math.max(0, p.y)))
      positions.push(...p.toArray())
      normals.push(...n.toArray())
      colors.push(...c.toArray().map(v => Math.round(255 * v)))
    }
    for (let i = 0; i < (g.index?.count ?? position.count); i++)
      indices.push(start + (g.index?.getX(i) ?? i))
  })
}
await append(ac, 'c6c794b157b7bf85151c21835aa68a6ea79488eda2a973e2a1fa011587d8c660',
  new T.Vector3(-1.41, 0, 0.8), 1, [
    ['Base frame', 0x475057], ['Fan grilles', 0x1d2830], ['Section frame', 0xa6afb3],
    ['Dampers', 0x828f96], ['Casing', 0xd5d9d5],
  ])
await append(vent, '38d6a3dcebc1e2690ba89ffb38b842b35165e7328592f18b096f261d4cedfe5a',
  new T.Vector3(0, 0, 2.25), 0.86, [['rooftop_props', 0x99a4a9]])
const geometry = new T.BufferGeometry()
geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
geometry.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true))
geometry.setIndex(indices)
const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true }))
mesh.name = 'Shanghai pit plant'
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const glb = await new GLTFExporter().parseAsync(mesh, { binary: true })
const { scene } = await loader.parseAsync(glb, '')
const box = new T.Box3().setFromObject(scene)
assert(box.min.y >= -0.01 && box.max.y > 2 && box.max.y < 2.2 && box.max.z > 2.4)
assert(indices.length / 3 < 2600 && positions.every(Number.isFinite) && normals.every(Number.isFinite))
console.log(box, glb.byteLength, 'bytes', indices.length / 3, 'triangles')
await writeFile('../../output/stock-car/assets/Shanghai-roof.glb', new Uint8Array(glb))
