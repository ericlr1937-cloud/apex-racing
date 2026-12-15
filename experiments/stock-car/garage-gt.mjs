// Build a distinct XZ model for the garage. The original texture atlas includes
// the rear lamps and underside. Keep only the original APEX livery and tyre.
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const src = new URL('../../output/stock-car/assets/XZ-27-web.glb', import.meta.url)
const b = await readFile(src)
const end = 20 + b.readUInt32LE(12)
const gltf = JSON.parse(b.toString('utf8', 20, end))
assert.deepEqual(
  gltf.images.map((i) => i.name),
  ['paint', 'XZ_interior', 'XZ_Tire']
)
const removed = gltf.images[1].bufferView
const { byteOffset: offset, byteLength: length } = gltf.bufferViews[removed]
const size = (length + 3) & ~3
const bin = Buffer.concat([b.subarray(end + 8, end + 8 + offset), b.subarray(end + 8 + offset + size)])
gltf.buffers[0].byteLength = bin.length
gltf.bufferViews.splice(removed, 1)
for (const view of gltf.bufferViews) {
  const data = view.extensions?.EXT_meshopt_compression ?? view
  if (data.buffer === 0 && data.byteOffset > offset) data.byteOffset -= size
}
gltf.images.splice(1, 1)
for (const ref of [...gltf.images, ...gltf.accessors]) {
  assert.notEqual(ref.bufferView, removed)
  if (ref.bufferView > removed) ref.bufferView--
}
gltf.textures.splice(1, 2)
for (const tex of gltf.textures) if (tex.source === 2) tex.source = 1
for (const mat of gltf.materials) {
  const p = mat.pbrMetallicRoughness
  if (mat.name === 'Tail' || mat.name === 'Cabin') {
    assert([1, 2].includes(p.baseColorTexture.index))
    delete p.baseColorTexture
    p.baseColorFactor = mat.name === 'Tail' ? [0.42, 0.005, 0.004, 1] : [0.042, 0.047, 0.052, 1]
  } else if (p.baseColorTexture?.index > 2) p.baseColorTexture.index -= 2
}
gltf.asset.copyright = 'XZ · Neubi / CryHam · CC0 · APEX livery, materials and conversion. No interior atlas.'
const json = Buffer.from(JSON.stringify(gltf))
const len = (json.length + 3) & ~3
const glb = Buffer.alloc(28 + len + bin.length, 32)
b.copy(glb, 0, 0, 20)
glb.writeUInt32LE(glb.length, 8)
glb.writeUInt32LE(len, 12)
json.copy(glb, 20)
glb.writeUInt32LE(bin.length, 20 + len)
glb.writeUInt32LE(0x004e4942, 24 + len)
bin.copy(glb, 28 + len)
assert(!glb.includes(b.subarray(end + 8 + offset, end + 8 + offset + length)))
await writeFile(new URL('XZ-garage.glb', src), glb)
