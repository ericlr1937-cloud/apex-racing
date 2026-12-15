// Rebuild from the two pinned sources named in assets/fleet/credits.md:
//   ASSET_ROOT/source = blendfiles, ASSET_ROOT/sr3 = stuntrally3
//   blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
//     -P experiments/stock-car/export-fleet.py -- "$ASSET_ROOT" "$ASSET_ROOT/raw"
//   node experiments/stock-car/pack-fleet.mjs "$ASSET_ROOT/raw" "$ASSET_ROOT/packed"
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { transform } from 'esbuild'
import meshopt from 'meshoptimizer'

const [, , sourceDir, outputDir] = process.argv
assert(sourceDir && outputDir && resolve(sourceDir) !== resolve(outputDir), 'Specify separate input and output directories')
const config = await readFile(new URL('./fleet.ts', import.meta.url), 'utf8')
const { code } = await transform(config, { loader: 'ts', format: 'esm' })
const { fleet } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const { MeshoptEncoder: encoder, MeshoptDecoder: decoder } = meshopt
await Promise.all([encoder.ready, decoder.ready, mkdir(outputDir, { recursive: true })])
const ext = 'EXT_meshopt_compression'
const align = (bytes, fill = 0) => Buffer.concat([bytes, Buffer.alloc(-bytes.length & 3, fill)])

function checkRig(meta, car) {
  const child = (parent, name) => {
    const node = parent.children.map(i => meta.nodes[i]).find(n => n.name === name)
    assert(node, car.id + ' missing ' + name)
    return node
  }
  const root = meta.nodes.find(n => n.name === car.id)
  const shell = child(root, 'Chassis')
  const body = shell.children.map(i => meta.nodes[i])
  for (const node of [root, shell, ...body]) {
    assert(!node.matrix && !node.translation && !node.rotation && !node.scale, 'Expected chassis-local vertices')
  }
  const surfaces = body.flatMap(n => meta.meshes[n.mesh].primitives.map(p => meta.materials[p.material].name))
  for (const name of ['paint', 'glass', 'LED', 'Tail']) assert(surfaces.includes(name), car.id + ' missing ' + name)
  let radius = 0
  for (const corner of ['FL', 'FR', 'RL', 'RR']) {
    const pivot = child(root, 'Steer_' + corner)
    const wheel = child(pivot, 'Wheel_' + corner)
    child(wheel, 'Tyre_' + corner)
    const [x, y, z] = pivot.translation
    assert(x * (corner[1] === 'L' ? -1 : 1) > 0 && Math.abs(x) < car.halfWidth)
    assert(Math.abs(z - (corner[0] === 'F' ? -car.frontAxle : car.rearAxle)) < 0.0001)
    radius += y / 4
  }
  assert(Math.abs(radius - car.radius) < 0.0001)
}

function pack(input, car) {
  assert.equal(input.toString('ascii', 0, 4), 'glTF')
  assert.equal(input.readUInt32LE(4), 2)
  assert.equal(input.readUInt32LE(8), input.length)
  const end = 20 + input.readUInt32LE(12)
  const meta = JSON.parse(input.toString('utf8', 20, end))
  const source = input.subarray(end + 8)
  checkRig(meta, car)
  const copyright = [car.tag + ' ' + car.name, car.author, car.license, car.source]
  if (car.license === 'CC BY 4.0') copyright.push('https://creativecommons.org/licenses/by/4.0/')
  if (car.id === 'brz') {
    copyright.push('Wheels adapted from Nissan Silvia S15 Custom by Socksthecat (CC BY 4.0)',
      'https://sketchfab.com/3d-models/nissan-silvia-s15-custom-2c3481e502c24d818d23a5eb2be8dac9')
  }
  copyright.push('Adapted from Stunt Rally Blender sources. Modified rig, lights, materials and UVs. See credits.md.')
  meta.asset.copyright = copyright.join(' | ')
  meta.extensionsUsed = [...(meta.extensionsUsed ?? []), ext]
  meta.extensionsRequired = [...(meta.extensionsRequired ?? []), ext]
  // Keep the images unchanged. Each mesh view stores a single Blender accessor.
  const chunks = []
  let offset = 0
  for (const [id, view] of meta.bufferViews.entries()) {
    const start = view.byteOffset ?? 0
    const bytes = source.subarray(start, start + view.byteLength)
    assert.equal(bytes.length, view.byteLength)
    let data
    if (meta.images.some(i => i.bufferView === id)) {
      assert.equal(bytes.toString('ascii', 1, 4), 'PNG')
      view.byteOffset = offset
      data = bytes
    } else {
      const accessors = meta.accessors.filter(a => a.bufferView === id)
      assert.equal(accessors.length, 1)
      const { count } = accessors[0]
      const byteStride = bytes.length / count
      const mode = view.target === 34963 ? 'INDICES' : 'ATTRIBUTES'
      data = Buffer.from(encoder.encodeGltfBuffer(bytes, count, byteStride, mode))
      const decoded = Buffer.alloc(bytes.length)
      decoder.decodeGltfBuffer(decoded, count, byteStride, data, mode)
      assert(decoded.equals(bytes), car.id + ' meshopt round trip failed at view ' + id)
      view.buffer = 1
      view.extensions = {
        [ext]: { buffer: 0, byteOffset: offset, byteLength: data.length, count, byteStride, mode },
      }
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

for (const car of fleet) {
  const file = car.id + '.glb'
  const input = await readFile(resolve(sourceDir, file))
  const output = pack(input, car)
  await writeFile(resolve(outputDir, file), output)
  console.log(file, input.length, '->', output.length, 'bytes')
}
