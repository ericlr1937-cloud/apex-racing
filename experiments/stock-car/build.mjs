import { build } from 'esbuild'
import { garageBuild } from './garage-build.mjs'
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../output/stock-car')
const bundle = await build({
  entryPoints: [resolve(here, 'main.ts')],
  format: 'iife',
  bundle: true,
  target: 'es2022',
  write: false,
  minify: true,
  legalComments: 'inline',
})
const assets = {
  car: 'assets/XZ-27-web.glb',
  basisJS: '../../node_modules/three/examples/jsm/libs/basis/basis_transcoder.js',
  basisWASM: '../../node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm',
  sky: 'assets/zwartkops_straight_sunset_2k.hdr',
  rival: 'assets/paint-91-web.ktx2',
  road: 'assets/asphalt_track_diff_1k.jpg',
  normal: 'assets/asphalt_track_nor_gl_1k.jpg',
  arm: 'assets/asphalt_track_arm_1k.jpg',
}
let html = await readFile(resolve(here, 'index.html'), 'utf8')
html = html.replace('/* RACE_UI */', await readFile(resolve(here, 'sim.css'), 'utf8'))
const license = await readFile(resolve(root, 'assets/THREE-LICENSE.txt'), 'utf8')
const route = await readFile(resolve(root, 'assets/Shanghai.csv'), 'utf8')
const terms = await Promise.all(
  ['TUM-LGPL-3.0.txt', 'GPL-3.0.txt', 'Meshopt-LICENSE.txt', 'Apache-2.0.txt'].map((name) =>
    readFile(resolve(root, 'assets', name), 'utf8')
  )
)
terms.push('mp4-muxer 5.2.2\n' + await readFile(resolve(here,'vendor/mp4-muxer-LICENSE.txt'),'utf8'))
const classic = {
  classic: 'assets/930-web.glb',
  basisJS: assets.basisJS,
  basisWASM: assets.basisWASM,
  sky: 'assets/spruit_sunrise_2k.hdr',
  road: assets.road,
  normal: assets.normal,
  arm: assets.arm,
  brick: 'assets/brick-Diffuse.ktx2',
  brickNormal: 'assets/brick-nor_gl.ktx2',
  brickArm: 'assets/brick-arm.ktx2',
  stone: 'assets/stone-Diffuse.ktx2',
  stoneNormal: 'assets/stone-nor_gl.ktx2',
  stoneArm: 'assets/stone-arm.ktx2',
  leather: 'assets/leather_red_02_nor_gl_1k.jpg',
}
const showroom = html
  .replace('XZ GT <i>#27</i>', '911 <i>Turbo</i>')
  .replace('>XZ GT</span>', '>930</span>')
  .replace('APEX 27 · 试驾', '1975 Porsche 911 Turbo')
  .replace('XZ GT 27', '911 Turbo')
  .replace('--accent: #ff6738', '--accent: #eda966')
  .replace(
    '</style>',
    '.clean:not(.run) #shade {display:none} #spec strong i{letter-spacing:-.04em} </style>'
  )
  .replace(
    /车模来自 Stunt Rally[\s\S]*?使用 Three.js 渲染。/,
    `<a href="https://sketchfab.com/3d-models/free-1975-porsche-911-930-turbo-8568d9d14a994b9cae59499f0dbed21e" target="_blank" rel="noopener">1975 Porsche 911 (930) Turbo</a> 由 Lionsharp Studios 制作，按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> 授权。调整车漆、玻璃、灯具、轮组和比例，压缩网格与纹理，补建驾驶舱。环境与皮纹来自 Poly Haven（CC0）。 `
  )
async function writeEdition(name, template, files, catalog = '') {
  const scripts = await Promise.all(
    Object.entries(files).map(
      async ([id, name]) =>
        '<script type="application/octet-stream" id="data-' +
        id +
        '">' +
        (await readFile(resolve(root, name))).toString('base64') +
        '</script>'
    )
  )
  const page = template.replace(
    '<!-- BUNDLE -->',
    () =>
      (catalog || '<script type="text/plain" id="shanghai-csv">' + route + '</script>') +
      '<script type="text/plain" id="track-licenses">' +
      'Meshoptimizer (MIT). Basis Universal transcoder, Binomial LLC (Apache 2.0).\n' +
      terms.join('\n') +
      '</script>' +
      scripts.join('\n') +
      '\n<!--\n' +
      license +
      '-->\n<script>' +
      bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') +
      '</script>'
  )
  await writeFile(resolve(root, name), page)
  console.log(name, (Buffer.byteLength(page) / 1048576).toFixed(1), 'MiB')
}
if (!process.argv.includes('--draft') && !process.argv.includes('--garage')) {
  if (!process.argv.includes('--classic')) await writeEdition('APEX-27.html', html, assets)
  await writeEdition('APEX-930.html', showroom, classic)
}
const font = await readFile(resolve(root, 'assets/downloads/BarlowCondensed-Bold.ttf'))
terms.push(
  await readFile(resolve(root, 'assets/downloads/OFL.txt'), 'utf8'),
  'Draco decoder © Google, Apache License 2.0'
)
// One self-contained wordmark for the showroom, picker and pit menu.
const mark = `<svg class="clubMark" role="img" aria-label="APEX" viewBox="-52 -2 278 47">
  <path fill="#ff3a22" d="M-51 0H6L-3 10H-39ZM-40 14H-6L-15 24H-30ZM-28 28H-17L-22 35Z"/>
  <path fill="#ff3a22" d="M-7 40H120L102 44H-11ZM134 40H155L151 44H116Z"/>
  <g transform="translate(13 0) skewX(-20)" fill-rule="evenodd">
    <path d="M-10 36 13 5Q17 0 24 0H40L50 36H34L32 30H13L9 36ZM19 21H30L27 9Z"/>
    <path d="M53 36V0H92Q104 0 104 12V14Q104 26 91 26H68V36ZM68 10V17H85Q89 17 89 13.5T85 10Z"/>
    <path d="M153 0V10H122V14H150V22H122V26H153V36H107V0Z"/>
    <path d="M154 0H173L182 11L192 0H210L192 18L209 36H190L181 25L171 36H153L171 18Z"/>
    <path fill="#ff3a22" d="M181 25L171 36H153L171 18Z"/>
  </g></svg>`
// At tab size keep the wing and the first letter, with the same angled baseline.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="11" fill="#111317"/>
  <path fill="#ff3a22" d="M4 12H32L25 20H8ZM9 23H22L15 30H13ZM9 51H56L42 56H5Z"/>
  <path fill="#f9f8f3" fill-rule="evenodd" d="M6 48 35 15Q38 12 42 12H54L58 48H44L43 42H26L21 48ZM33 33H43L42 22Z"/>
</svg>`
const garage = html
  .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,' + encodeURIComponent(icon) + '" />')
  .replace('按 H 隐藏或恢复界面。', '按 H 隐藏或恢复界面。在展车页按 B 切换场景。点「涂装」选图案，再调节主色。按 J 自动运镜，点击画面或按 Esc 退出。按 K 录制，再按 K 保存。车库按 Shift + K 录一轮。录游戏声请先按 M 开启。Shift + J 按固定 24 帧逐帧导出，附《余晖》原声，保持窗口可见，按 Esc 取消。')
  .replace(
    /<svg viewBox="0 0 52 32" aria-hidden="true">[\s\S]*?>APEX<small id="series">/,
    mark + '<small id="series">'
  )
  .replace('<button id="sound"', '<button class="utility garage" data-language>EN</button><button id="sound"')
  .replace('<b id="pitTitle">', '<button data-language>EN</button><b id="pitTitle">')
  .replace('<span>APEX &nbsp; / &nbsp; GT</span>', mark)
  .replace('<span>YOU</span>', '<span>自己</span>')
  .replace('Last lap <b', '上一圈 <b')
  .replace('Best lap <b', '最快圈 <b')
  .replace('<strong>XZ GT', '<div id="carMake"></div><strong>XZ GT')
  .replace('APEX — XZ GT 27 · 椭圆试车场', 'APEX · 车库')
  .replace('--accent: #ff6738', '--accent: #eda966')
  .replace(
    '</style>',
    '@font-face{font-family:Pit;src:url(data:font/ttf;base64,' +
      font.toString('base64') +
      ") format('truetype');font-weight:700 1000;font-display:swap}" +
      (await readFile(resolve(here, 'garage.css'), 'utf8')) +
      (await readFile(resolve(here, 'controls.css'), 'utf8')) +
      (await readFile(resolve(here, 'wind.css'), 'utf8')) +
      (await readFile(resolve(here, 'paint.css'), 'utf8')) +
      (await readFile(resolve(here, 'racing.css'), 'utf8')) +
      (await readFile(resolve(here, 'locations.css'), 'utf8')) +
      (await readFile(resolve(here, 'replay.css'), 'utf8')) +
      '</style>'
  )
  .replace('APEX 27 · 试驾', 'APEX · 车库与赛道')
  .replace(
    '<button id="pitQuality"',
    '<button id="pitWeather" aria-keyshortcuts="B">赛道天气 <span><b id="skyName"></b>　›</span></button><button id="pitQuality"'
  )
  .replace('暂停后点「画质」', '按 B 或在暂停菜单中切换黄昏、晴天、阴天和阵雨。海湾大道在阵雨之后还可选动态天气，每分钟经历一次晴雨变化。暂停后点「画质」')
  .replace(
    '在展车页右上角切换赛道。车手视角用 [ 和 ] 调整视野，Page Up / Down 调整座高。过线开始计时，车自动换挡。',
    '在展车页按 G 选车、T 换赛道、V 进风洞。印第安纳波利斯按 L 看激光扫描。上下拖动挡杆或按 E 升挡、Q 降挡，X 切回自动。过线开始计时。封闭座舱用 [ 和 ] 调整视野，Page Up / Down 调整座高。'
  )
  .replace(
    '上海站会辅助转向和制动，按住 W 就能跑一圈。',
    '十五条赛道有转向和制动辅助，按住 W 就能跑一圈。椭圆试车场需要自己减速入弯。'
  )
  .replace('上海路线取自', '十四条赛道的路线取自')
  .replace(
    /车模来自 Stunt Rally[\s\S]*?使用 Three.js 渲染。/,
    '<span id="attribution"></span> 调整了车漆、灯具、缩放、轮组及压缩格式，补建 930 驾驶舱。环境与材质来自 Poly Haven、ambientCG 和 Robert Ramsay（均为 CC0）。使用 Three.js 渲染。'
  )
  .replace(
    '<button class="action go" id="close">',
    '<details><summary>完整车模署名</summary><div id="modelCredits"></div></details><details><summary>环境、材质与录音来源</summary><div id="materialCredits"></div></details><details><summary>备选车模 · 尚未装车</summary><div id="candidateCredits"></div></details><button class="action go" id="close">'
  )
  .replace(
    '<button id="tour"',
    '<button id="garage" class="action garage"><svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 13 6 10l3-6h14l3 6 3 3v6H3Zm3-3h20M7 14h4m10 0h4M6 19v2m20-2v2"/></svg>车库</button><button id="tour"'
  )
  .replace('上海 · 车手视角', '赛道')
  .replace(
    '<button class="utility garage" data-language>',
    '<button id="aero" class="action garage" aria-keyshortcuts="V"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 8h11c5 0 5-7 0-6a3 3 0 0 0-2 2M1 12h18c5 0 5-7 0-6M4 16h9c5 0 5 7 0 6l-2-1"/></svg>风洞测试</button><button class="utility garage" data-language>'
  )
  .replace(
    '<div class="swatches"',
    '<button id="survey" aria-keyshortcuts="L" hidden>扫描实景</button><div class="swatches"'
  )
  .replace(
    '<div class="telemetry">',
    '<div id="shifter" class="manual-only"><button id="transmission" title="切换手动或自动挡 X" aria-keyshortcuts="X">自动</button><div id="gate"><button title="升挡 E" id="upGear" aria-keyshortcuts="E">+</button><button title="降挡 Q" id="downGear" aria-keyshortcuts="Q">−</button><button id="stick" aria-label="上下拖动换挡" title="上下拖动换挡"><b></b></button></div></div><div class="telemetry">'
  )
  .replace(
    '<!-- BUNDLE -->',
    (await readFile(resolve(here, 'garage.html'), 'utf8')).replace('<!-- APEX MARK -->', mark) +
      '<!-- BUNDLE -->'
  )
const { classic: omitted, ...common } = classic
await copyFile(resolve(here, 'recordings/763932.mp3'), resolve(root, 'assets/grandstand.mp3'))
for (const offline of [false, true]) {
  const draco = '../../node_modules/three/examples/jsm/libs/draco/gltf/'
  const { catalog, embedded } = await garageBuild(
    root,
    {
      ...common,
      grandstand: 'assets/grandstand.mp3',
      score: 'assets/last-light.aac',
      gridStart: 'assets/shanghai-start.mp3',
      gridScore: 'assets/shanghai-racing.aac',
      field: 'assets/formula/F26-field.glb',
      distanceGrid: 'assets/formula/F26-distance.bin',
      portrait: 'assets/formula/MCL39-close.glb',
      pitKit: 'assets/Shanghai-roof.glb',
      gardens: 'assets/Shanghai-park.webp',
      facade: 'assets/facade-021a.jpg',
      zinc: 'assets/zinc-gantry.jpg',
      sunset: 'assets/qwantani_sunset_puresky_1k.hdr',
      overcast: 'assets/kloofendal_overcast_puresky_1k.hdr',
      depot: 'assets/empty_warehouse_01_4k.webp',
      depotLight: 'assets/empty_warehouse_01_1k.hdr',
      roof: 'assets/rooftop_night_4k.webp',
      roofLight: 'assets/rooftop_night_1k.hdr',
      quay: 'assets/docklands_02_4k.webp',
      quayLight: 'assets/docklands_02_1k.hdr',
      surveyIMS: 'assets/routes/ims-2016.bin',
      paving: 'assets/aerial_asphalt_01_diff_2k.jpg',
      concrete: 'assets/precast_concrete_wall_diff_1k.jpg',
      grass: 'assets/grass_ground_diff_1k.jpg',
      tree: 'assets/reggreentreetexture.png',
      rival: assets.rival,
      dracoJS: draco + 'draco_wasm_wrapper.js',
      dracoWASM: draco + 'draco_decoder.wasm',
    },
    offline
  )
  await writeEdition(offline ? 'APEX-Garage.html' : 'APEX.html', garage, embedded, catalog)
}
