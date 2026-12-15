import * as T from 'three'
import { t } from './language'
import { car, clamp, course, finish } from './race'
import { setRoadPose } from './pose'
import { installCapture } from './capture'
import { makeFilm } from './export'
import { pixelRatio, quality, Resolution } from './quality'
import { filmLens } from './lens'
import { elapsed } from './weather'
import { updateShanghai, illuminateGrid } from './shanghai'
import { buildGrid, stripeOf, teamOf } from './replay-cars'
import { pitReflections } from './grid-materials'
import { field, sample, leaderLap, leaderStarts, endTime, passingLines, results } from './replay-timing'
import { montage, liveView, frameView, gridStart, firstLight, stripe } from './replay-shots'
import { reelLength } from './director'
import type { CarSound } from './grid-audio'
import { RaceClock } from './replay-clock'
import { roadDistance } from './replay-path'
import { point, stamp } from './track'

const el = (id: string) => document.getElementById(id)!
const flag = '<i class="gpFlag" aria-hidden="true"></i>'
export function replayButton() {
  const button = document.createElement('button')
  button.id = 'gpLink'
  button.innerHTML = flag + '<span></span><b>▶</b>'
  const label = () => {
    button.querySelector('span')!.textContent = t('上海站 · 赛事短片', 'SHANGHAI · RACE FILM')
  }
  label()
  window.addEventListener('apex-language', label)
  button.onclick = () => {
    const url = new URL(location.href)
    url.searchParams.set('replay', 'film25')
    location.assign(url.href)
  }
  document.querySelector('.brand')!.after(button)
}

function clock(ms: number) {
  const part = (x: number) => String(Math.floor(x) % 60).padStart(2, '0')
  return (
    (ms < 0 ? '−' : '') +
    (Math.abs(ms) >= 3600000 ? Math.floor(ms / 3600000) + ':' : '') +
    part(Math.abs(ms) / 60000) +
    ':' +
    part(Math.abs(ms) / 1000)
  )
}
// A timing ribbon on the physical pit wall. Show the winner only after the
// recorded result, including when seeking backwards or watching another car.
function finishBoard(scene: T.Scene) {
  const winner = results.find(c => c.position === 1)!
  const map = stamp(3072,128, g => {
    g.fillStyle = '#11141a'
    g.fillRect(0,0,3072,128)
    g.translate(768,0)
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 25; i++) {
        g.globalAlpha = Math.min(1, (i+1)/16)
        g.fillStyle = (i+j)%2 ? '#171920' : '#dad6c9'
        g.fillRect(32*i,32*j,32,32)
      }
    }
    g.globalAlpha = 1
    g.fillStyle = '#ff7c12'
    g.fillRect(800,0,252,128)
    g.textAlign = 'center'
    g.font = 'italic 900 112px "Arial Black",Arial'
    g.fillStyle = '#111318'
    g.fillText('P1', 916,105)
    g.fillStyle = '#faf6df'
    g.fillText(String(winner.number), 1290,106)
    const sweep = g.createLinearGradient(1472,0,2860,0)
    sweep.addColorStop(0,'#ec7215')
    sweep.addColorStop(.95,'#914c2200')
    g.fillStyle = sweep
    g.fillRect(1472,59,1390,8)
    g.fillStyle = '#08080c38'
    for (let j = 0; j < 128; j += 4) g.fillRect(-768,j,3072,1)
  })
  map.wrapS = T.RepeatWrapping
  const material = new T.MeshBasicMaterial({ map, side: T.DoubleSide })
  const geometry = new T.PlaneGeometry(72,1,72,1)
  const pos = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const s = finish + 144 - 72*uv.getX(i)
    const p = point(s, course(s).rightWall - .065, .025 + 1.05*uv.getY(i))
    pos.setXYZ(i,p.x,p.y,p.z)
    uv.setX(i,3*uv.getX(i))
  }
  const board = new T.Mesh(geometry,material)
  board.visible = false
  scene.add(board)
  return (time: number) => { board.visible = time >= winner.end }
}

type AudioRig = {
  output: () => MediaStream | undefined
  grid: (time: number, cars: readonly CarSound[], trackside: number) => void
  toggle: () => void
  preview: () => void
  play: (time: number) => boolean
  stopMusic: () => void
}
export function startReplay(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  template: T.Group,
  distanceGrid: Uint8Array,
  tick: (root: T.Object3D, s: number) => void,
  updateRoad: (camera: T.PerspectiveCamera) => void,
  audio: AudioRig,
  compact: boolean,
  score: (signal: AbortSignal) => Promise<Uint8Array>,
  portrait?: T.Group,
) {
  const canvas = renderer.domElement,
    body = document.body
  body.classList.add('replaying')
  const params = new URL(location.href).searchParams
  const pace = new RaceClock()
  const onboard = params.get('camera') === 'onboard' && params.get('replay') === 'shanghai25' &&
    params.get('launch') !== '1'
  const lapIndex = Number(params.get('lap')) - 1
  let film = params.get('replay') === 'film25',
    staged = !film && params.get('launch') === '1',
    paused = staged,
    clean = false,
    mode = onboard ? 2 : 0,
    speed = 1
  let playhead = film ? 0 : onboard && Number.isInteger(lapIndex) ? leaderStarts[lapIndex] ?? gridStart : gridStart,
    selected = field[0],
    previous = 0,
    dirty = true
  let idle = 0,
    messageTimer = 0
  let exporting: AbortController | undefined
  const length = reelLength * 1000
  document.title = t('APEX  /  上海站 · 2025', 'APEX  /  Shanghai · 2025')
  document.documentElement.lang = t('zh-CN', 'en')
  canvas.setAttribute('aria-label', document.title)
  const panel = document.createElement('div')
  panel.id = 'gpPanel'
  const mark = document.querySelector('.brand .clubMark')!.outerHTML
  const options = leaderStarts
    .map((_, i) => '<option value="' + i + '">' + t('第 ' + (i + 1) + ' 圈', 'Lap ' + (i + 1)) + '</option>')
    .join('')
  panel.innerHTML = `
    <div id="gpTop">${mark}<strong>SHANGHAI <em>25</em></strong></div>
    <div id="gpModes"><button id="gpFilm">${t('赛事短片', 'Film')} · 48 s</button><button id="gpRace">${t('完整赛程', 'Full race')}</button>
      <button id="gpBack" title="Esc">↩　${t('车库', 'Garage')}</button></div>
    <aside id="gpBoard">
      <div id="gpSession">${flag}<b></b></div>
      <div id="gpRows"></div>
    </aside>
    <div id="gpTelemetry"><small></small><strong></strong><span></span></div>
    <div id="gpControls">
      <div id="gpRail">
        <button id="gpPlay" aria-keyshortcuts="Space"></button>
        <button id="gpReset" title="${t('重新播放', 'Restart')}">↺</button>
        <time id="gpNow"></time>
        <input type="range" step="1" id="gpSeek" aria-label="${t('播放进度', 'Timeline')}"/>
        <time id="gpEnd"></time>
        <select id="gpLap" aria-label="${t('跳转到圈', 'Jump to lap')}">${options}<option value="56">${t('最终成绩', 'Results')}</option></select>
        <button id="gpRate">1×</button>
        <button id="gpCam" aria-keyshortcuts="C"></button>
        <button id="gpAudio" aria-keyshortcuts="M" title="Brazil 2007 · rfhache · Freesound 60051 + 44289 · CC BY 4.0 · APEX mix"></button>
        <button id="gpExport" title="1080p / 24 fps · Shift J">${t('导出短片', 'Export film')}</button>
        <button id="gpHide" title="${t('点击画面恢复', 'Tap the picture to restore')}" aria-keyshortcuts="H">${t('净屏', 'Hide')} H</button>
      </div>
    </div>
    <div id="gpLights" hidden aria-hidden="true">${'<i></i>'.repeat(5)}</div>
    <button type="button" id="gpLaunch" hidden>
      <svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M2 7v6m5-9v12M12 1v18m5-15v12m5-9v6"/></svg>
      ${t('有声发车', 'Start with sound')}
    </button>
    <div id="gpNotice" role="status" hidden></div>`
  body.append(panel)
  const launch = el('gpLaunch'),
    lamps = el('gpLights')
  const bulbs = Array.from(lamps.children)
  const seek = el('gpSeek') as HTMLInputElement,
    laps = el('gpLap') as HTMLSelectElement
  function hint(text: string) {
    const box = el('gpNotice')
    box.hidden = false
    box.textContent = text
    clearTimeout(messageTimer)
    messageTimer = window.setTimeout(() => (box.hidden = true), 2300)
  }
  const recorder = installCapture(canvas, audio.output, hint)
  el('gpHide').before(el('clipCapture'))
  const rows = field.map((c) => {
    const row = document.createElement('button')
    const team = teamOf(c.number)
    row.style.setProperty('--stripe', stripeOf(c.number))
    row.dataset.car = String(c.number)
    row.innerHTML = '<b></b><i>' + c.number + '</i><span>' + t(team.cn, team.name) + '</span><small></small>'
    row.onclick = () => {
      if (playhead >= endTime || (playhead >= c.end && c.position === 0)) jump(c.end - 7000)
      else if (playhead > c.end + 6500) jump(c.end - 7500)
      selected = c
      dirty = true
    }
    el('gpRows').append(row)
    return row
  })
  const carsRoot = new T.Group()
  scene.add(carsRoot)
  setRoadPose(carsRoot, car(finish - 39, 0, 0))
  tick(carsRoot, finish - 39)
  updateShanghai(carsRoot.position)
  const probe = pitReflections(renderer, scene, compact)
  carsRoot.position.set(0, 0, 0)
  carsRoot.quaternion.identity()
  const { grid, submit } = buildGrid(carsRoot, template, distanceGrid, compact, probe, portrait),
    lines = passingLines(),
    result = finishBoard(scene)
  const voices = grid.map(() => ({ speed: 0, pan: 0, distance: 0, radial: 0, active: false }))
  const ear = new T.Vector3(),
    offset = new T.Vector3(),
    velocityDelta = new T.Vector3(),
    listener = new T.Vector3()
  function mix(time: number, focus: (typeof grid)[number], view: ReturnType<typeof liveView>) {
    ear.set(1, 0, 0).applyQuaternion(camera.quaternion)
    listener.set(0, 0, -voices[focus.c.grid].speed).applyQuaternion(focus.root.quaternion)
    if (view.trackside) listener.set(0, 0, 0)
    for (const rig of grid) {
      const v = voices[rig.c.grid]
      if (!v.active) continue
      offset.subVectors(rig.root.position, camera.position)
      v.distance = offset.length()
      offset.multiplyScalar(1 / Math.max(2, v.distance))
      v.pan = offset.dot(ear)
      v.radial = velocityDelta
        .set(0, 0, -v.speed)
        .applyQuaternion(rig.root.quaternion)
        .sub(listener)
        .dot(offset)
    }
    audio.grid(time, voices, speed !== 1 ? 0 : view.onboard ? 0.29 : 1)
  }
  const resolution = new Resolution()
  function resize() {
    if (exporting) return
    renderer.setDrawingBufferSize(
      innerWidth,
      innerHeight,
      pixelRatio(innerWidth, innerHeight, devicePixelRatio, compact, resolution.scale),
    )
    camera.aspect = innerWidth / innerHeight
    dirty = true
  }
  window.addEventListener('resize', resize)
  resize()
  const lens = quality.level !== 'standard' && !compact ? filmLens(renderer) : undefined
  const cameraNames = t('导播/跟车/车载/车头/俯瞰', 'Auto/Chase/Onboard/Front/High').split('/')
  function text(node: Element, value: string) {
    if (node.textContent !== value) node.textContent = value
  }
  function label() {
    launch.hidden = !staged
    const playing = paused ? t('播放', 'Play') : t('暂停', 'Pause')
    const play = el('gpPlay')
    play.textContent = paused ? '▶' : 'Ⅱ'
    play.setAttribute('aria-label', playing)
    play.title = playing + '  Space'
    el('gpCam').textContent = cameraNames[mode] + '  C'
    el('gpAudio').textContent =
      (body.classList.contains('quiet') ? t('开启声音', 'Unmute') : t('静音', 'Mute')) + '  M'
    el('gpRate').textContent = speed + '×'
    panel.classList.toggle('film', film)
    el('gpFilm').setAttribute('aria-pressed', String(film))
    el('gpRace').setAttribute('aria-pressed', String(!film))
    seek.min = String(film ? 0 : gridStart)
    seek.max = String(film ? length : endTime)
    el('gpEnd').textContent = clock(Number(seek.max))
    dirty = true
  }
  function reveal() {
    panel.classList.remove('idle')
    clearTimeout(idle)
    if (film && !paused)
      idle = window.setTimeout(() => {
        if (!panel.matches(':hover') && !paused && film) panel.classList.add('idle')
      }, 3400)
  }
  function jump(ms: number) {
    staged = false
    pace.reset()
    audio.stopMusic()
    playhead = clamp(ms, Number(seek.min), Number(seek.max))
    if (playhead === Number(seek.max)) paused = true
    previous = 0
    label()
    reveal()
  }
  function change(toFilm: boolean) {
    film = toFilm
    paused = false
    speed = 1
    mode = 0
    selected = field[0]
    const url = new URL(location.href)
    url.searchParams.set('replay', film ? 'film25' : 'shanghai25')
    url.searchParams.delete('camera')
    url.searchParams.delete('lap')
    try {
      history.replaceState(history.state, '', url)
    } catch {
      /* file URL */
    }
    label()
    jump(film ? 0 : gridStart)
    if (film && !body.classList.contains('quiet')) audio.preview()
  }
  function back() {
    if (recorder.active) {
      recorder.stop()
      return
    }
    const url = new URL(location.href)
    url.searchParams.delete('replay')
    location.assign(url.href)
  }
  function toggle() {
    staged = false
    previous = 0
    pace.reset()
    paused = !paused
    if (!paused && playhead >= Number(seek.max)) jump(Number(seek.min))
    if (paused) audio.stopMusic()
    label()
    reveal()
  }
  function toggleClean() {
    if (exporting) return
    clean = !clean
    panel.hidden = clean
    body.classList.toggle('clean', clean)
    if (!clean) reveal()
  }
  function sound() {
    if (staged) return launchGrid()
    audio.toggle()
    if (film && !body.classList.contains('quiet')) audio.preview()
    label()
  }
  function launchGrid() {
    if (body.classList.contains('quiet')) audio.toggle()
    paused = false
    speed = 1
    jump(gridStart)
  }
  launch.onclick = launchGrid
  function cam() {
    if (film) return
    mode = (mode + 1) % cameraNames.length
    label()
  }
  el('gpBack').onclick = back
  el('gpFilm').onclick = () => change(true)
  el('gpRace').onclick = () => change(false)
  el('gpPlay').onclick = toggle
  el('gpReset').onclick = () => {
    paused = false
    jump(Number(seek.min))
  }
  el('gpHide').onclick = toggleClean
  el('gpCam').onclick = cam
  el('gpRate').onclick = () => {
    pace.reset()
    speed = speed === 64 ? 1 : speed * 4
    label()
  }
  el('gpAudio').onclick = sound
  async function exportReplay() {
    if (!film || recorder.active || exporting) return
    const restore = playhead
    const task = (exporting = new AbortController())
    body.classList.add('exporting')
    audio.stopMusic()
    try {
      renderer.setDrawingBufferSize(1920, 1080, 1)
      camera.aspect = 16 / 9
      await makeFilm(
        canvas,
        (t) => {
          playhead = t * 1000
          draw()
        },
        task.signal,
        () => score(task.signal),
        'Shanghai',
        stripe,
      )
      hint(t('已导出 · 1080p 24 fps', 'Exported · 1080p 24 fps'))
    } catch (error) {
      if (!task.signal.aborted) {
        console.warn('Race film export', error)
        hint(t('导出失败，可以按 K 实时录制', 'Export failed. Press K to record live.'))
      }
    } finally {
      exporting = undefined
      body.classList.remove('exporting')
      resize()
      jump(restore)
    }
  }
  el('gpExport').onclick = () => void exportReplay()
  addEventListener('apex-cancel-export', () => exporting?.abort())
  seek.oninput = () => jump(Number(seek.value))
  seek.onchange = () => seek.blur()
  laps.onchange = () => {
    const i = Number(laps.value)
    paused = i === 56
    jump(leaderStarts[i] ?? endTime)
    laps.blur()
  }
  document.addEventListener('pointermove', reveal)
  canvas.onclick = () => {
    if (clean) toggleClean()
    else if (panel.classList.contains('idle')) reveal()
    else toggleClean()
  }
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing) return
    if (exporting) {
      if (e.code === 'Escape') exporting.abort()
      return
    }
    if (e.code === 'KeyJ' && e.shiftKey) {
      void exportReplay()
      return
    }
    if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
    const action: Record<string, () => void> = {
      Escape: clean ? toggleClean : back,
      KeyH: toggleClean,
      KeyC: cam,
      KeyM: sound,
      Space: toggle,
      ArrowLeft: () => jump(playhead - (film ? 2000 : 10000)),
      ArrowRight: () => jump(playhead + (film ? 2000 : 10000)),
    }
    if (action[e.code]) {
      e.preventDefault()
      action[e.code]()
    }
  })
  document.addEventListener('visibilitychange', () => {
    previous = 0
    pace.reset()
    if (document.hidden) {
      audio.stopMusic()
    }
    dirty = true
  })
  label()
  const session = el('gpSession').querySelector('b')!,
    detail = el('gpTelemetry')
  const teamName = detail.querySelector('small')!,
    velocity = detail.querySelector('strong')!,
    status = detail.querySelector('span')!
  let nextHUD = -Infinity
  let parkedShadow = ''
  function draw(warmPortrait = false) {
    // Freeze a finish-line portrait for the classification. Keep the results
    // clock separate from the camera so the last finisher isn't captioned P1.
    const final = !film && playhead >= endTime
    const cut = warmPortrait ? montage(45.2) : film ? montage(playhead / 1000) : final ? montage(46.4) : undefined
    const time = cut?.time ?? playhead
    const samples = field.map((c) => sample(c, time))
    const order = [...samples].sort((a, b) => b.rankDistance - a.rankDistance)
    const unavailable = (c: typeof selected) => samples[c.grid].retired || time > c.end + 6500
    if (!cut && unavailable(selected)) selected = order.find((f) => !unavailable(f.c))!.c
    const subject = cut?.car ?? selected
    const focus = grid[subject.grid]
    const target = samples[subject.grid]
    for (const f of samples) {
      const rig = grid[f.c.grid]
      rig.root.visible = !unavailable(f.c)
      const voice = voices[f.c.grid]
      voice.active = rig.root.visible
      if (!rig.root.visible) continue
      const travel = roadDistance(f.travel)
      const back = sample(f.c, time - 155).travel, front = sample(f.c, time + 155).travel
      const a = roadDistance(back), b = roadDistance(front)
      voice.speed = rig.move(travel, lines(f.c, time, travel), f.tyre,
        point(finish + a, lines(f.c, time - 155, a)),
        point(finish + b, lines(f.c, time + 155, b)))
    }
    const { s, d } = focus.state
    const view = cut?.view ?? liveView(mode, time, s, d, voices[subject.grid].speed, subject === field[0])
    const depth = frameView(camera, view, focus.root, s, d)
    submit(camera, focus, exporting ? 1 : resolution.scale, view.portrait)
    illuminateGrid(time < firstLight || time >= 0 ? 0 : 1 + Math.floor((time - firstLight) / 1000))
    result(time)
    elapsed.value = time / 1000
    updateShanghai(camera.position)
    tick(focus.root, s)
    updateRoad(camera)
    // The sun and casters are stationary during the countdown. Camera changes
    // and seeks can replace the nearest meshes, so invalidate on those too.
    const parked = time < 0 ? subject.grid + '-' + mode + '-' + film + '-' + !!view.portrait : ''
    renderer.shadowMap.autoUpdate = !parked || parked !== parkedShadow || dirty
    parkedShadow = parked
    if (cut) lens?.begin()
    renderer.render(scene, camera)
    if (cut) lens?.end(camera, depth, view.iris, playhead / 1000)
    if (warmPortrait || exporting) return
    lamps.hidden = film || staged || view.signal === true || time < firstLight || time >= 550
    if (!lamps.hidden)
      bulbs.forEach((bulb, i) => bulb.classList.toggle('lit', time < 0 && time >= firstLight + i * 1000))
    if (body.classList.contains('capturing')) canvas.dispatchEvent(new CustomEvent('apex-frame'))
    if (paused) audio.stopMusic()
    else if (film) audio.play(playhead / 1000)
    else if (!body.classList.contains('quiet')) mix(time, focus, view)
    // The leaderboard and range input don't need layout work on every WebGL frame.
    if (!dirty && playhead < nextHUD && playhead >= nextHUD - 80 * speed) return
    nextHUD = playhead + 80 * speed
    seek.value = String(playhead)
    seek.style.setProperty(
      '--played',
      ((playhead - Number(seek.min)) / (Number(seek.max) - Number(seek.min))) * 100 + '%',
    )
    text(el('gpNow'), clock(playhead))
    if (!film) {
      const kmh = Math.round((sample(subject, time + 30).travel - sample(subject, time - 30).travel) * 60)
      const lap = leaderLap(time)
      laps.value = String(final ? 56 : lap - 1)
      panel.classList.toggle('classified', final)
      text(
        session,
        final
          ? t('最终成绩', 'Results')
          : time < firstLight
            ? t('发车阵列', 'Starting grid')
            : time < 0
              ? t('发车', 'Grid') + '  ' + Math.ceil(-time / 1000)
              : t('圈数', 'Lap') + '   ' + lap + ' / 56',
      )
      const cars = final ? results.map((c) => samples[c.grid]) : order
      cars.forEach((f, i) => {
        const row = rows[f.c.grid]
        if (row.style.order !== String(i)) row.style.order = String(i)
        const pressed = String(f.c === subject)
        if (row.getAttribute('aria-pressed') !== pressed) row.setAttribute('aria-pressed', pressed)
        text(row.firstElementChild!, f.retired || (final && f.c.position === -1) ? '–' : String(i + 1))
        const finalLabel =
          f.c.position === -1 ? 'DSQ' : f.c.penalty ? '+10 s' : f.c.sectors.length === 55 ? '+1L' : 'FIN'
        text(
          row.lastElementChild!,
          f.retired ? 'DNF' : final ? finalLabel : f.done ? 'FIN' : f.pit > 0.65 ? 'PIT' : f.tyre ? 'H' : 'M',
        )
      })
      detail.style.setProperty('--stripe', stripeOf(subject.number))
      const team = teamOf(subject.number)
      text(teamName, '#' + subject.number + '   ' + t(team.cn, team.name))
      text(velocity, final ? '1:30:55.026' : kmh + '  KM/H')
      text(
        status,
        final
          ? t('冠军  #81　赛后排名', 'Winner  #81  ·  Classified')
          : target.stopped
            ? t('换胎', 'Service')
            : target.pit > 0.5
              ? t('维修通道', 'In pits')
              : t('分段计时重建', 'Sector reconstruction'),
      )
      if (final) text(teamName, t('上海站  2025', 'Shanghai  2025'))
    }
  }
  function frame(now: number) {
    if (document.hidden || exporting) return
    const dt = previous ? Math.max(0, now - previous) : 0
    previous = now
    if (!paused) {
      playhead += (film ? dt : pace.step(dt)) * speed
      if (film && playhead >= length) {
        playhead %= length
        audio.stopMusic()
      }
      if (!film && playhead >= endTime) {
        playhead = endTime
        paused = true
        label()
      }
      if (quality.adaptive && resolution.sample(dt / 1000)) resize()
    } else if (!dirty) return
    draw()
    dirty = false
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    exporting?.abort()
    paused = true
    audio.stopMusic()
    label()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    parkedShadow = ''
    renderer.shadowMap.autoUpdate = true
    carsRoot.visible = false
    probe?.bake()
    carsRoot.visible = true
    resize()
    previous = 0
  })
  // Draw the complete car once behind the loader. compile() misses vertex
  // uploads and the first Metal pipeline creation at the 7 s cut. The real
  // opening frame replaces this one before the canvas is revealed.
  if (portrait) draw(true)
  draw()
  el('loader').hidden = true
  reveal()
  renderer.setAnimationLoop(frame)
}
