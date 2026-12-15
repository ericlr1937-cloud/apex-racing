import { t, tr } from './language'
import { raceNumber } from './paint'
import { cached, scanCache, type Progress } from './download'
import { hasGarage, type gt } from './race'
import type { tracks } from './tracks'

export type Model = typeof gt & {
  name: string
  tag: string
  file: string
  size: number
  remote?: string
  digest: string
  colors: number[]
  preview?: string
  author: string
  license: string
  source: string
}
export type Venue = (typeof tracks)[number] & { km: string; line: string; source: string }
type Catalog = {
  cars: Model[]
  tracks: Venue[]
  offline: boolean
  paths: Record<string, string>
  credits: string
  surfaces: string
  candidates: Array<
    Pick<Model, 'name' | 'source' | 'author' | 'license'> & { faces: number; zh: string; en: string }
  >
}
const el = (id: string) => document.getElementById(id)!
const catalog: Catalog | undefined = hasGarage ? JSON.parse(el('catalog').textContent!) : undefined
export const filePaths = catalog?.paths
const args = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
export const replay = hasGarage && ['film25', 'shanghai25'].includes(args.get('replay') ?? '')
function saved(key: string) {
  if (replay && key === 'car') return 'formula'
  if (replay && key === 'track') return 'shanghai'
  if (args.has(key)) return args.get(key)
  try {
    return localStorage.getItem('apex.' + key)
  } catch {
    return null
  }
}
export const initialCar = catalog?.cars.find((c) => c.id === saved('car')) ?? catalog?.cars[0]
export const initialTrack = catalog?.tracks.find((t) => t.id === saved('track')) ?? catalog?.tracks[0]
export const picker = document.getElementById('picker') as HTMLDialogElement | null

function link(text: string, url: string) {
  const a = document.createElement('a')
  a.href = url
  a.textContent = text
  a.target = '_blank'
  a.rel = 'noopener'
  return a
}
function credit(model: Pick<Model, 'name' | 'source' | 'author' | 'license'>) {
  const row = document.createElement('span')
  if (model.license === 'Original') {
    row.textContent = model.name + ' · APEX · ' + t('原创方程式赛车', 'Original formula car')
    return row
  }
  row.append(
    link(model.name, model.source),
    ' · ' + model.author + ' · ',
    ['CC BY', 'CC BY-SA'].includes(model.license)
      ? model.license
      : link(
          model.license,
          /CC0/i.test(model.license)
            ? 'https://creativecommons.org/publicdomain/zero/1.0/'
            : model.license.includes('SA')
              ? 'https://creativecommons.org/licenses/by-sa/' +
                (model.license.includes('3.0') ? '3.0' : '4.0') +
                '/'
              : 'https://creativecommons.org/licenses/by/4.0/'
        )
  )
  return row
}

function svgNode<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
  return node
}

// garage-build samples one lap in driving order, starting at the timing line.
// In SVG coordinates the y-axis points down, so positive signed area is clockwise.
const diagrams = new WeakMap<Venue, { clockwise: boolean; drawing: SVGSVGElement }>()
function diagram(route: Venue) {
  const previous = diagrams.get(route)
  if (previous) return previous
  const points = route.line.split(' ').map((p) => p.split(',').map(Number))
  const area = points.reduce((sum, [x, y], i) => {
    const [a, b] = points[(i + 1) % points.length]
    return sum + x * b - y * a
  }, 0)
  const pose = (i: number) => {
    const [x, y] = points[i]
    const [x0, y0] = points[(i + points.length - 2) % points.length]
    const [x1, y1] = points[i + 2]
    return `translate(${x} ${y}) rotate(${(Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI})`
  }
  const launch = Math.round(points.length * 0.04)
  const drawing = svgNode('svg', { viewBox: '0 0 260 124', 'aria-hidden': 'true' })
  const finish = svgNode('g', { transform: pose(0), stroke: 'none' })
  finish.append(
    svgNode('path', { d: 'M-3.5 -7h7V7h-7Z', fill: 'var(--paper)' }),
    svgNode('path', {
      d: 'M-3 -6h3v3h-3Zm3 3h3v3H0ZM-3 0h3v3h-3Zm3 3h3v3H0Z',
      fill: 'currentColor',
    })
  )
  drawing.append(
    svgNode('polygon', { points: route.line, class: 'trackEdge' }),
    svgNode('polygon', { points: route.line }),
    svgNode('polyline', { points: points.slice(0, launch + 1).join(' '), class: 'launch' }),
    svgNode('path', {
      d: 'M-3.5 -4.2 4.5 0 -3.5 4.2 -2 0Z',
      transform: pose(launch),
      fill: 'var(--rosso)',
      stroke: 'none',
    }),
    finish
  )
  const result = { clockwise: area > 0, drawing }
  diagrams.set(route, result)
  return result
}
function visual(item: Model | Venue, large = false) {
  if (!('line' in item)) {
    const image = new Image()
    if (item.preview) image.src = item.preview
    image.alt = ''
    return image
  }
  if (large) return diagram(item).drawing
  const [cx, cy] = item.line.split(' ', 1)[0].split(',')
  const svg = svgNode('svg', { viewBox: '0 0 260 124', 'aria-hidden': 'true' })
  svg.append(svgNode('polygon', { points: item.line }), svgNode('circle', { cx, cy, r: '5.5' }))
  return svg
}
const mb = (n: number) => (n / 1000000).toFixed(1) + ' MB'
const serial = (n: number) => String(n).padStart(2, '0')
function field(value: string, cls = '') {
  const span = document.createElement('span')
  span.className = cls
  span.textContent = value
  return span
}
type Item = Model | Venue
type Switch = (item: Item, signal: AbortSignal, progress: Progress) => Promise<void>
export function setupGarage(load: Switch, currentPaint: () => number | string, finish: () => string, site: () => string) {
  if (!picker || !catalog || !initialCar || !initialTrack) return
  const { tracks, cars, offline, credits, surfaces, candidates } = catalog
  const list = el('choices')
  const status = el('selection')
  const origin = el('origin') as HTMLAnchorElement
  const source = el('source') as HTMLAnchorElement
  const share = el('copySetup')
  const search = el('filter') as HTMLInputElement
  const shuffle = document.querySelector<HTMLButtonElement>('.shuffle')!
  const sort = el('lengthSort') as HTMLButtonElement
  const previous = el('previousCircuit') as HTMLButtonElement
  const next = el('nextCircuit') as HTMLButtonElement
  let order: 'default' | 'short' | 'long' = 'default'
  const cancel = el('abortDownload')
  const retry = el('retry')
  const line = el('progressLine')
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  const shareable = !offline && location.protocol !== 'file:'
  let car = initialCar,
    venue = initialTrack,
    task: AbortController | undefined,
    maps = false,
    featured: Item = car
  const body = document.body
  const language = picker.querySelector<HTMLButtonElement>('[data-language]')!
  function syncNumber() {
    const number = raceNumber(finish(), car.id === 'formula')
    el('driver27').querySelector('i')!.textContent = number
    const name = car.name.replace(/#\d+$/, '#' + number)
    el('spec').querySelector('strong')!.textContent = name
    document.title = 'APEX — ' + name + ' · ' + tr(venue.name)
  }
  function persist() {
    syncNumber()
    const url = new URL(location.href)
    for (const [key, value] of [
      ['car', car.id],
      ['track', venue.id],
      ['paint', String(currentPaint())],
      ['livery', finish()],
      ['site', site()],
      ['lang', t('zh', 'en')],
    ]) {
      url.searchParams.set(key, value)
      try {
        localStorage.setItem('apex.' + key, value)
      } catch {
        /* private browsing */
      }
    }
    if (!body.classList.contains('run')) {
      url.searchParams.delete('drive')
      url.searchParams.delete('cockpit')
    }
    url.searchParams.delete('menu')
    try {
      history.replaceState(null, '', url)
    } catch {
      /* file URLs may block navigation */
    }
  }
  function display() {
    const heading = document.querySelector<HTMLElement>('#spec strong')!
    syncNumber()
    el('carMake').textContent = tr(car.tag)
    heading.classList.toggle('long', car.name.length > 11)
    el('survey').hidden = venue.id !== 'ims'
    el('series').innerHTML = 'MOTOR<br>CLUB'
    el('venue').textContent = tr(venue.name)
    body.classList.toggle('shanghai', venue.id !== 'oval')
    const attribution = document.querySelector<HTMLElement>('.source')
    if (attribution) attribution.hidden = venue.id === 'quays'
    body.classList.toggle('formula', car.id === 'formula')
    el('driver91').querySelector('span')!.textContent = car.name.replace(/\s*#\d+$/, '')
    el('attribution').replaceChildren(credit(car), t('。', '. '))
    if (venue.source)
      el('attribution').append(link(tr(venue.name) + t('路线', ' layout'), venue.source), t('。', '. '))
    if (venue.id === 'ims')
      el('attribution').append(link('USGS 3DEP · Marion 2016', 'https://registry.opendata.aws/usgs-lidar/'))
    document.querySelectorAll<HTMLButtonElement>('.swatches button').forEach((b, i) => {
      const hex = '#' + car.colors[i].toString(16).padStart(6, '0')
      b.style.setProperty('--c', hex)
      b.setAttribute('aria-label', t('车漆 ', 'Paint ') + (i + 1) + ' ' + hex)
    })
    share.textContent = local ? t('复制本机链接', 'Copy local link') : t('复制组合链接', 'Copy setup')
    retry.textContent = t('重试', 'Retry')
    el('sound').setAttribute('aria-label', tr(body.classList.contains('quiet') ? '开启声音' : '关闭声音'))
  }
  function availability(item: Model) {
    return offline ? t('已内置', 'Included') : cached(item) ? t('已缓存', 'Cached') : mb(item.size)
  }
  function badge(item: Item) {
    const state = field('', 'availability')
    if (item === car || item === venue) {
      state.textContent = t('当前', 'Active')
    } else if ('line' in item) {
      state.textContent = item.km + ' km'
    } else {
      state.textContent = availability(item)
      if (!offline && !cached(item)) {
        state.classList.add('downloadable')
        state.setAttribute('aria-label', t('下载 ', 'Download ') + mb(item.size))
      }
    }
    return state
  }
  function focusItem(item: Item) {
    featured = item
    const route = 'line' in item
    const current = item === car || item === venue
    list.querySelectorAll('button').forEach((b) => b.classList.toggle('highlight', item.id === b.dataset.id))
    const direction = route
      ? diagram(item).clockwise
        ? t('顺时针', 'Clockwise')
        : t('逆时针', 'Counterclockwise')
      : ''
    const maker = el('maker')
    maker.textContent = tr(route ? item.country : item.tag)
    if (route) maker.append(field(' · ' + item.km + ' km · ' + direction, 'compactStats'))
    el('vehicleName').textContent = tr(item.name)
    el('vehicleName').classList.toggle('wide', tr(item.name).length > 13)
    el('photo').replaceChildren(visual(item, true))
    const data = route
      ? [
          [t('单圈长度', 'Lap length'), item.km + ' km'],
          [t('行驶方向', 'Direction'), direction],
          [t('赛道特征', 'Layout'), tr(item.theme)],
        ]
      : [
          [t('车长', 'Length'), Math.round(item.halfLength * 2000) + ' mm'],
          [t('轴距', 'Wheelbase'), Math.round((item.frontAxle + item.rearAxle) * 1000) + ' mm'],
          [t('模型大小', 'Model size'), mb(item.size)],
        ]
    el('metrics').replaceChildren(
      ...data.map(([key, value]) => {
        const unit = field('')
        unit.append(field(key, 'metricKey'), field(value, 'metricValue'))
        return unit
      })
    )
    source.hidden = !item.source
    if (item.source) source.href = item.source
    source.textContent = route ? t('路线来源 ↗', 'Layout ↗') : t('模型出处 ↗', 'Credit ↗')
    origin.hidden = route ? !item.source : !item.remote
    if (!origin.hidden) origin.href = route ? 'https://www.openstreetmap.org/copyright' : item.remote!
    origin.textContent = route ? '© OpenStreetMap' : t('原始文件 ↗', 'GLB ↗')
    status.textContent = current
      ? car.name + '   /   ' + tr(venue.name)
      : tr(item.name) +
        '   /   ' +
        (route
          ? t('切换赛道', 'Select circuit')
          : offline || cached(item)
            ? t('可直接使用', 'Ready')
            : t('点击下载 ', 'Click to download ') + mb(item.size))
  }
  function stop() {
    task?.abort()
    task = undefined
    list.removeAttribute('aria-busy')
    list.querySelector('.busy')?.classList.remove('busy')
    cancel.hidden = line.hidden = retry.hidden = true
    share.hidden = !shareable
    language.disabled = search.disabled = sort.disabled = false
    previous.disabled = next.disabled = list.childElementCount < 2
    shuffle.disabled = false
  }
  async function pick(item: Item, btn: HTMLButtonElement) {
    stop()
    if (item === car || item === venue) return picker!.close()
    focusItem(item)
    const controller = (task = new AbortController())
    list.setAttribute('aria-busy', 'true')
    btn.classList.add('busy')
    language.disabled = search.disabled = shuffle.disabled = sort.disabled = true
    previous.disabled = next.disabled = true
    share.hidden = source.hidden = origin.hidden = true
    cancel.hidden = false
    status.textContent = t('正在加载 ', 'Loading ') + tr(item.name)
    const report: Progress = (phase, n) => {
      if (controller.signal.aborted || !('size' in item)) return
      if (n === 0) btn.querySelector('.availability')?.replaceWith(badge(item))
      const percent = Math.min(100, Math.floor((n / item.size) * 100))
      line.hidden = false
      line.firstElementChild!.setAttribute('style', 'width:' + percent + '%')
      const text =
        phase === 'decode'
          ? t('组装模型', 'Preparing model')
          : phase === 'cache'
            ? t('读取缓存', 'From cache')
            : (phase === 'mirror' ? t('备用下载', 'Mirror') : t('下载中', 'Downloading')) +
              '  ' +
              percent +
              '%  ·  ' +
              mb(n) +
              ' / ' +
              mb(item.size)
      status.textContent = item.name + '   /   ' + text
    }
    try {
      await load(item, controller.signal, report)
      if (controller.signal.aborted) return
      if ('line' in item) venue = item
      else car = item
      display()
      persist()
      stop()
      picker!.close()
    } catch (error) {
      if (controller.signal.aborted) return
      console.warn('Selection failed', error)
      stop()
      focusItem(item)
      status.textContent = tr(item.name) + t(' 加载失败，原配置已保留。', ' failed to load. Setup unchanged.')
      retry.hidden = false
      retry.onclick = () => void pick(item, btn)
    }
  }
  function populate() {
    let items: Item[] = maps ? tracks : cars
    const current = maps ? venue : car
    const query = search.value.trim().toLowerCase()
    if (maps) {
      sort.dataset.order = order
      sort.querySelector('span')!.textContent =
        order === 'default'
          ? t('按长度', 'Length')
          : order === 'short'
            ? t('短到长', 'Shortest')
            : t('长到短', 'Longest')
      sort.title =
        order === 'default'
          ? t('短到长', 'Shortest first')
          : order === 'short'
            ? t('长到短', 'Longest first')
            : t('恢复默认顺序', 'Default order')
      if (order !== 'default') {
        const sign = order === 'short' ? 1 : -1
        items = [...tracks].sort((a, b) => (Number(a.km) - Number(b.km)) * sign)
      }
    }
    const filtered = items.filter((i) => {
      const terms = 'line' in i ? [i.country, tr(i.country), i.theme, tr(i.theme)] : [tr(i.tag), i.author]
      return [i.name, tr(i.name), i.id, ...terms].join(' ').toLowerCase().includes(query)
    })
    previous.disabled = next.disabled = filtered.length < 2
    const browse = (delta: number) => {
      if (task || !maps || !filtered.length) return
      const index = (filtered.indexOf(featured) + delta + filtered.length) % filtered.length
      retry.hidden = true
      focusItem(filtered[index])
      list.children[index].scrollIntoView({ block: 'nearest' })
    }
    previous.onclick = () => browse(-1)
    next.onclick = () => browse(1)
    list.replaceChildren(
      ...filtered.map((item) => {
        const btn = document.createElement('button')
        btn.dataset.id = item.id
        btn.className = 'choice'
        btn.setAttribute('aria-pressed', String(item === current))
        const details = field('', 'details')
        details.append(
          field(tr('line' in item ? item.country : item.tag), 'choiceMeta'),
          field(tr(item.name), 'title')
        )
        btn.append(visual(item), details, badge(item))
        btn.onclick = () => void pick(item, btn)
        const preview = () => {
          if (task || featured === item) return
          retry.hidden = true
          focusItem(item)
        }
        btn.onpointerenter = (e) => {
          if (e.pointerType === 'mouse') preview()
        }
        btn.onfocus = preview
        return btn
      })
    )
    retry.hidden = true
    if (!filtered.length) {
      list.append(field(t('没有匹配项', 'No results'), 'empty'))
      el('feature').style.visibility = 'hidden'
      source.hidden = origin.hidden = true
      status.textContent = t('请换个关键词', 'Try another search')
      return
    }
    el('feature').style.visibility = ''
    const showCurrent = (!maps || (order === 'default' && !query)) && filtered.includes(current)
    focusItem(showCurrent ? current : filtered[0])
    list.scrollTop = 0
    if (showCurrent) list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }
  function show(routes: boolean) {
    stop()
    maps = routes
    el('carsTab').setAttribute('aria-pressed', String(!maps))
    el('tracksTab').setAttribute('aria-pressed', String(maps))
    picker!.classList.toggle('maps', maps)
    shuffle.hidden = maps
    sort.hidden = !maps
    previous.setAttribute('aria-label', t('预览上一条赛道', 'Preview previous circuit'))
    next.setAttribute('aria-label', t('预览下一条赛道', 'Preview next circuit'))
    if (!picker!.open) order = 'default'
    search.value = ''
    search.placeholder = maps
      ? t('搜索赛道或国家', 'Circuit or country')
      : t('搜索品牌或车型', 'Make or model')
    search.setAttribute('aria-label', search.placeholder)
    if (!picker!.open) picker!.showModal()
    populate()
  }
  sort.onclick = () => {
    order = order === 'default' ? 'short' : order === 'short' ? 'long' : 'default'
    populate()
  }
  search.oninput = populate
  search.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'Enter') list.querySelector('button')?.click()
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      list.querySelector('button')?.focus()
    }
  }
  list.onkeydown = (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const row = e.target as HTMLElement
    const adjacent = (
      e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling
    ) as HTMLElement | null
    adjacent?.focus()
  }
  cancel.onclick = () => {
    stop()
    populate()
  }
  shuffle.onclick = () => {
    const options = cars.filter((m) => m !== car)
    if (search.value) {
      search.value = ''
      populate()
    }
    const random = options[Math.floor(Math.random() * options.length)]
    list.querySelector<HTMLButtonElement>('[data-id="' + random.id + '"]')!.click()
  }
  function appendSources(notes: HTMLElement, credits: string) {
    let start = 0
    for (const m of credits.matchAll(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g)) {
      notes.append(credits.slice(start, m.index), link(m[1], m[2]))
      start = m.index! + m[0].length
    }
    notes.append(credits.slice(start))
  }
  function attribution() {
    const notes = el('modelCredits')
    notes.replaceChildren(...cars.flatMap((m) => [credit(m), '\n']), '\n')
    appendSources(notes, credits)
    const materials = el('materialCredits')
    materials.replaceChildren()
    appendSources(materials, surfaces)
    const shortlist = el('candidateCredits')
    shortlist.replaceChildren(
      t(
        '以下为作者发布页与平台数据。未下载试装。',
        'Source pages and platform data only. These models have not been tested in the garage.'
      ),
      '\n\n'
    )
    for (const model of candidates) {
      shortlist.append(
        credit(model),
        ' · ' + model.faces.toLocaleString('en-US') + t(' 三角面', ' triangles') + '\n',
        t(model.zh, model.en),
        '\n\n'
      )
    }
    shortlist.append(
      t('仅作造型参考 · ', 'Styling reference only · '),
      link('Porsche P900 EVO Mansory', 'https://sketchfab.com/3d-models/porsche-p900-evo-mansory-f50a2ebdccad40eb8d33319ced91fe43'),
      ' · VTX · ', link('CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/'),
      t('。未开放下载，没有使用模型文件。', '. Downloads disabled. No model file used.')
    )
  }
  attribution()
  el('carsTab').querySelector('small')!.textContent = serial(cars.length)
  el('tracksTab').querySelector('small')!.textContent = serial(tracks.length)
  el('carsTab').onclick = el('garage').onclick = () => show(false)
  el('tracksTab').onclick = el('tour').onclick = () => show(true)
  el('dismiss').onclick = () => {
    stop()
    picker.close()
  }
  picker.oncancel = stop
  picker.onclose = () => {
    if (!picker.open) stop()
  }
  share.onclick = async () => {
    persist()
    try {
      await navigator.clipboard.writeText(location.href)
      status.textContent = local
        ? t(
            '已复制本机链接。分享给同学请用离线版。',
            'Local link copied. Share the offline file with classmates.'
          )
        : t('已复制组合链接', 'Setup link copied')
    } catch {
      status.textContent = t('可直接复制地址栏中的组合链接。', 'Copy the link from the address bar.')
    }
  }
  window.addEventListener('apex-language', () => {
    attribution()
    display()
    persist()
    if (picker.open) show(maps)
  })
  if (!offline)
    void scanCache().then(() => {
      if (picker.open && !maps && !task)
        for (const c of cars)
          list.querySelector('[data-id="' + c.id + '"] .availability')?.replaceWith(badge(c))
    })
  display()
  if (!args.has('drive') && !args.has('cockpit')) {
    persist()
    if (args.get('menu') === 'cars' || args.get('menu') === 'tracks') show(args.get('menu') === 'tracks')
  }
  return persist
}
