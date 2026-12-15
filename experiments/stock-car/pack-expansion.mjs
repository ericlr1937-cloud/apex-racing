// node experiments/stock-car/pack-expansion.mjs SOURCE_RAW OUTPUT_PACKED
// Rebuild inputs and source revisions: assets/expansion/credits.md.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { transform } from 'esbuild'
import meshopt from 'meshoptimizer'

const [, , sourceDir, outputDir] = process.argv
assert(
  sourceDir && outputDir && resolve(sourceDir) !== resolve(outputDir),
  'Use separate input and output directories'
)
const config = await readFile(new URL('./expansion.ts', import.meta.url), 'utf8')
const { code } = await transform(config, { loader: 'ts', format: 'esm' })
const { expansion } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const { MeshoptEncoder: encoder, MeshoptDecoder: decoder } = meshopt
await Promise.all([encoder.ready, decoder.ready, mkdir(outputDir, { recursive: true })])
const ext = 'EXT_meshopt_compression'
const align = (bytes, fill = 0) => Buffer.concat([bytes, Buffer.alloc(-bytes.length & 3, fill)])

function checkRig(meta, car) {
  const child = (parent, name) => {
    const node = (parent.children ?? []).map((i) => meta.nodes[i]).find((n) => n.name === name)
    assert(node, car.id + ' missing ' + name)
    return node
  }
  const root = meta.nodes.find((n) => n.name === car.id)
  assert(root, car.id + ' missing root')
  const chassis = child(root, 'Chassis')
  const body = (chassis.children ?? []).map((i) => meta.nodes[i]).filter((n) => n.mesh !== undefined)
  const materials = body.flatMap((n) =>
    meta.meshes[n.mesh].primitives.map((p) => meta.materials[p.material].name)
  )
  for (const material of ['paint', 'glass'])
    assert(materials.includes(material), car.id + ' missing material ' + material)
  let radius = 0
  for (const corner of ['FL', 'FR', 'RL', 'RR']) {
    const pivot = child(root, 'Steer_' + corner)
    const wheel = child(pivot, 'Wheel_' + corner)
    child(wheel, 'Tyre_' + corner)
    const [x, y, z] = pivot.translation
    assert(x * (corner[1] === 'L' ? -1 : 1) > 0)
    assert(
      Math.abs(z - (corner[0] === 'F' ? -car.frontAxle : car.rearAxle)) < 0.00015,
      car.id + ' axle ' + corner + ' expected ' + car.frontAxle + '/' + car.rearAxle + ' got ' + z
    )
    radius += y / 4
  }
  assert(Math.abs(radius - car.radius) < 0.00015, car.id + ' tyre contact height')
}

function pack(input, car) {
  assert.equal(input.toString('ascii', 0, 4), 'glTF')
  assert.equal(input.readUInt32LE(4), 2)
  assert.equal(input.readUInt32LE(8), input.length)
  const end = 20 + input.readUInt32LE(12)
  const meta = JSON.parse(input.toString('utf8', 20, end))
  const source = input.subarray(end + 8)
  checkRig(meta, car)
  assert(!meta.images?.length, car.id + ' unexpected uncompressed or external texture')
  meta.asset.copyright = [
    car.name,
    car.author,
    car.license,
    car.source,
    'Modified chassis, steering and rolling rig; materials rebuilt. See credits.md.',
  ].join(' | ')
  meta.extensionsUsed = [...(meta.extensionsUsed ?? []), ext]
  meta.extensionsRequired = [...(meta.extensionsRequired ?? []), ext]
  const chunks = []
  let offset = 0
  for (const [id, view] of meta.bufferViews.entries()) {
    const start = view.byteOffset ?? 0
    const bytes = source.subarray(start, start + view.byteLength)
    assert.equal(bytes.length, view.byteLength)
    const accessors = meta.accessors.filter((a) => a.bufferView === id)
    assert.equal(accessors.length, 1)
    const { count } = accessors[0]
    const byteStride = bytes.length / count
    const mode = view.target === 34963 ? 'INDICES' : 'ATTRIBUTES'
    const data = Buffer.from(encoder.encodeGltfBuffer(bytes, count, byteStride, mode))
    const decoded = Buffer.alloc(bytes.length)
    decoder.decodeGltfBuffer(decoded, count, byteStride, data, mode)
    assert(decoded.equals(bytes), car.id + ' meshopt round trip at view ' + id)
    view.buffer = 1
    view.extensions = {
      [ext]: { buffer: 0, byteOffset: offset, byteLength: data.length, count, byteStride, mode },
    }
    chunks.push(align(data))
    offset += chunks.at(-1).length
  }
  meta.buffers = [
    { byteLength: offset },
    { byteLength: source.length, extensions: { [ext]: { fallback: true } } },
  ]
  const json = align(Buffer.from(JSON.stringify(meta)), 32)
  const header = Buffer.from(input.subarray(0, 20))
  header.writeUInt32LE(28 + json.length + offset, 8)
  header.writeUInt32LE(json.length, 12)
  const bin = Buffer.alloc(8)
  bin.writeUInt32LE(offset)
  bin.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([header, json, bin, ...chunks])
}

for (const car of expansion) {
  const file = car.id + '.glb'
  const input = await readFile(resolve(sourceDir, file))
  const result = pack(input, car)
  await writeFile(resolve(outputDir, file), result)
  console.log(file, input.length, '->', result.length, 'bytes')
}
