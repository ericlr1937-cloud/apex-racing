// Repack the attributed Lionsharp source without changing vertex normals or texture coordinates.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import meshopt from 'meshoptimizer'
const { MeshoptEncoder: encoder, MeshoptDecoder: decoder } = meshopt
await Promise.all([encoder.ready, decoder.ready])
const file = await readFile(process.argv[2])
assert.equal(
  createHash('sha1')
    .update('blob ' + file.length + '\0')
    .update(file)
    .digest('hex'),
  '4938b0b337e4b5ab74c573cfe685bbd5b15bb721',
)
const end = file.readUInt32LE(12) + 20
const source = JSON.parse(file.toString('utf8', 20, end))
const src = file.subarray(end + 8)
const ext = 'EXT_meshopt_compression',
  ktx = 'KHR_texture_basisu'
const glb = {
  asset: structuredClone(source.asset),
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ name: 'Turbo', children: [] }],
  meshes: [],
  materials: [],
  images: [],
  textures: [],
  buffers: [],
  bufferViews: [],
  accessors: [],
  extensionsRequired: [ext, ktx],
  extensionsUsed: [ext, ktx, 'KHR_materials_clearcoat'],
}
glb.asset.generator = 'APEX / pack-classic.mjs'
glb.asset.extras.changes =
  'Rescaled, reoriented and rigged. Refinished surfaces and glass. Removed duplicate coat, lens shell and shadow card. Compressed for WebGL.'
const chunks = []
const editable = []
const embed = (buf) => editable.push(buf, Buffer.alloc(-buf.length & 3))
let offset = 0,
  raw = 0
function append(buf) {
  const range = { buffer: 0, byteOffset: offset, byteLength: buf.length }
  chunks.push(buf, Buffer.alloc(-buf.length & 3))
  offset += buf.length + chunks.at(-1).length
  return range
}
function read(id) {
  const a = source.accessors[id],
    v = source.bufferViews[a.bufferView],
    n = { VEC3: 3, VEC2: 2, SCALAR: 1 }[a.type]
  const ctor = a.componentType === 5126 ? Float32Array : Uint32Array
  return new T.BufferAttribute(
    new ctor(src.buffer, src.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * n).slice(),
    n,
  )
}
const parts = source.meshes.map((m) => {
  const p = m.primitives[0]
  return new T.BufferGeometry()
    .setIndex(read(p.indices))
    .setAttribute('position', read(p.attributes.POSITION))
    .setAttribute('normal', read(p.attributes.NORMAL))
    .setAttribute('uv', read(p.attributes.TEXCOORD_0))
})
function bake(i, mat) {
  const n = source.nodes[i],
    m = mat.clone()
  if (n.matrix) m.multiply(new T.Matrix4().fromArray(n.matrix))
  if (n.mesh !== undefined) {
    assert(m.determinant() > 0)
    const g = parts[n.mesh]
    g.applyMatrix4(m)
    g.computeBoundingBox()
  }
  for (const c of n.children ?? []) bake(c, m)
}
bake(
  0,
  new T.Matrix4()
    .makeScale(-0.895, 0.895, -0.895)
    .multiply(new T.Matrix4().makeTranslation(0, -0.09487, -0.2062)),
)
function encode(attr, indices = false) {
  const bytes = Buffer.from(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength)
  const count = attr.count,
    byteStride = bytes.length / count,
    mode = indices ? 'INDICES' : 'ATTRIBUTES'
  const data = Buffer.from(encoder.encodeGltfBuffer(bytes, count, byteStride, mode))
  const check = Buffer.alloc(bytes.length)
  decoder.decodeGltfBuffer(check, count, byteStride, data, mode)
  assert(check.equals(bytes))
  embed(bytes)
  const view = {
    buffer: 1,
    byteOffset: raw,
    byteLength: bytes.length,
    target: indices ? 34963 : 34962,
    extensions: { [ext]: { ...append(data), count, byteStride, mode } },
  }
  if (!indices) view.byteStride = byteStride
  raw += bytes.length + (-bytes.length & 3)
  return (
    glb.accessors.push({
      bufferView: glb.bufferViews.push(view) - 1,
      componentType: indices ? (byteStride === 2 ? 5123 : 5125) : 5126,
      count,
      type: ['', 'SCALAR', 'VEC2', 'VEC3'][attr.itemSize],
    }) - 1
  )
}
const mats = new Map()
function material(id) {
  if (mats.has(id)) return mats.get(id)
  const m = structuredClone(source.materials[id])
  delete m.extensions
  if (id === 9) {
    m.pbrMetallicRoughness = {
      baseColorFactor: [0.01, 0.05, 0.028, 1],
      metallicFactor: 0.53,
      roughnessFactor: 0.22,
    }
    m.extensions = { KHR_materials_clearcoat: { clearcoatFactor: 1, clearcoatRoughnessFactor: 0.065 } }
  }
  if (id === 7) {
    m.pbrMetallicRoughness = {
      baseColorFactor: [0.14, 0.19, 0.19, 0.34],
      metallicFactor: 0.2,
      roughnessFactor: 0.085,
    }
    m.doubleSided = false
  }
  if (id === 6) m.doubleSided = false
  if (id === 11) m.pbrMetallicRoughness.metallicFactor = 0
  mats.set(id, glb.materials.push(m) - 1)
  return mats.get(id)
}
function group(name, parent = 0, translation = [0, 0, 0]) {
  const i = glb.nodes.push({ name, translation, children: [] }) - 1
  glb.nodes[parent].children.push(i)
  return i
}
function mesh(parent, ids, name) {
  const g = mergeGeometries(ids.map((i) => parts[i]))
  g.computeBoundingBox()
  const p = encode(g.attributes.position)
  Object.assign(glb.accessors[p], { min: g.boundingBox.min.toArray(), max: g.boundingBox.max.toArray() })
  const primitive = {
    attributes: { POSITION: p, NORMAL: encode(g.attributes.normal), TEXCOORD_0: encode(g.attributes.uv) },
    indices: encode(g.index, true),
    material: material(source.meshes[ids[0]].primitives[0].material),
  }
  const node = { name, mesh: glb.meshes.push({ primitives: [primitive] }) - 1 }
  glb.nodes[parent].children.push(glb.nodes.push(node) - 1)
}
// The source shows the car posed with 18.52 degrees of lock and staggered front wheel centres.
const skip = new Set([16, 51, 74])
for (const [corner, tire, rims] of [
  ['FL', 48, [47, 64]],
  ['FR', 6, [5]],
  ['RL', 63, [62]],
  ['RR', 4, [3]],
]) {
  const front = corner[0] === 'F'
  const centre = parts[tire].boundingBox.getCenter(new T.Vector3())
  for (const id of [tire, ...rims]) {
    skip.add(id)
    parts[id].translate(-centre.x, -centre.y, -centre.z)
    if (front) parts[id].rotateY(0.323284)
  }
  if (front) centre.z = -1.25026
  const wheel = group('Wheel_' + corner, group('Steer_' + corner, 0, centre.toArray()))
  mesh(wheel, [tire], 'Tyre_' + corner)
  mesh(wheel, rims, 'Rim_' + corner)
}
const chassis = group('Chassis')
const batches = new Map()
for (const [id, m] of source.meshes.entries()) {
  if (skip.has(id)) continue
  const name = source.materials[m.primitives[0].material].name
  const key = id === 70 ? 'Tail' : id === 69 ? 'Lenses' : name
  if (!batches.has(key)) batches.set(key, [])
  batches.get(key).push(id)
}
for (const [name, ids] of batches) mesh(chassis, ids, name)
const originals = []
const tmp = await mkdtemp(join(tmpdir(), 'apex-930-'))
try {
  const textures = new Map()
  for (const m of glb.materials) {
    for (const a of [
      m.pbrMetallicRoughness.baseColorTexture,
      m.pbrMetallicRoughness.metallicRoughnessTexture,
      m.normalTexture,
      m.occlusionTexture,
    ]) {
      if (!a) continue
      const id = source.textures[a.index].source
      if (!textures.has(id)) {
        const view = source.bufferViews[source.images[id].bufferView]
        const input = join(tmp, id + '.png'),
          output = join(tmp, id + '.ktx2')
        originals.push(src.subarray(view.byteOffset, view.byteOffset + view.byteLength))
        await writeFile(input, originals.at(-1))
        const flags = [5, 8, 11, 14].includes(id)
          ? ['-normal_map']
          : [2, 7, 10, 13, 18, 19, 26].includes(id)
            ? ['-linear']
            : []
        execFileSync(process.env.BASISU || 'basisu', [
          '-ktx2',
          '-file',
          input,
          '-output_file',
          output,
          '-mipmap',
          '-q',
          '235',
          ...flags,
        ])
        const bytes = await readFile(output)
        const image =
          glb.images.push({ bufferView: glb.bufferViews.push(append(bytes)) - 1, mimeType: 'image/ktx2' }) - 1
        textures.set(id, glb.textures.push({ extensions: { [ktx]: { source: image } } }) - 1)
      }
      a.index = textures.get(id)
    }
  }
} finally {
  await rm(tmp, { force: true, recursive: true })
}
glb.buffers = [{ byteLength: offset }, { byteLength: raw, extensions: { [ext]: { fallback: true } } }]
function encodeGLB(glb, chunks) {
  const offset = glb.buffers[0].byteLength
  const meta = Buffer.from(JSON.stringify(glb))
  const json = Buffer.concat([meta, Buffer.alloc(-meta.length & 3, 32)])
  const u32 = (n) => {
    const b = Buffer.alloc(4)
    b.writeUInt32LE(n)
    return b
  }
  return Buffer.concat([
    Buffer.from('glTF'),
    u32(2),
    u32(28 + json.length + offset),
    u32(json.length),
    Buffer.from('JSON'),
    json,
    u32(offset),
    u32(0x004e4942),
    ...chunks,
  ])
}

const data = encodeGLB(glb, chunks)
await writeFile(new URL('../../output/stock-car/assets/930-web.glb', import.meta.url), data)

// Keep the model directly usable in DCC tools. This variant has the same
// wheel pivots, with full PNG textures and ordinary float attributes.
const model = structuredClone(glb)
delete model.extensionsRequired
model.extensionsUsed = ['KHR_materials_clearcoat']
model.asset.extras.changes = model.asset.extras.changes.replace(
  'Compressed for WebGL.',
  'Grouped meshes and separated four wheel pivots.',
)
for (const view of model.bufferViews) {
  if (view.buffer !== 1) continue
  delete view.extensions
  view.buffer = 0
}
let cursor = raw
for (const [i, bytes] of originals.entries()) {
  model.textures[i] = { source: i }
  model.images[i].mimeType = 'image/png'
  Object.assign(model.bufferViews[model.images[i].bufferView], {
    byteOffset: cursor,
    byteLength: bytes.length,
  })
  embed(bytes)
  cursor += bytes.length + (-bytes.length & 3)
}
model.buffers = [{ byteLength: cursor }]
const plain = encodeGLB(model, editable)
assert.equal(plain.length, plain.readUInt32LE(8))
await writeFile(new URL('../../output/stock-car/911-Turbo.glb', import.meta.url), plain)
console.log({
  bytes: data.length,
  triangles: glb.meshes.reduce((s, m) => s + glb.accessors[m.primitives[0].indices].count / 3, 0),
  meshes: glb.meshes.length,
})
