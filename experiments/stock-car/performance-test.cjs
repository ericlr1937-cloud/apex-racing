// Measure WebGL allocations from the same offline build on the same route. This
// estimates texture storage requested by the page, not total driver memory.
// Synchronous one-pixel readback makes frame timings include the GPU queue.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')

function instrument(realtime = false) {
  const api = WebGL2RenderingContext.prototype
  const textures = new Map(),
    bound = new Map(),
    buffers = new Map(),
    targets = new Map()
  const sizes = {
    [api.RGBA]: 4,
    [api.R8]: 1,
    [api.RG8]: 2,
    [api.RGB8]: 3,
    [api.RGBA8]: 4,
    [api.SRGB8_ALPHA8]: 4,
    [api.RGBA16F]: 8,
    [api.RGBA32F]: 16,
    [api.DEPTH_COMPONENT16]: 2,
    [api.DEPTH_COMPONENT24]: 4,
    [api.DEPTH_COMPONENT32F]: 4,
    [api.DEPTH24_STENCIL8]: 4,
    [api.RG16F]: 4,
    [api.RG32F]: 8,
  }
  // KTX2 is transcoded to the available GPU format. Count complete 4x4
  // blocks, including the final 2x2 and 1x1 levels of each mip chain.
  const blocks = {
    0x83f0: 8,
    0x83f1: 8,
    0x83f2: 16,
    0x83f3: 16,
    0x8c4c: 8,
    0x8c4d: 8,
    0x8c4e: 16,
    0x8c4f: 16,
    0x8d64: 8,
    0x9274: 8,
    0x9275: 8,
    0x9278: 16,
    0x9279: 16,
    0x8e8c: 16,
    0x8e8d: 16,
    0x93b0: 16,
    0x93d0: 16,
  }
  let unit = api.TEXTURE0,
    draws = 0,
    triangles = 0,
    uploads = 0,
    mirrors = 0,
    gl
  function hook(key, fn) {
    const impl = api[key]
    api[key] = function (...args) {
      gl = this
      fn(...args)
      return impl.apply(this, args)
    }
  }
  hook('activeTexture', (u) => {
    unit = u
  })
  hook('bindTexture', (target, tex) => bound.set(unit * 100000 + target, tex))
  hook('texStorage2D', (target, levels, format, w, h) => {
    const tex = bound.get(unit * 100000 + target)
    const block = blocks[format]
    if (!tex || !(sizes[format] || block)) throw Error('Unmeasured texture format ' + format)
    levels = Math.floor(levels)
    const faces = target === api.TEXTURE_CUBE_MAP ? 6 : 1
    let total = 0
    for (let i = 0; i < levels; i++) {
      const width = Math.max(1, w >> i),
        height = Math.max(1, h >> i)
      total +=
        faces * (block ? Math.ceil(width / 4) * Math.ceil(height / 4) * block : width * height * sizes[format])
    }
    textures.set(tex, {
      shape: [w, h, levels, faces, block ? 'block' + block : sizes[format]].join('x'),
      total,
      block,
    })
  })
  hook('texImage2D', (target, level, format, w, h) => {
    if (level !== 0 || w <= 1) return
    const cube = target >= api.TEXTURE_CUBE_MAP_POSITIVE_X && target <= api.TEXTURE_CUBE_MAP_NEGATIVE_Z
    const tex = bound.get(unit * 100000 + (cube ? api.TEXTURE_CUBE_MAP : target))
    const faces = cube ? 6 : 1
    if (!tex || !sizes[format] || !Number.isFinite(w * h)) throw Error('Unmeasured texImage2D ' + format)
    textures.set(tex, {
      shape: [w, h, 1, faces, sizes[format]].join('x'),
      total: w * h * faces * sizes[format],
    })
  })
  hook('viewport', (_x, _y, w, h) => {
    if (w === 4 * h && [96, 144, 224].includes(h)) mirrors++
  })
  hook('texSubImage2D', () => uploads++)
  hook('compressedTexSubImage2D', () => uploads++)
  hook('compressedTexImage2D', () => {
    throw Error('Unaccounted mutable compressed texture')
  })
  hook('deleteTexture', (tex) => textures.delete(tex))
  hook('bindBuffer', (target, buf) => targets.set(target, buf))
  hook('bufferData', (target, src) =>
    buffers.set(targets.get(target), typeof src === 'number' ? src : src.byteLength)
  )
  hook('deleteBuffer', (buf) => buffers.delete(buf))
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    hook(name, (...args) => {
      draws++
      if (args[0] === api.TRIANGLES)
        triangles +=
          (args[name.includes('Elements') ? 1 : 2] / 3) * (name.endsWith('Instanced') ? args.at(-1) : 1)
    })
  }
  const queue = [],
    px = new Uint8Array(4)
  let time,
    id = 0
  if (!realtime)
    window.requestAnimationFrame = (f) => {
      queue.push(f)
      return ++id
    }
  window.measure = (ms) => {
    draws = triangles = uploads = mirrors = 0
    time = (time ?? performance.now()) + ms
    const start = performance.now()
    for (const f of queue.splice(0)) f(time)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    return [performance.now() - start, draws, triangles, uploads, mirrors]
  }
  window.resources = () => {
    const values = Array.from(textures.values())
    const mb = (bytes) => +(bytes / 1048576).toFixed(2)
    const names = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : 'unknown',
      size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      textures: textures.size,
      shapes: values.map((t) => t.shape),
      error: gl.getError(),
      compressed: values.filter((t) => t.block).map((t) => t.shape),
      texStorageMiB: mb(values.reduce((sum, t) => sum + t.total, 0)),
      buffersMiB: mb([...buffers.values()].reduce((a, b) => a + b, 0)),
      largest: values
        .filter((t) => t.total >= 4 * 1048576)
        .sort((a, b) => b.total - a.total)
        .map((t) => [t.shape, mb(t.total)]),
    }
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, offline: true })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 160))
    })
    await page.addInitScript(instrument)
    const url = pathToFileURL(
      process.argv[2] || path.resolve(__dirname, '../../output/stock-car/APEX-27.html')
    ).href
    const start = Date.now()
    await page.goto(url + '?track=shanghai&cockpit=1' + (process.argv[3] || ''))
    await page.waitForFunction(() => document.querySelector('#loader').hidden, null, {
      polling: 100,
      timeout: 20000,
    })
    const measure = (n, ms) =>
      page.evaluate(([n, ms]) => Array.from({ length: n }, () => window.measure(ms)), [n, ms])
    await measure(1, 0)
    console.log('Ready ms', Date.now() - start)
    const grid = await page.evaluate(() => window.resources())
    console.log('Grid', JSON.stringify(grid))
    assert.equal(grid.error, 0)
    await page.keyboard.down('w')
    await measure(12, 100)
    const samples = await measure(90, 1000 / 60)
    await page.keyboard.up('w')
    const times = samples.map((x) => x[0]).sort((a, b) => a - b)
    const mean = (i) => +(samples.reduce((sum, row) => sum + row[i], 0) / samples.length).toFixed(2)
    console.log(
      '90 frames',
      JSON.stringify({
        msMean: mean(0),
        msMedian: times[45],
        msP95: times[85],
        draws: mean(1),
        triangles: mean(2),
        textureUploads: mean(3),
        mirrorFrames: samples.reduce((sum, s) => sum + s[4], 0),
      })
    )
    let firstCycle
    for (let round = 1; round <= 2; round++) {
      for (let j = 0; j < 5; j++) {
        await page.keyboard.press('c')
        await measure(1, 100)
      }
      await page.keyboard.press('r')
      await measure(1, 0)
      const result = await page.evaluate(() => window.resources())
      console.log('Camera cycle ' + round, JSON.stringify(result))
      assert.equal(result.error, 0)
      if (!firstCycle) firstCycle = result
      else {
        assert.equal(result.textures, firstCycle.textures)
        assert.equal(result.texStorageMiB, firstCycle.texStorageMiB)
        assert.equal(result.buffersMiB, firstCycle.buffersMiB)
      }
    }
    if (process.argv[4] === 'stress') {
      const click = (id) => page.evaluate((id) => document.getElementById(id).click(), id)
      const capture = async () => {
        await measure(1, 0)
        const r = await page.evaluate(() => window.resources())
        assert.equal(r.error, 0)
        return r
      }
      await page.keyboard.press('p')
      const seen = new Map()
      for (let j = 0; j < 6; j++) {
        await click('pitQuality')
        await capture() // resize the rear view target
        for (let k = 0; k < 2; k++) await click('pitCamera')
        const r = await capture() // force player livery upload
        const tier = await page.locator('#graphicLevel').textContent()
        const state = [r.textures, r.texStorageMiB, r.buffersMiB, ...r.size]
        console.log(tier, state, r.compressed)
        if (seen.has(tier)) assert.deepEqual(state, seen.get(tier))
        seen.set(tier, state)
        for (let k = 0; k < 3; k++) await click('pitCamera')
        await capture()
      }
      assert.equal(seen.size, 3)
      if ((await page.locator('#pitAdaptive').getAttribute('aria-pressed')) === 'false')
        await click('pitAdaptive')
      await click('resume')
      await page.keyboard.down('w')
      await measure(9, 300)
      const slow = await capture()
      assert(slow.size[0] < grid.size[0])
      await measure(620, 1000 / 60)
      const fast = await capture()
      assert.deepEqual(fast.size, grid.size)
      await page.keyboard.up('w')
      console.log('Adaptive resolution', grid.size, slow.size, fast.size)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
module.exports = { instrument }
if (require.main === module)
  main().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
