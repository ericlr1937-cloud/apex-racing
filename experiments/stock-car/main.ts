/// <reference path="./three-r184.d.ts" />
import * as T from 'three'
import { t, tr } from './language'
import { atmosphere, wet, elapsed, precipitation } from './weather'
import { driveSound } from './drive-sound'
import { reflectionPass } from './reflections'
import { createTunnel } from './wind'
import { surveyView } from './ims'
import { gearbox } from './controls'
import { wheelDisplay } from './formula-display'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { rigImport } from './import-rig'
import { rigBMW } from './club-rig'
import { download, type Progress } from './download'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder.module.js'
import { levels, profiles, quality, readQuality, saveQuality, pixelRatio, Resolution } from './quality'
import { clearShanghai, updateShanghai, type ParkImages } from './shanghai'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  Race,
  course,
  clamp,
  isRoadCourse,
  isClassic,
  hasGarage,
  setChassis,
  setRoute,
  trackId,
  frontAxle,
  halfLength,
  halfWidth,
  tyreRadius,
  type Mode,
  type Control,
} from './race'
import { isPaint, paintShop, wraps } from './paint'
import { locations } from './locations'
import { direct, frameShot, directorButton, reelLength } from './director'
import { filmLens } from './lens'
import { installCapture } from './capture'
import { filmButton, makeFilm } from './export'
import { setupGarage, picker, filePaths, initialCar, initialTrack, replay, type Venue, type Model } from './garage'
import { replayButton, startReplay } from './replay'
import { createGridAudio, prepareGridAudio, type CarSound } from './grid-audio'
import { courtyard, inCourt, lowBeam } from './classic'
import { cockpit } from './cockpit'
import { clearTrackMaps, track, point, refreshMaps } from './track'
import { surfaces } from './surfaces'
import { venues } from './venues'
import { colors as legacyPaint, sparks, vehicle } from './vehicle'
import { cameraNames, carCamera, samplePose, setRoadPose } from './pose'
import { updateHud, refreshRoute, showBox } from './hud'

const el = (id: string) => document.getElementById(id)!
const body = document.body
const canvas = el('screen') as HTMLCanvasElement
const dialog = el('help') as HTMLDialogElement
const pit = el('pit') as HTMLDialogElement
const held = new Set<Control>()
const cams = Array.from(document.querySelectorAll<HTMLButtonElement>('.cameras button'))
const swatches = Array.from(document.querySelectorAll<HTMLButtonElement>('.swatches button'))
while (initialCar && swatches.length < initialCar.colors.length) {
  const button = document.createElement('button')
  swatches[0].parentElement!.append(button)
  swatches.push(button)
}
function select(group: HTMLButtonElement[], n: number) {
  group.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === n)))
}
async function bytes(name: string, signal?: AbortSignal) {
  if (filePaths?.[name]) {
    const response = await fetch(filePaths[name], { signal })
    if (!response.ok) throw Error(name + ' HTTP ' + response.status)
    return new Uint8Array(await response.arrayBuffer())
  }
  const block = el('data-' + name)
  const base64 = block.textContent!
  if (!hasGarage) block.remove()
  const fast = (Uint8Array as typeof Uint8Array & { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> })
    .fromBase64
  if (fast) return fast(base64)
  const text = atob(base64)
  const result = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) result[i] = text.charCodeAt(i)
  return result
}
async function texture(name: string, loader: T.TextureLoader | HDRLoader, signal?: AbortSignal) {
  const url = URL.createObjectURL(
    new Blob([await bytes(name, signal)], {
      type:
        loader instanceof HDRLoader
          ? 'application/octet-stream'
          : ['depot', 'roof', 'quay', 'gardens'].includes(name)
            ? 'image/webp'
          : name === 'tree'
            ? 'image/png'
            : 'image/jpeg',
    })
  )
  try {
    return await loader.loadAsync(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Redirect the transcoder to local blobs so even file:// never contacts a CDN.
async function loadCars(
  renderer: T.WebGLRenderer,
  car?: Model,
  signal?: AbortSignal,
  first = true,
  progress?: Progress
) {
  const model = car?.id
  if (replay) {
    const glb = await new GLTFLoader().parseAsync((await bytes('field')).buffer,'')
    return { glb, applyPaint: () => {}, design: undefined, yardMaps: undefined }
  }
  const classic = model ? model === '930' : isClassic
  const gt = model ? model === 'xz' : !isClassic
  const names =
    first && (classic || hasGarage)
      ? ['brick', 'brickNormal', 'brickArm', 'stone', 'stoneNormal', 'stoneArm']
      : []
  if (gt) names.push('rival')
  const [body, code, decoder, ...textures] = await Promise.all([
    car && filePaths?.[car.id]
      ? download(car, signal, progress)
      : bytes(model ?? (classic ? 'classic' : 'car'), signal),
    ...['basisJS', 'basisWASM', ...names].map((id) => bytes(id, signal)),
  ])
  signal?.throwIfAborted()
  progress?.('decode', body.length)
  const url = (data: Uint8Array<ArrayBuffer>, type: string) => URL.createObjectURL(new Blob([data], { type }))
  const js = url(code, 'text/javascript'),
    wasm = url(decoder, 'application/wasm')
  const files = textures.map((data) => url(data, 'image/ktx2'))
  const manager = new T.LoadingManager().setURLModifier((name) =>
    name === 'basis_transcoder.js' ? js : name === 'basis_transcoder.wasm' ? wasm : name
  )
  const ktx = new KTX2Loader(manager).setWorkerLimit(2).detectSupport(renderer)
  let draco: DRACOLoader | undefined
  const decoderURLs: Record<string, string> = {}
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx)
    if (model === '458') {
      decoderURLs['draco_wasm_wrapper.js'] = url(await bytes('dracoJS'), 'text/javascript')
      decoderURLs['draco_decoder.wasm'] = url(await bytes('dracoWASM'), 'application/wasm')
      draco = new DRACOLoader(
        new T.LoadingManager().setURLModifier((name) => decoderURLs[name] ?? name)
      ).setWorkerLimit(2)
      loader.setDRACOLoader(draco)
    }
    const [glb, maps] = await Promise.all([
      loader.parseAsync(body.buffer, ''),
      Promise.all(files.map((file) => ktx.loadAsync(file))),
    ])
    signal?.throwIfAborted()
    if (model === '458' || model === 'concept') rigImport(glb.scene, model)
    else if (model === 'm4') rigBMW(glb.scene)
    const design = gt ? maps.pop() : undefined
    const yardMaps = maps.length ? maps : undefined
    if (!design) return { glb, design, applyPaint: () => {}, yardMaps }
    const paints = new Map<T.CompressedTexture, number>([[design, 2]])
    glb.scene.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return
      const material = obj.material as T.MeshStandardMaterial
      if (material.name === 'Livery' && material.map instanceof T.CompressedTexture)
        paints.set(material.map, 1)
    })
    if (paints.size < 2) throw Error('Missing livery')
    const sources = Array.from(paints, ([tex, divisor]) => ({ tex, divisor, chain: tex.mipmaps.slice() }))
    function applyPaint() {
      for (const { tex, divisor, chain } of sources) {
        const budget = Math.min(renderer.capabilities.maxTextureSize, profiles[quality.level].paint / divisor)
        const first = chain.findIndex((level) => level.width <= budget)
        if (first < 0 || tex.image.width === chain[first].width) continue
        tex.dispose()
        tex.mipmaps = chain.slice(first)
        tex.image = { width: chain[first].width, height: chain[first].height }
        tex.needsUpdate = true
      }
    }
    applyPaint()
    return { glb, design, applyPaint, yardMaps }
  } finally {
    ktx.dispose()
    draco?.dispose()
    for (const u of Object.values(decoderURLs)) URL.revokeObjectURL(u)
    for (const u of [js, wasm, ...files]) URL.revokeObjectURL(u)
  }
}

let surveyData: Uint8Array | undefined
async function readRoute(venue: Venue, signal?: AbortSignal) {
  const csv = venue.file ? new TextDecoder().decode(await bytes(venue.id, signal)) : ''
  const data = venue.id === 'ims' ? await bytes('surveyIMS', signal) : undefined
  if (data && data.length !== 576 * 1024 * 4) throw Error('Invalid IMS survey')
  signal?.throwIfAborted()
  setRoute(venue.id, csv)
  surveyData = data
  refreshRoute()
}

// Collect resources before disposal. The two cars share unmodified geometry,
// paint maps and tyre maps, and all venues share the asphalt texture set.
function release(roots: T.Object3D[], keep: T.Texture[] = []) {
  const resources = new Set<{ dispose(): void }>()
  for (const root of roots) {
    root.removeFromParent()
    root.traverse((o) => {
      if (o instanceof T.InstancedMesh) resources.add(o)
      if (!(o instanceof T.Mesh || o instanceof T.Sprite || o instanceof T.Line || o instanceof T.Points))
        return
      resources.add(o.geometry)
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        resources.add(mat)
        for (const value of Object.values(mat))
          if (value instanceof T.Texture && !keep.includes(value)) resources.add(value)
      }
    })
  }
  for (const resource of resources) resource.dispose()
}

function audio() {
  let ctx: AudioContext | undefined,
    gain: GainNode,
    driving: ReturnType<typeof driveSound> | undefined
  let on = false,
    lastSlip = -1
  let tyre: GainNode
  let recordBus: MediaStreamAudioDestinationNode | undefined
  let recordInput: GainNode | undefined
  let music: AudioBuffer | undefined, scoreNode: AudioBufferSourceNode | undefined
  let loading = false, temporary = false, muted = false
  let musicGain: GainNode
  let engines: ReturnType<typeof createGridAudio> | undefined
  function grid(time: number, cars: readonly CarSound[], trackside: number) {
    if (!ctx || !on) return
    engines ??= createGridAudio(ctx, musicGain, () => bytes('gridStart'))
    engines.update(time, cars, trackside)
  }
  function stopMusic() {
    engines?.silence()
    scoreNode?.stop()
    scoreNode?.disconnect()
    scoreNode = undefined
  }
  function preview() {
    if (!on && !muted) {
      toggle()
      temporary = true
    }
    if (!ctx || !on || loading || music) return
    loading = true
    const context = ctx
    void bytes(replay ? 'gridScore' : 'score').then(data => context.decodeAudioData(data.slice().buffer))
      .then(buffer => { music = buffer })
      .catch(error => console.warn('Director score unavailable', error))
      .finally(() => { loading = false })
  }
  function leave() {
    stopMusic()
    if (temporary) { toggle(); muted = false }
  }
  function play(time: number) {
    if (!on || !ctx || !music) return false
    if (!scoreNode) {
      scoreNode = ctx.createBufferSource()
      scoreNode.buffer = music
      scoreNode.loop = true
      scoreNode.loopStart = Math.max(0, music.duration - reelLength)
      scoreNode.loopEnd = music.duration
      scoreNode.connect(musicGain)
      scoreNode.start(0,scoreNode.loopStart + time)
    }
    return true
  }
  function output() {
    if (!on || !ctx) return
    if (!recordBus) {
      recordBus = ctx.createMediaStreamDestination()
      // Leave the user's speakers unchanged. Make the quieter engine usable
      // on a recorded track and retain headroom for the separate impact bus.
      recordInput = ctx.createGain()
      recordInput.gain.value = 2.8
      const limit = ctx.createDynamicsCompressor()
      limit.threshold.value = -9
      limit.knee.value = 6
      limit.ratio.value = 12
      limit.attack.value = 0.002
      limit.release.value = 0.08
      if (!replay) {
        gain.connect(recordInput)
        tyre.connect(recordInput)
      }
      recordInput.connect(limit).connect(recordBus)
      musicGain.connect(recordBus)
    }
    return recordBus.stream
  }
  function toggle() {
    if (!ctx) {
      ctx = new AudioContext({sampleRate:48000})
      musicGain = ctx.createGain()
      musicGain.gain.value = 0.62
      musicGain.connect(ctx.destination)
      if (!replay) initDrivingAudio(ctx)
    }
    on = !on
    temporary = false
    muted = !on
    if (!on) stopMusic()
    if (on) void ctx.resume()
    else void ctx.suspend()
    body.classList.toggle('quiet', !on)
    el('sound').setAttribute('aria-label', tr(on ? '关闭声音' : '开启声音'))
  }
  function initDrivingAudio(ctx: AudioContext) {
    gain = ctx.createGain()
    gain.connect(ctx.destination)
    // Reuse a single band-limited noise loop as the tyres approach the grip limit.
    tyre = ctx.createGain()
    tyre.gain.value = 0
    tyre.connect(ctx.destination)
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1450
    band.Q.value = 2.6
    source.connect(band).connect(tyre)
    source.start()
    driving = driveSound(ctx, gain, source, hasGarage ? () => bytes('grandstand') : undefined)
  }
  function sound(rpm: number, gas: boolean, paused: boolean, slip = 0, race?: Race, inside = false) {
    if (!ctx || !on) return
    const t = ctx.currentTime
    driving?.(rpm, race?.throttle ?? Number(gas), paused, race, inside, wet.value, precipitation.value)
    const scrub = paused ? 0 : Math.round(slip * 50) / 50
    if (lastSlip !== scrub) tyre.gain.setTargetAtTime(scrub * 0.17, t, 0.045)
    lastSlip = scrub
  }
  function impact(force: number) {
    if (!ctx || !on) return
    const length = ctx.sampleRate * 0.4
    const buf = ctx.createBuffer(1, length, ctx.sampleRate)
    const samples = buf.getChannelData(0)
    for (let i = 0; i < length; i++)
      samples[i] = (Math.random() - 0.5) * Math.exp((-7 * i) / length) * clamp(force * 0.12, 0.08, 0.7)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1600
    src.connect(filter)
    filter.connect(ctx.destination)
    if (recordBus) filter.connect(recordBus)
    src.start()
  }
  return { toggle, sound, impact, grid, output, preview, leave, play, stopMusic }
}
async function start() {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.89
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene() as T.Scene & {
    environmentIntensity: number
    backgroundRotation: T.Euler
    environmentRotation: T.Euler
  }
  const camera = new T.PerspectiveCamera(31, 1, 0.055, 1000)
  const loader = new T.TextureLoader()
  const compact = matchMedia('(pointer: coarse)').matches || renderer.capabilities.maxTextureSize < 8192
  readQuality(compact)
  const resolution = new Resolution()
  if (initialCar) setChassis(initialCar)
  let colors = initialCar?.colors ?? legacyPaint
  let grain: T.Texture | undefined
  let crown: HTMLImageElement | undefined
  const racePark: ParkImages = {}
  let pitKit: T.BufferGeometry | undefined
  const loadPitKit = async (id: string) => {
    if (id !== 'shanghai' || pitKit) return
    try {
      const { scene } = await new GLTFLoader().parseAsync((await bytes('pitKit')).buffer, '')
      const unit = scene.getObjectByName('Shanghai_pit_plant')
      if (!(unit instanceof T.Mesh)) throw new Error('Missing pit equipment')
      pitKit = unit.geometry
    } catch (err) {
      console.warn('Using low-detail pit roof', err)
    }
  }
  const loadGrain = async () => {
    if (!grain) grain = await texture('leather', loader).catch(() => undefined)
  }
  // Retain the decoded foliage for other park layouts, not one GPU texture per venue.
  const loadTrees = async (id: string) => {
    if ((id === 'shanghai' || id === 'quays') && hasGarage) {
      const layers = id === 'quays' ? ['gardens'] as const : ['gardens', 'facade', 'zinc'] as const
      await Promise.all(layers.map(async key => {
        if (!racePark[key]) {
          const tile = await texture(key, loader, AbortSignal.timeout(4500)).catch(() => undefined)
          if (tile) racePark[key] = tile.image as HTMLImageElement
        }
      }))
      if (racePark.gardens) return
    }
    if (crown || (id !== 'shanghai' && id !== 'quays' && venues[id]?.landscape !== 'park')) return
    const tree = await texture('tree', loader).catch(() => undefined)
    crown = tree?.image as HTMLImageElement | undefined
  }
  async function loadPortrait() {
    if (!replay || compact || quality.level === 'standard' ||
      new URLSearchParams(location.search).get('portrait') === 'off') return
    try {
      const data = await bytes('portrait', AbortSignal.timeout(8000))
      const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '')
      for (const id of ['FL', 'FR', 'RL', 'RR']) {
        if (!scene.getObjectByName('Wheel_' + id) || !scene.getObjectByName('Steer_' + id))
          throw Error('Incomplete close-up rig')
      }
      return scene
    } catch (err) {
      console.warn('Using field car for close-ups', err)
    }
  }
  const [loaded, panorama, diff, norm, arm, photos, sunset, overcast, distanceGrid, portrait] = await Promise.all([
    loadCars(renderer, initialCar, undefined, true, (phase, n) => {
      if (initialCar)
        el('status').textContent =
          initialCar.name +
          '    /    ' +
          (phase === 'decode' ? '3D' : Math.floor((n * 100) / initialCar.size) + '%')
    }),
    texture('sky', new HDRLoader()),
    texture('road', loader),
    texture('normal', loader),
    texture('arm', loader),
    hasGarage ? surfaces(async (name) => (await texture(name, loader)).image as HTMLImageElement) : undefined,
    hasGarage ? texture('sunset', new HDRLoader()).catch(() => undefined) : undefined,
    hasGarage ? texture('overcast', new HDRLoader()).catch(() => undefined) : undefined,
    replay ? bytes('distanceGrid') : undefined,
    loadPortrait(),
    isClassic && loadGrain(),
    initialTrack && loadTrees(initialTrack.id),
    initialTrack && loadPitKit(initialTrack.id),
    initialTrack && readRoute(initialTrack),
  ])
  let { applyPaint } = loaded
  // Share the sharpest level of the prefiltered light probe with the sky
  // and both mirrors. Do not retain an extra 6-face HDR cube or scratch atlas.
  const makeEnvironment = () => {
    const pmrem = new T.PMREMGenerator(renderer)
    const environment = pmrem.fromEquirectangular(panorama)
    pmrem.dispose()
    panorama.dispose()
    scene.environment = scene.background = environment.texture
    return environment
  }
  let environment = makeEnvironment()
  const sunlight = new T.DirectionalLight(0xffb065, 4.4)
  sunlight.castShadow = true
  const shadowSize = profiles[quality.level].shadow
  sunlight.shadow.mapSize.set(shadowSize, shadowSize)
  Object.assign(sunlight.shadow.camera, { near: 5, far: 66, left: -7, right: 7, top: 6, bottom: -6 })
  sunlight.shadow.camera.updateProjectionMatrix()
  sunlight.shadow.normalBias = 0.018
  sunlight.shadow.bias = -0.00007
  sunlight.shadow.radius = 2
  const fill = new T.HemisphereLight(0xd1e3ff, 0xaf9eac, 0.54)
  scene.add(sunlight, sunlight.target, fill)
  const weather = atmosphere(renderer, scene, sunlight, fill, () => environment.texture, { sunset, overcast })
  const yard = loaded.yardMaps ? courtyard(loaded.yardMaps, environment.texture, compact) : undefined
  const roadRoot = new T.Scene()
  const reflections = reflectionPass(renderer, scene, sunlight)
  scene.add(roadRoot)
  let updateRoad = track(roadRoot, diff, norm, arm, photos, surveyData, crown, pitKit, racePark)
  if (replay) {
    inCourt.value = false
    if (typeof AudioBuffer !== 'undefined') prepareGridAudio()
    if (new URLSearchParams(location.search).get('weather') === 'sunset') {
      fill.intensity = .94
      scene.environmentIntensity = .43
    }
    startReplay(scene, renderer, camera, loaded.glb.scene, distanceGrid!, weather.tick, updateRoad, audio(), compact,
      signal => bytes('gridScore', signal), portrait)
    return
  }
  let player = vehicle(loaded.glb.scene, undefined, colors[0]),
    other = vehicle(loaded.glb.scene, loaded.design, colors[2])
  const cabinColor = player.pigment.clone()
  const fx = sparks(scene)
  scene.add(player.root, other.root)
  other.root.visible = false
  const sound = audio()
  let cabin: ReturnType<typeof cockpit> | undefined
  const params = new URLSearchParams(location.search)
  body.classList.toggle('shanghai', isRoadCourse)
  if (isRoadCourse && !hasGarage) {
    document.title = 'APEX — XZ GT 27 · 上海国际赛车场'
    el('venue').textContent = '上海国际赛车场'
    el('series').innerHTML = 'GT<br> SERIES'
    el('tour').textContent = '椭圆试车场'
    el('drive').firstChild!.textContent = '车手试驾'
  }
  if (isClassic && !hasGarage) {
    document.title = 'APEX — 911 Turbo · ' + el('venue').textContent
    el('series').innerHTML = 'CLASSIC<br> SERIES'
    el('drive').firstChild!.textContent = '开始试驾'
    if (!isRoadCourse) el('tour').lastChild!.textContent = '上海国际赛车场'
    swatches.forEach((b, i) => {
      b.style.setProperty('--c', '#' + new T.Color(colors[i]).getHexString())
      b.setAttribute('aria-label', ['森林绿', '象牙白', '海湾蓝', '石榴红'][i])
    })
  }
  el('tour').onclick = () => {
    const url = new URL(location.href)
    if (isRoadCourse) {
      url.search = isClassic ? '?paint=' + color : ''
    } else {
      url.search = (isClassic ? '?track=shanghai&paint=' : '?track=shanghai&cockpit=1&paint=') + color
    }
    location.assign(url.href)
  }
  const orbit = new OrbitControls(camera, canvas)
  orbit.enableDamping = true
  orbit.dampingFactor = 0.095
  orbit.enablePan = false
  orbit.maxPolarAngle = Math.PI / 2 + 0.08
  orbit.minPolarAngle = 0.136
  orbit.minDistance = 1.1
  orbit.maxDistance = yard ? 17 : 9.05
  let race = new Race('garage'),
    preset = 0,
    color = 0,
    chase = 0
  let saveSelection: (() => void) | undefined
  let exporting: AbortController | undefined
  const spaces = hasGarage ? locations(renderer, compact,
    (id, hdr, signal) => texture(id, hdr ? new HDRLoader() : loader, signal),
    () => { if (orbit.enabled) { view(preset, true); dirty = true } },
    () => saveSelection?.(), hint
  ) : undefined
  let goal: { eye: T.Vector3; aim: T.Vector3 } | undefined
  let hintTimer = 0,
    acc = 0
  function hint(label: string) {
    el('hint').innerText = label
    el('hint').hidden = false
    clearTimeout(hintTimer)
    hintTimer = window.setTimeout(() => {
      el('hint').hidden = true
    }, 1750)
  }
  function view(n: number, snap = false) {
    preset = n
    select(cams, n)
    const aspect = camera.aspect
    const mobile = aspect < 0.88
    const views = yard
      ? [
          [6.04, 0.898, -7.67, -0.074, 0.695, -0.225],
          [2.8, 0.934, -6.82, 0.16, 0.548, -1.93],
          [3.33, 0.42, -2.1, 0.78, 0.343, -1.25],
          [-7.3, 1.66, 8.91, 0, 0.596, 0.185],
        ]
      : [
          [5.02, 1.15, -5.44, 0, 0.545, -0.19],
          [-1.76, 0.89, -4.84, -0.14, 0.56, -1.65],
          [-2.62, 0.637, -2.4, -0.76, 0.346, -1.436],
          [-4.36, 1.49, 5.16, 0, 0.63, 0.21],
        ]
    const [x, y, z, a, b, c] = views[n]
    const aim = new T.Vector3(a, b, c)
    const eye = new T.Vector3(x, y, z)
    const environmental = spaces?.stage && (n === 0 || n === 3)
    if (environmental) {
      if (n === 0) {
        eye.set(4.45, 1.12, -5.27)
        aim.set(0, 0.748, -0.15)
      } else eye.set(-4.94, 1.48, 6.68)
    }
    if (hasGarage && !isClassic) {
      const size = Math.max(halfLength / 2.185, halfWidth / 0.965)
      if (n === 2) {
        aim.set(halfWidth * 0.82, tyreRadius, -frontAxle)
        eye.copy(aim).addScaledVector(new T.Vector3(2.55, 0.077, -0.85), tyreRadius / 0.32)
      } else {
        eye.multiplyScalar(size)
        aim.multiplyScalar(size)
        if (carInfo?.id === 'formula') aim.y = 0.52
      }
    }
    const factor = clamp(aspect / 1.61, yard ? 0.91 : 0.82, 1.06)
    camera.fov = T.MathUtils.radToDeg(
      2 *
        Math.atan(
          (Math.tan(environmental ? 0.218 : yard ? 0.144 : 0.268) * 1.61) /
            (mobile ? aspect / (yard ? 0.91 : 0.814) : aspect / factor)
        )
    )
    const panelHeight = body.classList.contains('painting') ? el('paintShop').offsetHeight : 0
    if (panelHeight && n === 0) {
      const fit = Math.max(1, (innerWidth * 0.38) / Math.max(1, innerHeight - panelHeight))
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov) / 2) * fit))
    }
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      Math.round(innerWidth * (mobile && n === 0 && !yard ? 0.044 : 0)),
      panelHeight
        ? Math.round(panelHeight * 0.5)
        : Math.round(innerHeight * (mobile ? 0.08 : 0.038)),
      innerWidth,
      innerHeight
    )
    camera.updateProjectionMatrix()
    orbit.minDistance = n === 2 ? 1.2 : n === 1 ? 2.1 : 3
    orbit.maxPolarAngle = Math.PI / 2 + 0.04
    goal = { aim, eye }
    if (snap) {
      camera.position.copy(eye)
      orbit.target.copy(aim)
      orbit.update()
      goal = undefined
    }
  }
  function resizeBuffer() {
    const ratio = pixelRatio(innerWidth, innerHeight, devicePixelRatio, compact, resolution.scale)
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio)
    el('pixelCount').textContent = canvas.width + ' × ' + canvas.height
  }
  function resize() {
    if (exporting) return
    resolution.reset()
    resizeBuffer()
    camera.aspect = innerWidth / innerHeight
    if (race.mode === 'garage') view(preset, true)
    else camera.updateProjectionMatrix()
    dirty = true
  }
  let dirty = true
  function showGraphics() {
    if (hasGarage) el('skyName').textContent = weather.name()
    el('graphicLevel').textContent = tr(profiles[quality.level].label)
    el('adaptiveState').textContent = quality.adaptive ? t('开', 'On') : t('关', 'Off')
    el('pitAdaptive').setAttribute('aria-pressed', String(quality.adaptive))
  }
  function applyGraphics() {
    saveQuality()
    showGraphics()
    resolution.reset()
    resizeBuffer()
    applyPaint()
    refreshMaps()
    const size = profiles[quality.level].shadow
    if (size !== sunlight.shadow.mapSize.x) {
      sunlight.shadow.map?.dispose()
      sunlight.shadow.map = null
      sunlight.shadow.mapSize.set(size, size)
      sunlight.shadow.needsUpdate = true
    }
    dirty = true
  }
  showGraphics()
  if (hasGarage)
    el('pitWeather').onclick = () => {
      weather.cycle()
      reflections.reset()
      cabin?.restore(scene.environment!)
      showGraphics()
      if (!pit.open) hint(weather.name())
      dirty = true
    }
  el('pitQuality').onclick = () => {
    quality.level = levels[(levels.indexOf(quality.level) + 1) % levels.length]
    applyGraphics()
  }
  el('pitAdaptive').onclick = () => {
    quality.adaptive = !quality.adaptive
    applyGraphics()
  }
  const invalidate = () => {
    dirty = true
  }
  orbit.addEventListener('change', invalidate)
  orbit.addEventListener('start', () => {
    goal = undefined
    select(cams, -1)
  })
  function mode(next: Mode) {
    if (next !== race.mode)
      chase =
        next === 'manual' && (params.has('cockpit') || (hasGarage && isClassic) || (!yard && isRoadCourse))
          ? cameraNames.indexOf('车手')
          : yard
            ? cameraNames.indexOf('跟车')
            : 0
    race = new Race(next)
    const scaled = resolution.scale !== 1
    resolution.reset()
    if (scaled) resizeBuffer()
    acc = 0
    const run = next !== 'garage',
      demo = next === 'demo'
    body.classList.toggle('run', run)
    body.classList.toggle('manual', next === 'manual')
    body.classList.remove('clean')
    held.clear()
    player.repair()
    other.repair()
    fx.step(2)
    other.root.visible = run
    other.pigment.setHex(colors[color === 2 ? 0 : 2])
    el('restart').innerText = demo ? t('重播', 'Replay') : t('重置', 'Reset')
    pit.close()
    el('finishMenu').hidden = true
    el('spotter').hidden = true
    el('hint').hidden = true
    orbit.enabled = !run
    spaces?.display(!run)
    camera.clearViewOffset()
    camera.up.set(0, 1, 0)
    camera.aspect = innerWidth / innerHeight
    if (!run) view(0, true)
    dirty = true
  }
  function cycleCamera() {
    if (race.mode !== 'manual') return
    chase = (chase + 1) % cameraNames.length
    resolution.reset(false)
    dirty = true
  }
  const chaseMount = new T.Object3D()
  let display: ReturnType<typeof wheelDisplay> | undefined
  function follow(driverPose: typeof race.player) {
    if (race.mode === 'manual') {
      const name = cameraNames[chase]
      if (name === '车手') {
        if (carInfo?.id === 'formula') {
          camera.position
            .set(0, 0.744, -0.126)
            .applyQuaternion(player.root.quaternion)
            .add(player.root.position)
          setRoadPose(chaseMount, driverPose)
          camera.quaternion.copy(chaseMount.quaternion)
          camera.rotateX(-0.18)
          camera.fov = camera.aspect < 1 ? 94 : 82
          display ??= wheelDisplay(scene)
          camera.updateProjectionMatrix()
        }
        return
      }
      if (name === '跟车') {
        setRoadPose(chaseMount, driverPose)
        carCamera(camera, chaseMount, name)
      } else carCamera(camera, player.root, name)
      return
    }
    // Only the standalone collision replay has direction changes, shake and cuts.
    const state = race.player
    const f = course(state.s)
    const t = race.time
    let x: number, h: number, z: number, look: number, aim: number, fov: number
    const u = clamp((t - 1.34) / 1.75, 0, 1)
    const gap = race.other.d - state.d
    let lateral = gap * 0.5
    if (t < 1.05) {
      x = 3.2 - 2.12 * t
      h = 1.61 + t
      z = 6.83
      look = 4
      aim = 0.57
      fov = 44
    } else if (t < 1.66) {
      x = gap * 0.5 + 0.55
      h = 9.5 - (t - 1.05) * 2.45
      z = 2.85
      look = (race.other.s - state.s) * 0.5 - 0.24
      aim = 0.37
      fov = 48
    } else if (t < 2.72) {
      x = -3.29 + u
      h = 1.29 + 0.5 * u
      z = -7.15
      look = 0.88 - 2.75 * u
      aim = 0.68
      fov = 40
    } else {
      x = 4.77
      h = 1.21
      z = 6.88
      look = 1.7
      aim = 0.66
      fov = 39
      lateral = 0.25
    }
    const age = t - race.last
    const shake = age < 0.39 ? 0.055 * Math.exp(-age * 7) : 0
    x = clamp(x, -f.leftWall + 0.58 - state.d, f.rightWall - 0.58 - state.d)
    const offset = new T.Vector3(x + shake * Math.cos(t * 128), h + shake * Math.sin(t * 103), z)
    const tilt = new T.Quaternion().setFromEuler(new T.Euler(0, f.heading, f.bank, 'YXZ'))
    camera.position.copy(player.root.position).add(offset.applyQuaternion(tilt))
    camera.up.set(0, 1, 0).applyQuaternion(tilt)
    const target = point(state.s + look, state.d + lateral, aim)
    camera.lookAt(target)
    camera.fov =
      camera.aspect < 1
        ? T.MathUtils.radToDeg(2 * Math.atan((Math.tan((fov * Math.PI) / 360) * 1.28) / camera.aspect))
        : fov
    camera.updateProjectionMatrix()
  }
  function key(name: string) {
    const map: Record<string, Control> = {
      KeyW: 'gas',
      ArrowUp: 'gas',
      KeyS: 'brake',
      ArrowDown: 'brake',
      KeyA: 'left',
      ArrowLeft: 'left',
      KeyD: 'right',
      ArrowRight: 'right',
    }
    return map[name]
  }
  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (document.documentElement.requestFullscreen)
      void document.documentElement
        .requestFullscreen()
        .catch(() => hint(t('可使用浏览器的全屏模式', 'Use your browser’s full screen mode')))
    else hint(t('可使用浏览器的全屏模式', 'Use your browser’s full screen mode'))
  }
  function pause() {
    if (race.mode === 'garage') return
    clear()
    el('hint').hidden = true
    refreshPit()
    pit.showModal()
  }
  function refreshPit() {
    el('pitVenue').textContent =
      el('venue').textContent + (isRoadCourse ? t('   /   弯道制动辅助', '   /   Brake assist') : '')
    el('pitView').textContent = tr(cameraNames[chase])
    el('pitAudio').textContent = body.classList.contains('quiet') ? t('关闭', 'Off') : t('开启', 'On')
    el('resume').textContent = race.finished ? t('重播演示', 'Replay') : t('继续驾驶', 'Resume')
    el('restart').textContent = race.mode === 'demo' ? t('重播', 'Replay') : t('重置', 'Reset')
  }
  const box = hasGarage ? gearbox(() => race, hint, invalidate) : undefined
  let lab: ReturnType<typeof createTunnel> | undefined
  function closeLab() {
    lab?.dispose()
    lab = undefined
    orbit.enabled = true
    body.classList.remove('tunnel')
    clear()
    resize()
    renderer.renderLists.dispose()
    const url = new URL(location.href)
    if (url.searchParams.has('lab')) {
      url.searchParams.delete('lab')
      history.replaceState(null, '', url)
    }
  }
  function openLab(scan: boolean) {
    if (!hasGarage || lab || race.mode !== 'garage' || picker?.open || (scan && !surveyData)) return
    clear()
    sound.sound(race.rpm, false, true)
    orbit.enabled = false
    inCourt.value = false
    body.classList.remove('clean')
    body.classList.add('tunnel')
    lab = scan
      ? surveyView(renderer, surveyData!, closeLab)
      : createTunnel(renderer, player.root, environment.texture, closeLab)
  }
  if (hasGarage) {
    el('aero').onclick = () => openLab(false)
    el('survey').onclick = () => openLab(true)
  }
  window.addEventListener('keydown', (e) => {
    if (exporting) {
      if (e.code === 'Escape') exporting.abort()
      return
    }
    if (body.classList.contains('painting')) return
    if (lab) {
      if (e.code === 'Escape') closeLab()
      return
    }
    if (e.target instanceof HTMLInputElement || dialog.open || e.altKey || e.metaKey || e.ctrlKey) return
    if (hasGarage && e.code === 'KeyJ' && e.shiftKey && !e.repeat && !stepped) {
      e.preventDefault()
      void exportFilm()
      return
    }
    if (e.code === 'KeyK' && e.shiftKey && !e.repeat && capture && !capture.active &&
        !stepped && race.mode === 'garage' && !picker?.open && !e.isComposing) {
      e.preventDefault()
      if (!directing) toggleDirector()
      if (directing) {
        sound.stopMusic()
        oneTake = true
        prepare = true
        body.classList.add('preparing')
      }
      return
    }
    if (directing) {
      if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyJ')) toggleDirector()
      if (!e.repeat && e.code === 'KeyM') { sound.toggle(); sound.preview() }
      if (!e.repeat && e.code === 'KeyF') fullscreen()
      return
    }
    if (hasGarage && !picker?.open && race.mode === 'garage' && e.code === 'KeyJ' && !e.repeat) {
      toggleDirector()
      return
    }
    if (hasGarage && race.mode === 'garage' && !e.repeat && (e.code === 'KeyG' || e.code === 'KeyT')) {
      el(e.code === 'KeyG' ? 'garage' : 'tour').click()
      return
    }
    if (picker?.open) return
    if (hasGarage && e.code === 'KeyB' && !e.repeat) {
      if (race.mode === 'garage') spaces?.next()
      else el('pitWeather').click()
      return
    }
    if (pit.open) {
      if (e.code === 'KeyP') pit.close()
      if (e.code === 'KeyF') fullscreen()
      if (e.code === 'KeyR') mode(race.mode)
      if (e.code === 'KeyC') el('pitCamera').click()
      if (e.code === 'KeyM') el('pitSound').click()
      return
    }
    const press = key(e.code)
    if (press) {
      e.preventDefault()
      if (press === 'gas' && race.mode === 'garage') mode('manual')
      held.add(press)
      dirty = true
      return
    }
    if (e.repeat) return
    switch (e.code) {
      case 'KeyV':
        openLab(false)
        break
      case 'KeyL':
        openLab(true)
        break
      case 'KeyQ':
        box?.shift(-1)
        break
      case 'KeyE':
        box?.shift(1)
        break
      case 'KeyX':
        box?.shift(0)
        break
      case 'Escape':
      case 'KeyP':
        e.preventDefault()
        pause()
        break
      case 'F1':
      case 'F3':
        if (race.mode === 'manual') {
          e.preventDefault()
          showBox(e.code === 'F1' ? 'F1' : 'F3')
        }
        break
      case 'KeyC':
        if (race.mode === 'manual') cycleCamera()
        else if (race.mode === 'garage') view((preset + 1) % 4)
        break
      case 'BracketLeft':
      case 'BracketRight':
      case 'PageUp':
      case 'PageDown':
        if (race.mode === 'manual' && cameraNames[chase] === '车手' && cabin && carInfo?.id !== 'formula') {
          e.preventDefault()
          hint(
            cabin.adjust(
              e.code === 'PageUp' ? 0.01 : e.code === 'PageDown' ? -0.01 : 0,
              e.code === 'BracketLeft' ? -2 : e.code === 'BracketRight' ? 2 : 0
            )
          )
          dirty = true
        }
        break
      case 'KeyH':
        body.classList.toggle('clean')
        break
      case 'KeyF':
        fullscreen()
        break
      case 'KeyR':
        mode(race.mode)
        break
      case 'KeyM':
        sound.toggle()
        break
    }
  })
  window.addEventListener('keyup', (e) => {
    held.delete(key(e.code))
    dirty = true
  })
  const touches = document.querySelectorAll<HTMLButtonElement>('[data-key]')
  for (const btn of touches) {
    const code = btn.dataset.key as Control
    btn.onpointerdown = (e) => {
      btn.setPointerCapture(e.pointerId)
      held.add(code)
      btn.classList.add('pressed')
    }
    btn.onlostpointercapture = () => {
      held.delete(code)
      btn.classList.remove('pressed')
    }
  }
  const clear = () => {
    held.clear()
    touches.forEach((b) => b.classList.remove('pressed'))
    dirty = true
  }
  window.addEventListener('blur', clear)
  el('pause').onclick = pause
  el('resume').onclick = () => (race.finished ? mode('demo') : pit.close())
  el('pitScreen').onclick = fullscreen
  el('pitCamera').onclick = () => {
    cycleCamera()
    el('pitView').textContent = tr(cameraNames[chase])
  }
  el('pitSound').onclick = () => {
    sound.toggle()
    el('pitAudio').textContent = body.classList.contains('quiet') ? t('关闭', 'Off') : t('开启', 'On')
  }
  el('pitInfo').onclick = () => dialog.showModal()
  el('exitDemo').onclick = () => mode('garage')
  el('replay').onclick = () => mode('demo')
  el('camera').onclick = () => {
    cycleCamera()
    hint(tr(cameraNames[chase]))
  }
  el('drive').onclick = () => mode('manual')
  el('watch').onclick = () => mode('demo')
  el('back').onclick = () => mode('garage')
  el('restart').onclick = () => mode(race.mode)
  el('sound').onclick = sound.toggle
  el('full').onclick = fullscreen
  el('info').onclick = () => {
    clear()
    dialog.showModal()
  }
  el('close').onclick = () => dialog.close()
  cams.forEach((button, i) => (button.onclick = () => view(i)))
  let carInfo = initialCar
  let custom = ''
  const readStyle = (id: string, raw: string | null = null) => {
    try { raw ??= localStorage.getItem('apex.livery.' + id) } catch {}
    return wraps.find((w) => w.id === raw)?.id ?? 'plain'
  }
  let style = carInfo ? readStyle(carInfo.id, params.get('livery')) : 'plain'
  const colorHex = (n: number) => '#' + n.toString(16).padStart(6, '0')
  const current = () => custom || colorHex(colors[color])
  function plainColor() {
    try {
      const hex = localStorage.getItem('apex.solid.' + carInfo?.id)
      if (hex && isPaint(hex)) return hex
    } catch {}
    return colorHex(colors[0])
  }
  const storedPaint = (id: string, raw: string | null = null) => {
    try {
      raw ??= localStorage.getItem('apex.paint.' + id)
    } catch { /* private mode */ }
    const tint = raw && isPaint(raw) ? raw : ''
    return { tint, index: Math.trunc(clamp(Number(raw) || 0, 0, swatches.length - 1)) }
  }
  function persistPaint(value: string) {
    if (!carInfo) return
    try {
      localStorage.setItem('apex.paint.' + carInfo.id, value)
      localStorage.setItem('apex.livery.' + carInfo.id, style)
      if (style === 'plain') localStorage.setItem('apex.solid.' + carInfo.id, current())
    } catch { /* private mode */ }
    saveSelection?.()
  }
  function previewPaint(n: number) {
    player.pigment.setHex(n)
    dirty = true
  }
  function commitCustom(value: string, nextStyle = style) {
    style = nextStyle
    player.setGraphics(style)
    custom = value
    select(swatches, -1)
    previewPaint(parseInt(value.slice(1), 16))
    persistPaint(value)
  }
  const mixer = hasGarage
    ? paintShop(
        current, previewPaint, commitCustom, () => style,
        (id) => { player.setGraphics(id); dirty = true },
        plainColor, () => view(preset, true)
      )
    : undefined
  swatches.forEach((button, i) => {
    button.onclick = () => {
      custom = ''
      color = i
      select(swatches, i)
      previewPaint(colors[i])
      mixer?.label()
      persistPaint(String(i))
    }
  })
  let graphicsLost = false
  document.addEventListener('visibilitychange', () => {
    prev = performance.now()
    if (!document.hidden) return
    sound.stopMusic()
    clear()
    sound.sound(race.rpm, false, true)
    if (race.mode !== 'garage' && race.time > 0 && !race.finished && !pit.open && !dialog.open) pause()
  })
  canvas.addEventListener('webglcontextlost', () => {
    sound.stopMusic()
    exporting?.abort()
    graphicsLost = true
    clear()
    if (race.mode !== 'garage' && !pit.open && !dialog.open) pause()
    el('status').textContent = t('图形设备已暂停，正在恢复画面…', 'Restoring graphics…')
    el('loader').hidden = false
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (lab) closeLab()
    environment.dispose()
    environment = makeEnvironment()
    weather.select(true)
    reflections.reset()
    cabin?.restore(scene.environment!)
    if (yard) yard.background = yard.environment = environment.texture
    spaces?.restore()
    graphicsLost = false
    resize()
    el('loader').hidden = true
  })
  window.addEventListener('resize', resize)
  resize()
  if (carInfo) {
    const defaultTint = params.has('livery') ? wraps.find((w) => w.id === style)?.color : undefined
    const { tint, index } = storedPaint(carInfo.id, params.get('paint') ?? (defaultTint || null))
    player.setGraphics(style)
    if (tint) {
      commitCustom(tint)
      mixer?.label()
    } else swatches[index].click()
  } else if (params.has('paint')) swatches[Number(params.get('paint'))]?.click()
  if (!params.has('drive') && !params.has('cockpit')) await spaces?.start()
  saveSelection = setupGarage(
    async (item, signal, progress) => {
      clear()
      if ('line' in item) {
        await Promise.all([loadTrees(item.id), loadPitKit(item.id)])
        signal.throwIfAborted()
        await readRoute(item, signal)
        clearShanghai()
        clearTrackMaps()
        release([...roadRoot.children], [diff, norm, arm])
        updateRoad = track(roadRoot, diff, norm, arm, photos, surveyData, crown, pitKit, racePark)
        weather.select()
        reflections.reset()
        cabin?.restore(scene.environment!)
        showGraphics()
        mode('garage')
        hint(tr(item.name) + '  /  ' + item.km + ' km')
      } else {
        const next = await loadCars(renderer, item, signal, false, progress)
        if (item.id === '930') await loadGrain()
        signal.throwIfAborted()
        setChassis(item)
        try {
          const { tint, index: paint } = storedPaint(item.id)
          const a = vehicle(next.glb.scene, undefined, tint ? parseInt(tint.slice(1), 16) : item.colors[paint])
          const nextStyle = readStyle(item.id)
          a.setGraphics(nextStyle)
          const b = vehicle(next.glb.scene, next.design, item.colors[paint === 2 ? 0 : 2])
          if (cabin && (cabin.classic || item.id === '930')) {
            release([cabin.interior], [cabin.target.texture])
            cabin.target.dispose()
            cabin = undefined
          }
          release([player.root, other.root])
          player = a
          other = b
          other.root.visible = false
          scene.add(player.root, other.root)
          colors = item.colors
          color = paint
          custom = tint
          style = nextStyle
          select(swatches, tint ? -1 : color)
          mixer?.label()
          applyPaint = next.applyPaint
          carInfo = item
        } catch (error) {
          if (carInfo) setChassis(carInfo)
          throw error
        }
        mode('garage')
      }
      renderer.renderLists.dispose()
      dirty = true
    },
    () => custom || color, () => style, () => spaces?.id ?? 'court'
  )
  window.addEventListener('apex-language', () => {
    showGraphics()
    refreshPit()
    dirty = true
  })
  picker?.addEventListener('close', clear)
  if (params.has('drive') || params.has('cockpit')) {
    mode('manual')
    if (params.has('drive') && !params.has('cockpit')) chase = params.get('view') === 'chase' ? 1 : 0
  }
  let prev = performance.now()
  const tick = 1 / 120
  const lastPlayer = { ...race.player }, shownPlayer = { ...race.player }
  const lastOther = { ...race.other }, shownOther = { ...race.other }
  let directing = false, reel = 0
  let drivingTime = 0
  let prepare = false, oneTake = false
  let studioShadow: T.Scene | undefined
  let capture: ReturnType<typeof installCapture> | undefined
  let story = new Race('manual')
  let optical: ReturnType<typeof filmLens> | undefined
  const stepped = hasGarage && params.get('director') === 'frames'
  const filmCamera = new T.PerspectiveCamera(30,1,0.045,1000)
  const filmed = (time?: number) => {
    if (body.classList.contains('capturing')) canvas.dispatchEvent(new CustomEvent('apex-frame',{detail:time}))
  }
  function toggleDirector(live = true) {
    if (race.mode !== 'garage' || lab || picker?.open || dialog.open || body.classList.contains('painting')) return
    directing = !directing
    studioShadow = undefined
    body.classList.toggle('directing',directing)
    clear()
    orbit.enabled = !directing
    reel = 0
    if (directing) {
      drivingTime = elapsed.value
      if (live && !stepped) sound.preview()
      story = new Race('manual')
      player.repair()
      prepare = !stepped && !capture?.active
      body.classList.toggle('preparing', prepare)
    } else {
      elapsed.value = drivingTime
      weather.update()
      if (oneTake) capture?.stop()
      sound.leave()
      prepare = oneTake = false
      body.classList.remove('preparing')
      optical?.dispose()
      optical = undefined
      player.root.visible = true
      reflections.reset()
      mode('garage')
      view(0,true)
    }
    prev = performance.now()
    dirty = true
  }
  function project(time: number, rehearsal = false) {
    const {shot,gallery} = direct(story, time)
    const stage = gallery ? spaces?.stage ?? yard ?? scene : scene
    const lens = filmCamera
    lens.aspect = canvas.width/canvas.height
    const car = player.root
    if (car.parent !== stage) stage.add(car)
    car.visible = true
    other.root.visible = false
    elapsed.value = time
    weather.update(time)
    lowBeam.value = gallery ? (spaces?.id==='roof'?1:0) : 1
    inCourt.value = stage === yard
    player.pose(story.player,lens,shot.seat !== undefined)
    if (gallery) {
      car.position.set(0,0,0)
      car.rotation.set(0,0,0)
    }
    const focus = frameShot(lens,shot,car,gallery)
    player.lightFacing(lens)
    player.updateLOD(car.position)
    if (gallery) reflections.reset()
    else {
      if (trackId === 'shanghai') updateShanghai(car.position)
      weather.tick(car,story.player.s)
      if (shot.seat === undefined || wet.value) reflections.draw(car,time,updateRoad)
      else reflections.reset()
    }
    if (quality.level !== 'standard') (optical ??= filmLens(renderer)).begin()
    if (shot.seat !== undefined) {
      cabinColor.copy(player.pigment)
      cabin ??= cockpit(scene.environment!, cabinColor, player.chassis, grain)
      car.visible=false
      cabin.draw(renderer,scene,lens,car,story,updateRoad,{fov:shot.angle,pitch:shot.seat})
    } else {
      if (!gallery) updateRoad(lens)
      // Static lighting and a stationary vehicle in Director's garage shots.
      // Changing the lens does not change the shadow map.
      const shadows = renderer.shadowMap.autoUpdate
      if (gallery && studioShadow === stage) renderer.shadowMap.autoUpdate = false
      try {
        renderer.render(stage,lens)
      } finally {
        renderer.shadowMap.autoUpdate = shadows
      }
    }
    studioShadow = gallery ? stage : undefined
    optical?.end(lens,focus,shot.aperture,time)
    if (rehearsal) return
    const scored = !stepped && sound.play(time)
    sound.sound(story.rpm,story.player.v>0,gallery || scored)
    filmed(oneTake ? time : undefined)
  }
  async function exportFilm() {
    if (exporting || capture?.active || stepped || race.mode !== 'garage' || lab || dialog.open ||
        picker?.open || body.classList.contains('painting') || graphicsLost) return
    if (el('locations').getAttribute('aria-busy') === 'true') {
      hint(t('地点加载中，请稍后再导出','Wait for the location to load'))
      return
    }
    if (!directing) toggleDirector(false)
    sound.stopMusic()
    prepare = false
    body.classList.remove('preparing')
    body.classList.add('exporting')
    const task = exporting = new AbortController()
    const { signal } = task
    sound.sound(0,false,true)
    let message = t('已请求下载 · 1080p 24 fps','Download requested · 1080p 24 fps')
    try {
      renderer.setDrawingBufferSize(1920,1080,1)
      await makeFilm(canvas, time => project(time,true), signal, () => bytes('score',signal), carInfo?.id ?? 'club')
    } catch (error) {
      if (!signal.aborted) console.warn('Film export', error)
      message = signal.aborted ? t('已取消导出','Export cancelled') :
        t('导出失败，请用桌面 Chrome 或按 K 实录','Export failed. Use desktop Chrome or press K for live capture.')
    } finally {
      exporting = undefined
      body.classList.remove('exporting')
      toggleDirector()
      resize()
      hint(message)
    }
  }
  if (hasGarage) {
    capture = installCapture(canvas,sound.output,hint)
    directorButton(() => toggleDirector(), () => { mode('garage'); toggleDirector() })
    replayButton()
    filmButton(() => void exportFilm())
    window.addEventListener('apex-cancel-export',()=>exporting?.abort())
    canvas.addEventListener('click',()=>{ if (directing && !stepped && !exporting) toggleDirector() })
    if (params.get('director')==='1' || stepped) toggleDirector(false)
    if (stepped) Object.assign(window,{renderTake: project})
  }
  function frame(now: number) {
    const rawSeconds = (now - prev) * 0.001
    const dt = clamp(rawSeconds, 0, 0.1)
    prev = now
    if (directing) {
      if (document.hidden || graphicsLost || stepped || exporting) return
      if (prepare) {
        if (el('locations').getAttribute('aria-busy') === 'true') return
        // Compile cold cockpit, weather and lighting variants in this same frame.
        // Only the final garage view can reach the compositor or the recorder.
        if (isClassic) project(12.5, true)
        project(15, true)
        project(26.6, true)
        project(0, true)
        renderer.getContext().finish()
        body.classList.remove('preparing')
        prepare = false
        reel = 0
        resolution.reset(false)
        prev = performance.now()
        if (oneTake && !capture?.start()) {
          toggleDirector()
          return
        }
        project(0)
        return
      }
      if (oneTake && !body.classList.contains('capturing')) {
        toggleDirector()
        return
      }
      if (quality.adaptive && resolution.sample(rawSeconds)) resizeBuffer()
      const before = Math.floor(reel * 30)
      reel += Math.max(0, rawSeconds)
      if (reel >= reelLength && oneTake) {
        toggleDirector()
        return
      }
      reel %= reelLength
      if (body.classList.contains('capturing')) {
        const frame = Math.floor(reel * 30)
        if (frame !== before) project(frame / 30)
      } else project(reel)
      return
    }
    if (body.classList.contains('capturing')) dirty = true
    if (lab) {
      if (!document.hidden && !graphicsLost) lab.frame(dt)
      return
    }
    const waiting = race.mode === 'manual' && race.time === 0 && !held.has('gas')
    const blocked =
      picker?.open || dialog.open || pit.open || race.finished || document.hidden || graphicsLost
    const paused = blocked || waiting
    if (!blocked && race.mode !== 'garage') {
      elapsed.value += dt
      if (weather.update() || wet.value) dirty = true
    }
    if (waiting && !blocked) {
      const previous = race.player.steer
      race.steerOnGrid(dt, held)
      if (Math.abs(race.player.steer - previous) > 1e-6) dirty = true
    }
    sound.sound(race.rpm, race.throttle > 0.1, blocked, race.player.scrub, race,
      race.mode === 'manual' && cameraNames[chase] === '车手')
    if (graphicsLost || document.hidden) return
    if (!paused && quality.adaptive && race.mode !== 'garage' && resolution.sample(rawSeconds)) resizeBuffer()
    if (!paused) {
      acc += dt * (race.slow ? 0.25 : 1)
      while (acc >= tick) {
        const last = race.player.steer
        if (race.mode === 'manual') {
          Object.assign(lastPlayer, race.player)
          Object.assign(lastOther, race.other)
        }
        race.advance(tick, held)
        if (Math.abs(race.player.steer - last) > 0.000001) dirty = true
        for (const hit of race.events) {
          const v = hit.on === race.player ? player : other
          v.pose(hit.on, camera)
          const pos = v.dent(hit)
          if (hit.on === race.player || hit.wall) {
            fx.burst(pos, hit.on)
            sound.impact(hit.force)
          }
        }
        if (race.mode !== 'garage') fx.step(tick)
        acc -= tick
      }
    }
    if (orbit.enabled) {
      if (goal) {
        const a = 1 - Math.exp(-dt * 7.7)
        const start = new T.Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
        const end = new T.Spherical().setFromVector3(goal.eye.clone().sub(goal.aim))
        const angle = end.theta - start.theta
        start.theta += Math.atan2(Math.sin(angle), Math.cos(angle)) * a
        start.phi += (end.phi - start.phi) * a
        start.radius += (end.radius - start.radius) * a
        orbit.target.lerp(goal.aim, a)
        camera.position.setFromSpherical(start).add(orbit.target)
        if (camera.position.distanceTo(goal.eye) < 0.002) goal = undefined
        dirty = true
      }
      orbit.update()
      if (camera.position.y < 0.108) {
        camera.position.y = 0.108
        camera.lookAt(orbit.target)
      }
    } else if (!paused) dirty = true
    if (dirty) {
      const drivingMount = race.mode === 'manual' && cameraNames[chase] !== '跟车'
      lowBeam.value = race.mode==='garage' ? (spaces?.id==='roof'?1:0) : wet.value||Number(weather.name()===t('黄昏','Sunset'))
      const rolling = race.mode === 'manual' && race.time > 0
      const driverPose = rolling ? samplePose(lastPlayer, race.player, acc / tick, shownPlayer) : race.player
      player.pose(driverPose, camera, drivingMount)
      const exhibition = orbit.enabled && (spaces?.stage ?? yard)
      inCourt.value = !!exhibition && exhibition === yard
      const stage = exhibition || scene
      if (player.root.parent !== stage) stage.add(player.root)
      if (exhibition) {
        player.root.position.set(0, 0, 0)
        player.root.rotation.set(0, 0, 0)
      }
      if (!orbit.enabled) {
        other.pose(rolling ? samplePose(lastOther, race.other, acc / tick, shownOther) : race.other, camera)
        follow(driverPose)
      }
      const observer =
        race.mode === 'manual' && cameraNames[chase] === '车手' ? player.root.position : camera.position
      if (trackId === 'shanghai' && !exhibition) updateShanghai(observer)
      player.updateLOD(observer)
      other.updateLOD(observer)
      updateHud(race, tr(cameraNames[chase]))
      if (race.mode === 'manual') box?.draw()
      weather.tick(player.root, driverPose.s)
      const driver = race.mode === 'manual' && cameraNames[chase] === '车手'
      // The wheel pitches and rolls with the sprung body, not the road-aligned camera.
      display?.(race, player.chassis, driver && carInfo?.id === 'formula', camera.aspect)
      const seated = driver && carInfo?.id !== 'formula'
      body.classList.toggle('cockpit', driver)
      player.root.visible = !seated
      if (race.mode !== 'garage' && (!seated || wet.value)) reflections.draw(player.root, race.time, updateRoad)
      else reflections.reset()
      if (exhibition) {
        renderer.render(exhibition, camera)
      } else if (seated) {
        cabinColor.copy(player.pigment)
        cabin ??= cockpit(scene.environment!, cabinColor, player.chassis, grain)
        cabin.draw(renderer, scene, camera, player.root, race, updateRoad)
      } else {
        updateRoad(camera)
        renderer.render(scene, camera)
      }
      filmed()
      dirty = false
    }
  }
  frame(prev)
  el('loader').hidden = true
  if (params.get('lab') === 'scan' || params.get('lab') === 'wind') openLab(params.get('lab') === 'scan')
  if (race.mode === 'garage' && !picker?.open && !lab) mixer?.launch(params.get('mix'))
  renderer.setAnimationLoop(frame)
}
start().catch((err: unknown) => {
  el('status').innerText = hasGarage
    ? t('加载未完成，请重试或打开完整离线版。', 'Loading failed. Retry or open the offline garage.')
    : '加载未完成。请在启用图形加速的 Chrome 或 Edge 中打开本地 HTML。'
  if (hasGarage) {
    const retry = document.createElement('button')
    retry.className = 'action'
    retry.textContent = t('重新加载', 'Retry')
    retry.onclick = () => location.reload()
    const reset = document.createElement('a')
    reset.style.color = '#eda966'
    reset.href = 'APEX-Garage.html?car=930&track=shanghai'
    reset.textContent = t('打开离线车库', 'Open offline garage')
    el('loader').append(retry, reset)
  }
  console.error(err)
})
