// Bake two neutral-pose meshes from APEX's own F26. Nothing to simplify on
// the user's main thread. Run after formula-build.mjs --field.
import { readFile, writeFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptSimplifier as meshopt } from 'meshoptimizer'
import assert from 'node:assert/strict'
const dir = new URL('../../output/stock-car/assets/formula/', import.meta.url)
await meshopt.ready
const glb = await readFile(new URL('F26-field.glb', dir))
const { scene } = await new GLTFLoader().parseAsync(
  glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length),
  '',
)
scene.updateMatrixWorld(true)
const shapes = [
  'paint',
  'Carbon',
  'Rubber',
  'Rim',
  'Intake',
  'Pearl',
  'Ceramic',
  'Visor',
  'Gold',
  'Tail',
  'Compound',
]
const chunks = []
for (const far of [false, true]) {
  const vertices = [],
    indices = []
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return
    const slot = shapes.indexOf(mesh.material.name)
    if (slot < 0 || (far && (slot === 5 || slot >= 8)) || (slot === 10 && mesh.name.includes('Wheel'))) return
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
    const { position, normal } = geometry.attributes
    const count = geometry.index.count
    const keep = slot === 0 ? (far ? 0.055 : 0.19) : slot === 2 ? (far ? 0.08 : 0.18) : far ? 0.018 : 0.045
    const [result] = meshopt.simplify(
      geometry.index.array,
      position.array,
      3,
      Math.floor((count * keep) / 3) * 3,
      far ? 0.012 : 0.0028,
    )
    const ids = new Map()
    for (const i of result) {
      if (!ids.has(i)) {
        ids.set(i, vertices.length / 7)
        vertices.push(
          position.getX(i),
          position.getY(i),
          position.getZ(i),
          normal.getX(i),
          normal.getY(i),
          normal.getZ(i),
          slot,
        )
      }
      indices.push(ids.get(i))
    }
  })
  assert(vertices.length / 7 < 65536 && vertices.every(Number.isFinite))
  // Counts, interleaved local position / normal / surface ID, padded u16 indices.
  const counts = new Uint32Array([vertices.length / 7, indices.length])
  const ids = new Uint16Array(indices.length + (indices.length % 2))
  ids.set(indices)
  for (const block of [counts, new Float32Array(vertices), ids]) chunks.push(Buffer.from(block.buffer))
  console.log(far ? 'Far' : 'Mid', vertices.length / 7, 'vertices', indices.length / 3, 'triangles')
}
await writeFile(new URL('F26-distance.bin', dir), Buffer.concat(chunks))
