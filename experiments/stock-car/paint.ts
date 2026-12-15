import { t } from './language'

export const isPaint = (s: string) => /^#[0-9a-f]{6}$/i.test(s)
export function raceNumber(style: string, formula: boolean) {
  return formula ? '27' : style === 'coast' ? '07' : style === 'pulse' ? '51' : '27'
}
export const wraps = [
  { id: 'plain', zh: '原漆', en: 'Original', color: '' },
  { id: 'coast', zh: '海岸', en: 'Coast', color: '#59CBEA' },
  { id: 'flare', zh: '烈焰', en: 'Flare', color: '#EE3028' },
  { id: 'pulse', zh: '极光', en: 'Pulse', color: '#342389' },
]
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0').toUpperCase()
const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
function fromHSV(h: number, s: number, v: number) {
  const channel = (k: number) => {
    k = (k + h / 60) % 6
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))))
  }
  return hex(channel(5) * 65536 + channel(3) * 256 + channel(1))
}
export function paintShop(
  read: () => string,
  preview: (n: number) => void,
  save: (s: string, wrap: string) => void,
  readWrap: () => string,
  previewWrap: (id: string) => void,
  plainColor: () => string,
  reframe: () => void
) {
  const entry = document.createElement('button')
  entry.id = 'mixPaint'
  const patterns = document.createElement('button')
  patterns.id = 'wrapPaint'
  const rack = document.querySelector<HTMLElement>('.swatches')!
  const dock = document.createElement('div')
  dock.id = 'paintDock'
  rack.before(dock)
  dock.append(rack, entry, patterns)
  const shop = document.createElement('dialog')
  shop.id = 'paintShop'
  document.body.append(shop)
  const label = () => {
    entry.innerHTML = '<i></i>' + t('调色', 'Paint')
    entry.style.setProperty('--chip', read())
    entry.title = t('自定义车漆', 'Custom paint')
    patterns.innerHTML = '<i></i>' + t('涂装', 'Livery')
    patterns.dataset.wrap = readWrap()
    patterns.title = t('赛车涂装', 'Racing liveries')
  }
  label()
  window.addEventListener('apex-language', label)
  const modes = ['palette', 'hsv', 'rgb', 'livery']
  const pickerMode = modes.indexOf('hsv')
  function open(start: number) {
    const original = read()
    const oldStyle = readWrap()
    let style = oldStyle
    let value = original,
      h = 0,
      s = 0,
      v = 0
    shop.setAttribute('aria-label', t('自定义车漆', 'Custom paint'))
    shop.innerHTML = `
      <section class="pIdentity">
        <div></div><strong></strong>
        <svg viewBox="0 0 400 94" preserveAspectRatio="none" aria-hidden="true">
          <path fill="var(--rosso)" d="M-5 4h340c58 0 72 37 11 60L239 105H114l207-53c37-10 44-33 5-33H-5Z"/>
          <path fill="currentColor" d="M-5 24h330c30 0 23 15-6 21L59 105H-5V79l297-36c17-2 23-8 3-8H-5Z"/>
        </svg>
      </section>
      <section class="pCentre">
        <div class="pModes" role="group" aria-label="${t('调色方式', 'Paint tools')}">
          <button data-mode="livery">${t('赛车涂装', 'Livery')}</button>
          <button data-mode="hsv">${t('自由调色', 'Colour picker')}</button>
          <button data-mode="palette">${t('色卡', 'Swatches')}</button>
          <button data-mode="rgb">RGB</button>
          <span class="pValues" title="${t('色相、饱和度、明度', 'Hue, saturation, value')}"></span>
        </div>
        <div class="pField">
          <div class="pBook"></div>
          <div class="pHSV">
            <div class="pPad" tabindex="0" role="group" aria-label="${t('左右调整饱和度，上下调整明度', 'Left and right for saturation, up and down for value')}"><i></i></div>
            <input type="range" min="0" max="360" aria-label="${t('色相', 'Hue')}">
          </div>
          <div class="pRGB">${['R', 'G', 'B'].map((c) => '<label>' + c + '<input type="range" max="255" aria-label="' + c + '"><output></output></label>').join('')}</div>
          <div class="pWraps">${wraps.map((w,i) => '<button data-wrap="' + w.id + '"><i>' +
            (i ? raceNumber(w.id, document.body.classList.contains('formula')) : '') +
            '</i><span>' + t(w.zh,w.en) + '</span></button>').join('')}</div>
        </div>
      </section>
      <section class="pActions">
        <div class="pCompare">
          <button id="oldPaint" title="${t('恢复原色', 'Restore original colour')}">${t('原色', 'Original')}</button>
          <span>${t('预览', 'Preview')}</span>
        </div>
        <label>HEX<input spellcheck="false" maxlength="7" aria-label="HEX"></label>
        <div class="pCommit"><button id="discard">${t('取消', 'Cancel')}</button>
        <button id="savePaint">${t('应用', 'Apply')}<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M0 8H22M15 1L22 8L15 15"/></svg></button></div>
      </section>`
    const get = (q: string) => shop.querySelector<HTMLElement>(q)!
    get('.pIdentity div').textContent = document.getElementById('carMake')!.textContent
    const name = document.querySelector('#spec strong')!.textContent || ''
    get('.pIdentity strong').textContent = name
    get('.pIdentity strong').classList.toggle('long', name.length > 11)
    const pad = get('.pPad'),
      hue = get('.pHSV input') as HTMLInputElement
    const code = get('.pActions input') as HTMLInputElement
    const sliders = Array.from(shop.querySelectorAll<HTMLInputElement>('.pRGB input'))
    const apply = get('#savePaint') as HTMLButtonElement
    const book = get('.pBook')
    const tiles = Array.from(shop.querySelectorAll<HTMLButtonElement>('.pWraps button'))
    const plain = oldStyle === 'plain' ? original : plainColor()
    tiles[0].style.setProperty('--solid', plain)
    function design(which: string, tint: string) {
      style = which
      previewWrap(style)
      tiles.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wrap === style)))
      draw(tint)
    }
    wraps.forEach((item, i) => {
      tiles[i].onclick = () => design(item.id, item.color || plain)
    })
    const samples = [
      '101317',
      '51565C',
      '818991',
      'C0BEB9',
      'EEE7CC',
      'FEFEFC',
      'C5AD85',
      '845337',
      '300D17',
      '7B1127',
      'AE1C27',
      'EB3420',
      'FF672C',
      'EF9620',
      'FFCB18',
      'DFE933',
      '0B291C',
      '194E37',
      '446749',
      '859867',
      'ADE4B2',
      '049882',
      '00CCD3',
      'A8D6E5',
      '071833',
      '18456A',
      '0057AD',
      '207AF9',
      '6773A7',
      '513685',
      '8C337B',
      'DB6294',
    ]
    for (const x of samples) {
      const b = document.createElement('button')
      b.style.setProperty('--tone', '#' + x)
      b.title = '#' + x
      b.setAttribute('aria-label', b.title)
      b.onclick = () => draw(b.title)
      book.append(b)
    }
    function draw(next: string, keepHSV = false, typing = false) {
      value = next.toUpperCase()
      const channels = rgb(value)
      if (!keepHSV) {
        const [r, g, b] = channels
        const max = Math.max(...channels),
          d = max - Math.min(...channels)
        v = max / 255
        s = max ? d / max : 0
        if (d)
          h = ((max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360
      }
      pad.style.setProperty('--h', String(h))
      get('.pPad i').style.left = s * 100 + '%'
      get('.pPad i').style.top = (1 - v) * 100 + '%'
      hue.value = String(h)
      get('.pValues').textContent =
        Math.round(h) + '°  ' + Math.round(s * 100) + '%  ' + Math.round(v * 100) + '%'
      sliders.forEach((input, i) => {
        input.value = String(channels[i])
        input.nextElementSibling!.textContent = input.value
        const end = (n: number) => 'rgb(' + channels.map((c, j) => (i === j ? n : c)).join(',') + ')'
        input.style.background = 'linear-gradient(90deg,' + end(0) + ',' + end(255) + ')'
      })
      if (!typing) code.value = value
      code.setAttribute('aria-invalid', 'false')
      apply.disabled = false
      shop.style.setProperty('--new', value)
      book
        .querySelectorAll('button')
        .forEach((b) => b.setAttribute('aria-pressed', String(b.title === value)))
      preview(parseInt(value.slice(1), 16))
    }
    const tabs = Array.from(shop.querySelectorAll<HTMLButtonElement>('.pModes button'))
    function choose(i: number) {
      tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === modes[i])))
      get('.pValues').hidden = i !== pickerMode
      Array.from(get('.pField').children).forEach((el, j) => el.toggleAttribute('hidden', i !== j))
    }
    tabs.forEach((b) => (b.onclick = () => choose(modes.indexOf(b.dataset.mode!))))
    pad.onkeydown = (e) => {
      const step = e.shiftKey ? 0.1 : 0.01
      if (e.key === 'ArrowUp') v = Math.min(1, v + step)
      else if (e.key === 'ArrowDown') v = Math.max(0, v - step)
      else if (e.key === 'ArrowRight') s = Math.min(1, s + step)
      else if (e.key === 'ArrowLeft') s = Math.max(0, s - step)
      else return
      e.preventDefault()
      draw(fromHSV(h, s, v), true)
    }
    function drag(e: PointerEvent) {
      if (!pad.hasPointerCapture(e.pointerId)) return
      const r = pad.getBoundingClientRect()
      s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
      v = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height))
      draw(fromHSV(h, s, v), true)
    }
    pad.onpointerdown = (e) => {
      pad.setPointerCapture(e.pointerId)
      drag(e)
    }
    pad.onpointermove = drag
    hue.oninput = () => {
      h = +hue.value
      draw(fromHSV(h, s, v), true)
    }
    sliders.forEach(
      (input) => (input.oninput = () => draw(hex(sliders.reduce((n, a) => n * 256 + Number(a.value), 0))))
    )
    code.oninput = () => {
      const x = '#' + code.value.replace(/^#/, '')
      if (isPaint(x)) draw(x, false, true)
      else {
        code.setAttribute('aria-invalid', 'true')
        apply.disabled = true
      }
    }
    code.onfocus = () => code.select()
    code.onkeydown = (e) => {
      if (e.key === 'Enter') apply.click()
    }
    shop.style.setProperty('--old', original)
    get('#oldPaint').onclick = () => design(oldStyle, original)
    get('#discard').onclick = () => shop.close()
    apply.onclick = () => {
      save(value, style)
      shop.close()
    }
    shop.onclose = () => {
      document.body.classList.remove('painting')
      previewWrap(readWrap())
      preview(parseInt(read().slice(1), 16))
      label()
      reframe()
      const url = new URL(location.href)
      if (url.searchParams.has('mix')) {
        url.searchParams.delete('mix')
        try {
          history.replaceState(null, '', url)
        } catch {}
      }
    }
    choose(start)
    design(oldStyle, original)
    tabs.find((b) => b.dataset.mode === modes[start])!.autofocus = true
    document.body.classList.add('painting')
    shop.showModal()
    reframe()
  }
  entry.onclick = () => open(pickerMode)
  patterns.onclick = () => open(modes.indexOf('livery'))
  return {
    label,
    shop,
    launch: (key: string | null) => {
      const i = modes.indexOf(key || '')
      if (i >= 0) open(i)
    },
  }
}
