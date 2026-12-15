// node pack-mcl39.mjs /path/to/f1_2025_mclaren_mcl39.glb
// Independent concept by shunqi, CC BY 4.0. Source and changes travel in the GLB.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import meshopt from 'meshoptimizer'

const file = await readFile(process.argv[2])
assert.equal(createHash('sha256').update(file).digest('hex'), '51485dc78941018ff6ee9211aed3e609a70513615c12762835d43271e81abf19')
const end = file.readUInt32LE(12) + 20
const src = JSON.parse(file.toString('utf8', 20, end))
const info = src.asset.extras
const ext = 'EXT_meshopt_compression'
const { MeshoptEncoder: enc, MeshoptSimplifier: sim, MeshoptDecoder: dec } = meshopt
await Promise.all([enc.ready, sim.ready, dec.ready])
const out = {
  asset: {
    version: '2.0', extras: info,
    copyright: [info.title, info.author, info.source, info.license,
      'Adapted for APEX: simplified geometry, new pivots, repacked textures, revised materials, original driver.'].join(' | '),
  },
  scenes: [{ nodes: [0] }], scene: 0, nodes: [], materials: [], meshes: [], textures: [], images: [],
  bufferViews: [], accessors: [], extensionsUsed: [ext], extensionsRequired: [ext],
}
function source(index) {
  const v = src.bufferViews[index]
  const start = end + 8 + (v.byteOffset ?? 0)
  return file.subarray(start, start + v.byteLength)
}
function read(index) {
  const a = src.accessors[index], b = source(a.bufferView)
  const Type = a.componentType === 5126 ? Float32Array : Uint32Array
  const size = { SCALAR: 1, VEC3: 3, VEC2: 2 }[a.type]
  assert([5125, 5126].includes(a.componentType) && size)
  assert(!src.bufferViews[a.bufferView].byteStride || src.bufferViews[a.bufferView].byteStride === size * 4)
  return new Type(b.buffer, b.byteOffset + (a.byteOffset ?? 0), a.count * size).slice()
}
const align = (b, pad = 0) => Buffer.concat([b, Buffer.alloc(-b.length & 3, pad)])
const chunks = []
let total = 0, decoded = 0, triangles = 0, pixels = 0
function append(bytes) {
  const byteOffset = total
  const b = align(bytes)
  chunks.push(b)
  total += b.length
  return { buffer: 0, byteOffset, byteLength: bytes.length }
}
function accessor(array, size, bounds = {}) {
  const raw = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
  const count = array.length / size, byteStride = size * 4
  const mode = size === 1 ? 'TRIANGLES' : 'ATTRIBUTES'
  const bytes = Buffer.from(enc.encodeGltfBuffer(raw, count, byteStride, mode))
  const check = Buffer.alloc(raw.length)
  dec.decodeGltfBuffer(check, count, byteStride, bytes, mode)
  // TRIANGLES can cyclically permute the three indices, preserving winding.
  if (size !== 1) assert(check.equals(raw))
  else {
    for (let i = 0; i < array.length; i += 3) {
      const a = check.readUInt32LE(i * 4)
      const k = a === array[i] ? 0 : a === array[i + 1] ? 1 : 2
      for (let j = 0; j < 3; j++) assert.equal(check.readUInt32LE((i + j) * 4), array[i + (k + j) % 3])
    }
  }
  const bufferView = out.bufferViews.push({
    buffer: 1, byteOffset: decoded, byteLength: raw.length, target: size === 1 ? 34963 : 34962,
    extensions: { [ext]: { ...append(bytes), count, byteStride, mode } },
  }) - 1
  decoded += raw.length
  return out.accessors.push({
    bufferView, componentType: size === 1 ? 5125 : 5126, count,
    type: ['','SCALAR','VEC2','VEC3'][size], ...bounds,
  }) - 1
}
function texture(index, side) {
  const input = source(src.images[src.textures[index].source].bufferView)
  const jpeg = execFileSync('ffmpeg', [
    '-v', 'error', '-i', 'pipe:0', '-vf', 'scale=' + side + ':' + side + ':flags=lanczos',
    '-q:v', '2', '-pix_fmt', 'yuvj444p', '-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1',
  ], { input, maxBuffer: 4e6 })
  const bufferView = out.bufferViews.push(append(jpeg)) - 1
  const sourceIndex = out.images.push({ bufferView, mimeType: 'image/jpeg' }) - 1
  pixels += side * side
  return { index: out.textures.push({ source: sourceIndex }) - 1 }
}
const base = [384,512,768,128,1024,384,128,256,1024,128,256,512,0,0,768,128,384,128,768,384]
for (const [id, m] of src.materials.entries()) {
  const pbr = m.pbrMetallicRoughness
  const metal = [6,9,15,17].includes(id)
  out.materials.push({
    name: m.name, doubleSided: id <= 11,
    pbrMetallicRoughness: {
      baseColorTexture: base[id] ? texture(pbr.baseColorTexture.index, base[id]) : undefined,
      ...([0,2,4,5,8,11,16,19].includes(id) ?
        { metallicRoughnessTexture: texture(pbr.metallicRoughnessTexture.index, id === 8 ? 512 : 256) } :
        { metallicFactor: metal ? 0.78 : 0.12, roughnessFactor: metal ? 0.29 : 0.43 }),
    },
    normalTexture: [2,4,8,11].includes(id) ? texture(m.normalTexture.index, id === 8 ? 512 : 256) : undefined,
  })
}
function node(name, parent, props = {}) {
  const obj = { name, children: [], ...props }
  const i = out.nodes.push(obj) - 1
  parent?.children.push(i)
  return obj
}
const chassis = node('MCL39')
const corners = {}
for (const id of ['FL','FR','RL','RR']) {
  const front = id[0] === 'F', side = id[1] === 'L' ? -1 : 1
  const origin = front ? [side * 0.789105, 0.3605, -1.560419] : [side * 0.80055, 0.36, 2.008015]
  const camber = front ? side * (2.5 * Math.PI / 180) : 0
  const pivot = node('Steer_' + id, chassis, { translation: origin })
  const tilt = node('Camber_' + id, pivot, { rotation: [0, 0, Math.sin(camber / 2), Math.cos(camber / 2)] })
  corners[id] = { pivot, spin: node('Wheel_' + id, tilt), origin, camber }
}
function part(parent, material, position, normal, uv, indices, ratio = 1) {
  const [keep] = ratio < 1 ? sim.simplify(indices, position, 3, 3 * Math.floor(indices.length * ratio / 3),
    ratio < 0.2 ? 0.028 : 0.0025) : [indices]
  if (!keep.length) return
  // Remove vertices used by the other side and those discarded by simplification.
  const remap = new Map()
  const ids = keep.map(k => {
    if (!remap.has(k)) remap.set(k, remap.size)
    return remap.get(k)
  })
  function compact(input, width, grid) {
    const a = new Float32Array(width * remap.size)
    for (const [k, i] of remap)
      for (let j = 0; j < width; j++) a[i * width + j] = Math.round(input[k * width + j] * grid) / grid
    return a
  }
  const pos = compact(position, 3, 65536)
  const box = new T.Box3().setFromBufferAttribute(new T.BufferAttribute(pos, 3))
  const attributes = {
    POSITION: accessor(pos, 3, { min: box.min.toArray(), max: box.max.toArray() }),
    NORMAL: accessor(compact(normal, 3, 1024), 3),
  }
  if (uv) attributes.TEXCOORD_0 = accessor(compact(uv, 2, 65536), 2)
  parent.mesh ??= out.meshes.push({ primitives: [] }) - 1
  out.meshes[parent.mesh].primitives.push({ material, attributes, indices: accessor(ids, 1) })
  triangles += ids.length / 3
}
const ratios = [0.32,0.39,0.53,0.65,0.68,0.39,0.4,0.5,0.71,0.065,0.28,0.58,0,0,0.39,0.16,0.23,0.017,0.38,0.24]
for (const [i, n] of src.nodes.entries()) {
  if (n.mesh === undefined) continue
  const p = src.meshes[n.mesh].primitives[0], id = p.material
  // The tiny screw threads behind the wheel covers don't resolve on screen.
  if (!ratios[id]) continue
  const transform = new T.Matrix4().makeRotationY(Math.PI)
  transform.setPosition(0, 0.5431, -0.094)
  const parent = src.nodes.find(k => k.children?.includes(i))
  if (parent.matrix) transform.multiply(new T.Matrix4().fromArray(parent.matrix))
  const pos = new T.BufferAttribute(read(p.attributes.POSITION), 3).applyMatrix4(transform)
  const norm = new T.BufferAttribute(read(p.attributes.NORMAL), 3).transformDirection(transform)
  const uv = read(p.attributes.TEXCOORD_0), indices = read(p.indices)
  if (i !== 4 && i < 24) {
    part(chassis, id, pos.array, norm.array, uv, indices, ratios[id])
    continue
  }
  for (const side of [-1, 1]) {
    const { pivot, spin, origin, camber } = corners[(i === 4 || i >= 32 ? 'F' : 'R') + (side < 0 ? 'L' : 'R')]
    const idx = []
    for (let k = 0; k < indices.length; k += 3) {
      if (pos.getX(indices[k]) * side <= 0) continue
      idx.push(indices[k], indices[k + 1], indices[k + 2])
    }
    const local = new T.Matrix4().makeRotationZ(i === 4 ? 0 : -camber)
    local.multiply(new T.Matrix4().makeTranslation(...origin.map(v => -v)))
    // The source maps both sidewalls onto a single island. Reflect in
    // wheel space and restore the triangle winding so both inscriptions read.
    if (side > 0 && (id === 14 || id === 18)) {
      local.premultiply(new T.Matrix4().makeScale(1, 1, -1))
      for (let k = 0; k < idx.length; k += 3) {
        const a = idx[k]
        idx[k] = idx[k + 1]
        idx[k + 1] = a
      }
    }
    part(i === 4 ? pivot : spin, id, pos.clone().applyMatrix4(local).array,
      norm.clone().transformDirection(local).array, uv, new Uint32Array(idx), ratios[id])
  }
}
const driver = execFileSync(process.execPath, [
  fileURLToPath(new URL('formula-build.mjs', import.meta.url)), '--field', '--driver',
], { maxBuffer: 4e6 })
const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(driver).buffer, '')
const pilot = node('Driver', chassis, { translation: [0, 0.04, -0.12] })
scene.traverse(o => {
  if (!o.isMesh) return
  const { name, color, metalness, roughness } = o.material
  const tint = { Pearl: 0x12141a, paint: 0xff7108, Gold: 0xd7ff1c }[name]
  const mat = out.materials.push({ name: 'Driver_' + name, doubleSided: true, pbrMetallicRoughness: {
    baseColorFactor: [...(tint ? new T.Color(tint) : color).toArray(), 1],
    metallicFactor: metalness, roughnessFactor: roughness,
  } }) - 1
  const { position, normal } = o.geometry.attributes
  part(pilot, mat, position.array, normal.array, null, new Uint32Array(o.geometry.index.array))
})
for (const n of out.nodes) if (!n.children.length) delete n.children
out.buffers = [{ byteLength: total }, { byteLength: decoded, extensions: { [ext]: { fallback: true } } }]
const json = align(Buffer.from(JSON.stringify(out)), 32)
const words = (...values) => Buffer.from(new Uint32Array(values).buffer)
const glb = Buffer.concat([words(0x46546c67, 2, total + json.length + 28, json.length, 0x4e4f534a),
  json, words(total, 0x004e4942), ...chunks])
console.log({ triangles, decoded, bytes: glb.length, texturesMiB: pixels * 16 / 3 / 1048576 })
assert(triangles < 330000 && glb.length < 6e6)
await writeFile(new URL('../../output/stock-car/assets/formula/MCL39-close.glb', import.meta.url), glb)
