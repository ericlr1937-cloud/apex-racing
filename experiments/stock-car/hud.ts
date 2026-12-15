import { t } from './language'
import { course, finish, lap, wrap, hasGarage, isRoadCourse, halfLength, halfWidth, type Race } from './race'

const element = (id: string) => document.getElementById(id)!
const speed = element('speed')
const gear = element('gear')
const rpm = element('rpm')
const camera = element('cameraName')
const mode = element('mode')
const hits = element('hits')
const lapNumber = element('lapNumber')
const lapTime = element('lapTime')
const timing = lapTime.parentElement!
const bestLap = element('bestLap')
const bestRow = bestLap.parentElement!
const lights = Array.from(element('shift').querySelectorAll('i'))
const finishMenu = element('finishMenu')
const throttle = element('throttle')
const braking = element('braking')
const box = element('blackbox')
const boxTitle = element('boxTitle')
const pageKey = element('pageKey')
const rivalRow = element('driver91')
const rank = element('rank')
const pos27 = element('pos27')
const pos91 = element('pos91')
const gap91 = element('gap91')
const lastTime = element('lastLap')
const personalBest = element('personalBest')
const relative = element('relative')
const sheet = element('timesheet')
const delta = element('delta')
const difference = element('difference')
const bar = delta.querySelector('i')!
const spotter = element('spotter')
const target = spotter.querySelector<HTMLSpanElement>('span + span')!
let previousPose = ''
write(element('gap27'), '0.000')
box.setAttribute('aria-keyshortcuts', 'F1 F3')
let page = 'F3'
function pageTitle() {
  const title = page === 'F1' ? 'Lap Timing' : 'Relative'
  write(boxTitle, hasGarage ? t(page === 'F1' ? '圈速' : '相对间隔', title) : title)
}
pageTitle()
window.addEventListener('apex-language', pageTitle)
export function showBox(next: 'F1' | 'F3') {
  box.hidden = next === page && !box.hidden
  page = next
  pageTitle()
  write(pageKey, page)
  sheet.hidden = page !== 'F1'
  relative.hidden = page !== 'F3'
}
box.onclick = () => showBox(page === 'F1' ? 'F3' : 'F1')
const pad = (value: number) => String(value).padStart(2, '0')

function elapsed(seconds: number) {
  const ms = Math.round(seconds * 1000)
  return `${pad(Math.floor(ms / 60000))}:${pad(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, '0')}`
}

function write(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value
}

function hide(node: HTMLElement, value: boolean) {
  if (node.hidden !== value) node.hidden = value
}

// A full segment is 1,000 rpm. Only the leading segment changes during
// steady acceleration. Keep the numerical readout at full precision.
const fills = new Int16Array(lights.length).fill(-1)
let previousRpm = -1
function tachometer(value: number) {
  if (value === previousRpm) return
  previousRpm = value
  write(rpm, String(value))
  for (let i = 0; i < lights.length; i++) {
    const fill = Math.min(100, Math.max(0, Math.round(value / 10) - i * 100))
    if (fills[i] === fill) continue
    if (fills[i] > 0 !== fill > 0) lights[i].classList.toggle('lit', fill > 0)
    fills[i] = fill
    lights[i].style.setProperty('--fill', String(fill / 100))
  }
}

// Match Race.contact's local track coordinates, including lateral drift,
// yaw and cars alongside at the lap seam. The player points up.
function radar(race: Race) {
  const a = race.player
  const b = race.other
  const dz = wrap(b.s - a.s + lap / 2) - lap / 2
  const dx = b.d - a.d
  hide(spotter, Math.abs(dz) > 7 || Math.abs(dx) > 6)
  if (spotter.hidden) return
  const c = Math.cos(a.yaw)
  const s = Math.sin(a.yaw)
  const right = dx * c + dz * s
  const forward = dz * c - dx * s
  const yaw = a.yaw - b.yaw
  // 0.5 em per metre. Project the other car's half-length on our axis.
  const overlap = halfLength * (1 + Math.abs(Math.cos(yaw))) + halfWidth * Math.abs(Math.sin(yaw))
  spotter.classList.toggle('overlap', Math.abs(forward) < overlap)
  const x = (right / 2).toFixed(3)
  const y = (forward / 2).toFixed(3)
  const pose = `translate(calc(-50% + ${x}em),calc(-50% - ${y}em)) rotate(${yaw.toFixed(3)}rad)`
  if (previousPose !== pose) {
    previousPose = pose
    target.style.transform = pose
  }
}

// Rotate the actual centreline into a horizontal map, with the home straight heading right.
function onMap(s: number) {
  const { x, z, heading } = course(s)
  const scale = isRoadCourse ? 0.32 : 1
  return { x: -z * scale, y: x * scale, angle: (-heading * 180) / Math.PI }
}
const map = element('map')
const player = element('map27')
const rival = element('map91')
export function refreshRoute() {
  const samples = isRoadCourse ? 690 : 192
  const route = Array.from({ length: samples }, (_, i) => onMap((i / samples) * lap))
  const xs = route.map((p) => p.x)
  const ys = route.map((p) => p.y)
  const left = Math.min(...xs) - 30
  const top = Math.min(...ys) - 30
  map.setAttribute('viewBox', [left, top, Math.max(...xs) + 30 - left, Math.max(...ys) + 30 - top].join(' '))
  element('course').setAttribute('d', 'M' + route.map((p) => p.x + ',' + p.y).join('L') + 'Z')
  element('line').setAttribute('transform', `translate(${onMap(finish).x} ${onMap(finish).y})`)
  write(element('length'), (lap / 1000).toFixed(3))
}
refreshRoute()

function place(marker: Element, s: number) {
  const { x, y, angle } = onMap(s)
  const pose = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${Math.round(angle)})`
  if (marker.getAttribute('transform') !== pose) marker.setAttribute('transform', pose)
}

let mapTick = -1
let previousRace: Race | undefined
let previousThrottle = -1
let previousBrake = -1
let previousLap = -1
let wasAhead: boolean | undefined
let previousDelta: number | null = null

export function updateHud(race: Race, cameraName: string): void {
  if (race.mode === 'garage') return
  const demo = race.mode === 'demo'
  write(
    mode,
    demo
      ? race.finished
        ? t('演示完成', 'Finished')
        : race.slow
          ? t('慢镜头', 'Slow motion')
          : t('自动演示', 'Demo')
      : ''
  )
  hide(finishMenu, !race.finished)
  hide(hits, !demo && race.time - race.last > 1.7)
  const gas = Math.round(race.throttle * 100)
  const brake = Math.round(race.brake * 100)
  if (gas !== previousThrottle) throttle.style.setProperty('--input', String(gas / 100))
  if (brake !== previousBrake) braking.style.setProperty('--input', String(brake / 100))
  previousThrottle = gas
  previousBrake = brake
  write(hits, race.hits ? t('接触 × ', 'Contact × ') + race.hits : '')
  write(speed, String(Math.round(3.6 * race.player.v)))
  write(gear, race.gear === 0 ? 'N' : String(race.gear))
  gear.parentElement!.classList.toggle('upshift', race.shiftCue)
  tachometer(Math.round(race.rpm))
  if (demo) return
  write(camera, cameraName)
  const { gap, lastLap, delta: diff } = race.timing
  if (previousRace !== race || previousLap !== race.lapNumber) {
    previousLap = race.lapNumber
    write(lapNumber, pad(race.lapNumber))
    const best = race.bestLap ? elapsed(race.bestLap) : '--:--.---'
    write(bestLap, best)
    hide(bestRow, !race.bestLap)
    write(personalBest, best)
    write(lastTime, lastLap === null ? '--:--.---' : elapsed(lastLap))
  }
  write(lapTime, race.lapNumber ? elapsed(race.lapTime) : hasGarage ? '00:00.000' : '--:--.---')
  // The small course map can sample at 20 Hz. Timing and proximity
  // indicators still use the latest simulation tick on every frame.
  const tick = Math.floor(race.time * 20)
  if (previousRace !== race || mapTick !== tick) {
    previousRace = race
    mapTick = tick
    place(player, race.player.s)
    place(rival, race.other.s)
    if (hasGarage) {
      const fraction = race.lapNumber ? wrap(race.player.s - finish) / lap : 0
      timing.style.setProperty('--progress', fraction.toFixed(4))
    }
  }
  const ahead = race.player.s >= race.other.s
  const lapped = Math.floor(Math.abs(race.player.s - race.other.s) / lap)
  if (ahead !== wasAhead) {
    wasAhead = ahead
    write(rank, ahead ? '1' : '2')
    write(pos27, ahead ? '1' : '2')
    write(pos91, ahead ? '2' : '1')
    rivalRow.style.order = ahead ? '1' : '-1'
  }
  const sign = ahead ? '−' : '+'
  write(
    gap91,
    lapped ? sign + lapped + ' L' : gap == null ? '—' : gap < 0.0005 ? '0.000' : sign + gap.toFixed(3)
  )
  const ms = diff == null ? null : Math.sign(diff) * Math.round(Math.abs(diff) * 1000)
  if (ms !== previousDelta) {
    previousDelta = ms
    hide(delta, ms === null)
    if (ms !== null) {
      const prefix = ms < 0 ? '−' : ms > 0 ? '+' : ''
      write(difference, prefix + (Math.abs(ms) / 1000).toFixed(3))
      delta.classList.toggle('faster', ms < 0)
      delta.classList.toggle('even', ms === 0)
      bar.style.transform = `scaleX(${Math.min(1, Math.abs(ms) / 1000)})`
    }
  }
  radar(race)
}
