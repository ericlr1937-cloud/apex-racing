// Reuse the same parts and materials as the interactive car, without runtime
// light sprites, contact shadow planes or animation-only vertex colours.
const { chromium } = require('playwright')
const { build } = require('esbuild')
const { readFile, writeFile } = require('node:fs/promises')
const { resolve } = require('node:path')
const assert = require('node:assert/strict')
const out = resolve(__dirname, '../../output/stock-car')
async function exportCars() {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: __dirname,
      contents: `
        import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
        import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
        import { surface, fitDetails } from './details'
        import { fitDistanceDetails } from './gt-details'
        const decode = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer
        const load = async bytes => (await new GLTFLoader().parseAsync(bytes, '')).scene
        window.upgrade = async base64 => {
          const root = await load(decode(base64))
          root.traverse(node => {
            if (!node.isMesh) return
            node.material = node.material.clone()
            surface(node, node.material)
          })
          const corners = ['FL', 'FR', 'RL', 'RR']
          const chassis=root.getObjectByName('Chassis')
          const rig=corners.map(c => ({wheel:root.getObjectByName('Wheel_' + c),pivot:root.getObjectByName('Steer_' + c)}))
          fitDetails(chassis, rig)
          fitDistanceDetails(root,chassis,rig,[])
          // Export only the close-up model, leaving out the hidden low-detail hubs.
          const bin = await new GLTFExporter().parseAsync(root, { binary:true, trs:true })
          const checked = await load(bin)
          let tris = 0, hubs = 0
          checked.traverse(node => {
            if (!node.isMesh) return
            const geo = node.geometry
            tris += (geo.index || geo.attributes.position).count / 3
            if (node.name.startsWith('Wheel_hardware')) hubs++
            geo.computeBoundingSphere()
            if (!Number.isFinite(geo.boundingSphere.radius)) throw Error('Invalid geometry')
          })
          for (const c of corners) {
            const pivot = checked.getObjectByName('Steer_' + c)
            if(!pivot.getObjectByName('Wheel_' + c) || !pivot.getObjectByName('Brake_' + c)) throw Error('Rig ' + c)
          }
          const url = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.onerror = reject
            reader.readAsDataURL(new Blob([bin]))
          })
          return {tris, hubs, data: url.split(',')[1]}
        }
      `,
    },
    write: false,
    bundle: true,
    format: 'iife',
    target: 'es2022',
  })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const tab = await browser.newPage({ offline: true })
    tab.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text().slice(0, 200))
    })
    await tab.addScriptTag({ content: outputFiles[0].text })
    for (const id of [27, 91]) {
      const source = await readFile(resolve(out, 'XZ-' + id + '.glb'))
      const { data, hubs, tris } = await tab.evaluate(
        (encoded) => window.upgrade(encoded),
        source.toString('base64'),
      )
      const glb = Buffer.from(data, 'base64')
      const meta = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
      assert.equal(hubs, 4)
      assert.equal(glb.readUInt32LE(8), glb.length)
      assert(meta.images.every((image) => !image.uri && Number.isInteger(image.bufferView)))
      assert(meta.nodes.some((node) => node.name === 'GT equipment'))
      assert(meta.nodes.some((node) => node.name === 'Projector housings'))
      assert(!meta.nodes.some((node) => node.name === 'Distant hub'))
      assert(tris > 40621)
      await writeFile(resolve(out, 'XZ-' + id + '-GT.glb'), glb)
      console.log(id, 'checked', tris, 'triangles,', glb.length, 'bytes')
    }
  } finally {
    await browser.close()
  }
}
exportCars().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
