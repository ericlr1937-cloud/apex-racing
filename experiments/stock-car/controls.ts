import { t } from './language'
import type { Race } from './race'

export function gearbox(current: () => Race, hint: (message: string) => void, refresh: () => void) {
  const stick = document.getElementById('stick')!
  const mode = document.getElementById('transmission')!
  const indicator = document.querySelector<HTMLElement>('.rev > span')!
  let shown = 0,
    start = 0,
    drag = 0,
    pointer: number | undefined
  const travel = 28
  function draw() {
    const car = current()
    const label = car.automatic ? t('自动', 'AUTO') : t('手动', 'MAN')
    if (mode.textContent !== label) mode.textContent = label
    if (mode.getAttribute('aria-pressed') !== String(!car.automatic)) {
      mode.setAttribute('aria-pressed', String(!car.automatic))
      indicator.textContent = car.automatic ? 'AT' : 'MT'
    }
    if (shown === car.gear) return
    if (shown && pointer === undefined && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const shift = Math.sign(shown - car.gear) * travel
      stick.animate(
        [{ translate: '0 0' }, { translate: '0 ' + shift + 'px', offset: 0.35 }, { translate: '0 0' }],
        { duration: 210 }
      )
    }
    shown = car.gear
    stick.firstElementChild!.textContent = String(shown)
  }
  function shift(direction: number) {
    const car = current()
    if (car.mode !== 'manual') return
    if (!direction) {
      car.toggleGearbox()
      hint(car.automatic ? t('自动换挡', 'Automatic') : t('手动换挡   Q −   E +', 'Manual    Q −   E +'))
    } else if (!car.shift(direction)) {
      hint(
        direction > 0
          ? t('已是最高挡', 'Top gear')
          : car.gear === 1
            ? t('已是最低挡', 'First gear')
            : t('转速过高，先减速', 'Slow down before downshifting')
      )
    }
    draw()
    refresh()
  }
  document.getElementById('upGear')!.onclick = () => shift(1)
  document.getElementById('downGear')!.onclick = () => shift(-1)
  mode.onclick = () => shift(0)
  stick.onpointerdown = (e) => {
    if (pointer !== undefined || e.button !== 0) return
    pointer = e.pointerId
    stick.setPointerCapture(pointer)
    start = e.clientY
    drag = 0
    stick.classList.add('held')
  }
  stick.onpointermove = (e) => {
    if (pointer !== e.pointerId) return
    drag = Math.min(travel, Math.max(-travel, e.clientY - start))
    stick.style.translate = '0 ' + drag + 'px'
  }
  function release() {
    pointer = undefined
    stick.classList.remove('held')
    stick.style.translate = ''
  }
  stick.onpointerup = (e) => {
    if (pointer !== e.pointerId) return
    if (Math.abs(drag) >= 13) shift(-Math.sign(drag))
    release()
  }
  stick.onlostpointercapture = release
  stick.onpointercancel = release
  stick.onkeydown = (e) => {
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.stopPropagation()
      e.preventDefault()
      if (!e.repeat) shift(e.code === 'ArrowUp' ? 1 : -1)
    }
  }
  return { draw, shift }
}
