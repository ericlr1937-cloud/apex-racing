// Build the web-only variant. Never rewrite the editable GLB or artwork.
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import meshopt from 'meshoptimizer'
const { MeshoptEncoder: encoder, MeshoptDecoder: decoder } = meshopt
await Promise.all([encoder.ready, decoder.ready])
const out = fileURLToPath(new URL('../../output/stock-car/', import.meta.url))
const tmp = await mkdtemp(join(tmpdir(), 'apex-textures-'))
const get = (name) => readFile(join(out, name))
const u32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
const align = (b, fill = 0) => Buffer.concat([b, Buffer.alloc(-b.length & 3, fill)])
async function compress(image, name, size) {
  const input = join(tmp, name + '.png'),
    result = join(tmp, name + '.ktx2')
  await writeFile(input, image)
  execFileSync(process.env.BASISU || 'basisu', [
    '-ktx2',
    '-file',
    input,
    '-output_file',
    result,
    '-mipmap',
    '-q',
    '230',
    '-no_alpha',
    ...(size ? ['-resample', String(size), String(size)] : []),
  ])
  const data = await readFile(result)
  assert.equal(data.toString('ascii', 1, 7), 'KTX 20')
  return data
}
try {
  const car = await get('XZ-27.glb')
  const end = 20 + car.readUInt32LE(12)
  const meta = JSON.parse(car.toString('utf8', 20, end))
  const source = car.subarray(end + 8)
  const ext = 'EXT_meshopt_compression',
    ktx = 'KHR_texture_basisu'
  meta.extensionsRequired = [ext, ktx]
  meta.extensionsUsed.push(ext, ktx)
  const chunks = []
  let offset = 0,
    raw = 0,
    packed = 0
  for (const [id, view] of meta.bufferViews.entries()) {
    const bytes = source.subarray(view.byteOffset, view.byteOffset + view.byteLength)
    const image = meta.images.find((i) => i.bufferView === id)
    let data
    if (image) {
      // The tyre is composited with lettering on a Canvas2D at runtime.
      data = image.name === 'XZ_Tire' ? bytes : await compress(bytes, image.name)
      if (data !== bytes) image.mimeType = 'image/ktx2'
      view.byteLength = data.length
      view.byteOffset = offset
    } else {
      const access = meta.accessors.filter((a) => a.bufferView === id)
      assert.equal(access.length, 1)
      const count = access[0].count,
        byteStride = bytes.length / count
      const mode = view.target === 34963 ? 'INDICES' : 'ATTRIBUTES'
      data = Buffer.from(encoder.encodeGltfBuffer(bytes, count, byteStride, mode))
      // Preserve vertex order, UV seams, wheel pivots and dent indices exactly.
      const check = Buffer.alloc(bytes.length)
      decoder.decodeGltfBuffer(check, count, byteStride, data, mode)
      assert(check.equals(bytes))
      view.buffer = 1
      view.extensions = {
        [ext]: { buffer: 0, byteOffset: offset, byteLength: data.length, count, byteStride, mode },
      }
      raw += bytes.length
      packed += data.length
    }
    chunks.push(align(data))
    offset += chunks.at(-1).length
  }
  for (const tex of meta.textures) {
    if (meta.images[tex.source].mimeType !== 'image/ktx2') continue
    tex.extensions = { [ktx]: { source: tex.source } }
    delete tex.source
  }
  meta.buffers = [
    { byteLength: offset },
    { byteLength: source.length, extensions: { [ext]: { fallback: true } } },
  ]
  const json = align(Buffer.from(JSON.stringify(meta)), 32)
  const glb = Buffer.concat([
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
  const rival = await compress(await get('assets/paint-91.png'), 'rival', 2048)
  await writeFile(join(out, 'assets/XZ-27-web.glb'), glb)
  await writeFile(join(out, 'assets/paint-91-web.ktx2'), rival)
  console.log({ raw, packed, glb: glb.length, rival: rival.length })
} finally {
  await rm(tmp, { force: true, recursive: true })
}
