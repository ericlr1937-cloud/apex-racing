import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

// Exercise the actual scene state and track switching. No WebGL context is
// needed here because the optional fixed HDR maps are omitted.
const source = await build({
  stdin: {
    contents: "export * from './weather'; export {setRoute} from './race'; export * as T from 'three'",
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  bundle: true, write: false, format: 'esm',
})
globalThis.document = {
  getElementById: id => id === 'catalog' ? {} : null, querySelectorAll: () => [], documentElement: {},
}
globalThis.location = new URL('https://example.invalid/?track=quays&weather=dynamic&weatherTime=12&lang=en')
globalThis.history = { replaceState: (_, __, url) => { globalThis.location = url } }
const { atmosphere, harbourWeather, wet, precipitation, cloudCover, elapsed, setRoute, T } =
  await import('data:text/javascript;base64,' + Buffer.from(source.outputFiles[0].contents).toString('base64'))
const route = await readFile(new URL('../../output/stock-car/assets/routes/Quays.csv', import.meta.url), 'utf8')
setRoute('quays', route)
const scene = new T.Scene(), sun = new T.DirectionalLight(), probe = new T.Texture()
const sky = atmosphere(null, scene, sun, new T.HemisphereLight(), () => probe, {})
const drops = scene.children.find(object => object.isLineSegments)
const state = () => [cloudCover.value, precipitation.value, wet.value]
assert.equal(sky.name(), 'Dynamic')
assert.ok(cloudCover.value > 0 && cloudCover.value < 1)
assert.equal(wet.value, 0)
elapsed.value = 18
sky.update()
assert.deepEqual(state(), [1, 1, 1])
assert.equal(drops.visible, true)
const dim = sun.intensity
sky.update(30)
assert.equal(drops.visible, false)
assert.equal(precipitation.value, 0)
assert.ok(wet.value > .9 && sun.intensity > dim)
sky.update(43)
assert.equal(cloudCover.value, 0)
assert.ok(wet.value > 0 && wet.value < .1)
sky.update(48)
assert.deepEqual(state(), [0, 0, 0])
sky.update(18)
assert.deepEqual(state(), [1, 1, 1])
assert.equal(sun.intensity, dim)
assert.equal(scene.environment, probe)
for (let frame = 0; frame < 3600; frame++) {
  const t = frame / 60
  const a = harbourWeather(t), b = harbourWeather(t + 1 / 60)
  for (const key of ['cover', 'rain', 'water']) {
    assert.ok(a[key] >= 0 && a[key] <= 1)
    assert.ok(Math.abs(b[key] - a[key]) < .004)
  }
}
sky.update(48)
for (const name of ['Sunset', 'Clear', 'Overcast', 'Rain']) {
  sky.cycle()
  assert.equal(sky.name(), name)
  assert.equal(sky.update(0), false)
  assert.equal(scene.children.length, 1)
}
assert.deepEqual(state(), [1, 1, 1])
assert.equal(drops.geometry.drawRange.count, Infinity)
sky.cycle()
assert.equal(location.searchParams.get('weather'), 'dynamic')
assert.equal(scene.children.length, 2)
setRoute('monza', route)
sky.select()
for (const name of ['Sunset', 'Clear', 'Overcast', 'Rain', 'Sunset']) {
  assert.equal(sky.name(), name)
  sky.cycle()
}
console.log('Harbour Drive weather cycle, film seeks, wet-road decay and fixed presets passed.')
