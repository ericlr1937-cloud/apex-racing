// Run with node m4-check.mjs after downloading the M4. Test the same decoded
// meshes as the garage and the film, including the mirrored right-hand nodes.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * as T from 'three'
      export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
      export { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder.module.js'
      export { rigBMW } from './club-rig'
    `,
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  bundle: true, format: 'iife', globalName: 'probe', write: false,
})
const source = new URL('../../output/stock-car/assets/downloads/car.glb', import.meta.url)
const glb = await readFile(source)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: outputFiles[0].text })
  const result = await page.evaluate(async base64 => {
    const { T, GLTFLoader, MeshoptDecoder, rigBMW } = window.probe
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '')
    rigBMW(scene)
    const maps = new Set()
    const wheels = ['FL', 'FR', 'RL', 'RR'].map(side => {
      const wheel = scene.getObjectByName('Wheel_' + side)
      const tyre = wheel.children.find(o => o.material.name === 'Rubber')
      const { index, attributes: { position: p, normal: n, uv } } = tyre.geometry
      maps.add(tyre.material.map)
      let area = 0, reversed = 0, maxSpan = 0, maxGap = 0
      const a = new T.Vector3(), b = a.clone(), c = a.clone(), normal = a.clone()
      for (let i = 0; i < index.count; i += 3) {
        const j = index.getX(i), k = index.getX(i + 1), l = index.getX(i + 2)
        a.fromBufferAttribute(p, j)
        b.fromBufferAttribute(p, k)
        c.fromBufferAttribute(p, l)
        normal.fromBufferAttribute(n, j)
        const face = b.sub(a).cross(c.sub(a))
        area += face.length()
        if (face.dot(normal) < 0) reversed += face.length()
        const u = [uv.getX(j), uv.getX(k), uv.getX(l)]
        maxSpan = Math.max(maxSpan, Math.max(...u) - Math.min(...u))
      }
      for (let i = 0; i < 72; ++i) {
        wheel.rotation.x = i * Math.PI / 36
        if (side[0] === 'F') wheel.parent.rotation.y = .45 * Math.sin(wheel.rotation.x)
        tyre.updateWorldMatrix(true, false)
        let gap = Infinity
        for (let j = 0; j < p.count; ++j)
          gap = Math.min(gap, a.fromBufferAttribute(p, j).applyMatrix4(tyre.matrixWorld).y)
        maxGap = Math.max(maxGap, Math.abs(gap))
      }
      return { side, reversed: reversed / area, maxSpan, maxGap, frontSide: tyre.material.side === T.FrontSide }
    })
    return { wheels, textures: maps.size, mapped: Boolean([...maps][0]?.isTexture) }
  }, glb.toString('base64'))
  assert.equal(result.textures, 1)
  assert.ok(result.mapped)
  for (const wheel of result.wheels) {
    assert.ok(wheel.frontSide && wheel.reversed < .001, wheel.side + ' tyre faces inward')
    assert.ok(wheel.maxSpan < .1, wheel.side + ' UV seam crosses the sidewall')
    assert.ok(wheel.maxGap < .001, wheel.side + ' rolling radius error exceeds 1 mm')
  }
  console.table(result.wheels)
} finally {
  await browser.close()
}
