import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { candidates, surfaces, sourceSheet } from './sources.mjs'
import { createHash } from 'node:crypto'
import { downloads } from './downloads.mjs'
import { formula } from './formula.mjs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
export async function garageBuild(root, shared, offline) {
  const source = await build({
    stdin: {
      resolveDir: here,
      contents: `export * from './race';export {tracks} from './tracks';export {fleet} from './fleet';export {expansion} from './expansion'`,
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  })
  const engine = await import(
    'data:text/javascript;base64,' + Buffer.from(source.outputFiles[0].contents).toString('base64')
  )
  const { turbo, gt, tracks, fleet } = engine
  const cars = [
    {
      ...turbo,
      name: '911 Turbo',
      tag: 'Porsche · 1975',
      file: 'assets/930-web.glb',
      colors: [0x0b291c, 0xffefcb, 0x18456a, 0x99241a],
      author: 'Lionsharp Studios',
      license: 'CC BY 4.0',
      source:
        'https://sketchfab.com/3d-models/free-1975-porsche-911-930-turbo-8568d9d14a994b9cae59499f0dbed21e',
    },
    ...formula,
    ...downloads,
    ...engine.expansion,
    {
      ...gt,
      name: 'XZ GT #27',
      tag: 'Stunt Rally · GT',
      file: 'assets/XZ-garage.glb',
      colors: [0xff470c, 0xf8f7ef, 0x0069ea, 0xc6ef09],
      author: 'Neubi / CryHam',
      license: 'CC0',
      source:
        'https://github.com/stuntrally/blendfiles/tree/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/XZ',
    },
    ...fleet,
  ].map((car) => ({ ...car, colors: car.colors.slice() }))
  const ids = new Set()
  const paths = { ...shared }
  const embedded = {}
  for (const item of [...cars, ...tracks]) {
    if (ids.has(item.id) || !/^[a-z0-9-]+$/.test(item.id)) throw Error('Invalid id ' + item.id)
    ids.add(item.id)
    if (item.file) paths[item.id] = item.file
  }
  for (const car of cars) {
    if (
      !car.author?.trim() ||
      !car.license?.trim() ||
      car.colors.length !== 4 ||
      (car.license !== 'Original' && !car.source.startsWith('https://'))
    )
      throw Error('Invalid metadata ' + car.id)
    car.colors.push(
      0x0e1015,
      0xa2a7ac,
      0xebe8da,
      0xf9b316,
      0xcb2826,
      0xb22874,
      0x5831a1,
      0x076ed7,
      0x25c4c6,
      0xb4d718,
      0x0d5341,
      0x955236
    )
    const bytes = await readFile(resolve(root, car.file))
    car.size = bytes.length
    const digest = createHash('sha256').update(bytes).digest('hex')
    if (car.digest && car.digest !== digest) throw Error('Wrong mirror for ' + car.id)
    car.digest = digest
    const photo = 'assets/previews/' + car.id + '.jpg'
    if (!process.argv.includes('--draft') || process.argv.includes('--photos')) {
      const image = await readFile(resolve(root, photo))
      car.preview = offline ? 'data:image/jpeg;base64,' + image.toString('base64') : photo
    }
  }
  for (const route of tracks) {
    engine.setRoute(route.id, route.file ? await readFile(resolve(root, route.file), 'utf8') : '')
    route.km = (engine.lap / 1000).toFixed(3)
    // Keep the overview and start marker in the same orientation as the HUD.
    const pts = Array.from({ length: 360 }, (_, i) => {
      const p = engine.course(engine.finish + (i * engine.lap) / 360)
      return [-p.z, p.x]
    })
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1])
    const x0 = Math.min(...xs),
      y0 = Math.min(...ys)
    const w = Math.max(...xs) - x0,
      h = Math.max(...ys) - y0
    const scale = Math.min(236 / w, 106 / h)
    route.line = pts
      .map(([x, y]) =>
        [((x - x0 - w / 2) * scale + 130).toFixed(1), ((y - y0 - h / 2) * scale + 62).toFixed(1)].join(',')
      )
      .join(' ')
    route.source = route.file && route.id !== 'quays'
      ? 'https://github.com/TUMFTM/racetrack-database/blob/e59595d1f3573b30d1ded6a08984935b957688e0/tracks/' +
        route.file.split('/').pop()
      : ''
  }
  for (const [id, file] of Object.entries(paths)) {
    if (offline || id.startsWith('basis') || id.startsWith('draco')) {
      embedded[id] = file
      delete paths[id]
    }
  }
  const credits =
    fleet.length && !process.argv.includes('--draft')
      ? (
          await Promise.all(
            ['fleet', 'expansion', 'downloads'].map((dir) =>
              readFile(resolve(root, 'assets', dir, 'credits.md'), 'utf8')
            )
          )
        ).join('\n\n')
      : ''
  if (offline && !process.argv.includes('--draft')) {
    await writeFile(resolve(root, '模型与环境素材声明.md'), sourceSheet(cars))
  }
  const data = JSON.stringify({ cars, tracks, paths, offline, credits, surfaces, candidates }).replaceAll(
    '<',
    '\\u003c'
  )
  return { embedded, catalog: '<script type="application/json" id="catalog">' + data + '</script>' }
}
