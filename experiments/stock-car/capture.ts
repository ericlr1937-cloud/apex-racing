import { t } from './language'
import { liveMP4, probeCodecs } from './live'

// The live viewport may change with adaptive resolution, window size or DPR.
// Keep the encoder's dimensions even and fixed for the entire take.
function captureSize(canvas: HTMLCanvasElement) {
  const scale = Math.min(1, 1920 / Math.max(canvas.width, canvas.height), 1080 / Math.min(canvas.width, canvas.height))
  return [2 * Math.floor(canvas.width * scale / 2), 2 * Math.floor(canvas.height * scale / 2)] as const
}
function captureSurface(canvas: HTMLCanvasElement) {
  const frame = document.createElement('canvas')
  const [width, height] = captureSize(canvas)
  frame.width = width
  frame.height = height
  const ctx = frame.getContext('2d', { alpha: false })
  if (!ctx || !frame.width || !frame.height || !frame.captureStream) throw Error('Capture unavailable')
  const manual = typeof CanvasCaptureMediaStreamTrack !== 'undefined' &&
    typeof CanvasCaptureMediaStreamTrack.prototype.requestFrame === 'function'
  const stream = frame.captureStream(manual ? 0 : 30)
  const video = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack
  let next = 0
  function draw() {
    const now = performance.now()
    if (!canvas.width || !canvas.height) return
    if (now < next - 2 && !document.body.classList.contains('directing')) return
    next = Math.max(next + 1000 / 30, now + 1000 / 60)
    const fit = Math.min(frame.width / canvas.width, frame.height / canvas.height)
    const w = Math.round(canvas.width * fit), h = Math.round(canvas.height * fit)
    if (w !== frame.width || h !== frame.height) ctx!.fillRect(0, 0, frame.width, frame.height)
    ctx!.drawImage(canvas, Math.floor((frame.width - w) / 2), Math.floor((frame.height - h) / 2), w, h)
    if (manual) video.requestFrame()
  }
  // WebGL's drawing buffer may be discarded as soon as rendering yields.
  // The renderer signals synchronously after its last pass, before compositing the HUD.
  canvas.addEventListener('apex-frame', draw)
  function release() {
    canvas.removeEventListener('apex-frame', draw)
    for (const track of stream.getTracks()) track.stop()
    frame.width = frame.height = 0
  }
  return { stream, release }
}

function encode(stream: MediaStream) {
  const audio = stream.getAudioTracks().length > 0
  const formats = [
    'video/mp4;codecs=avc1.42E028' + (audio ? ',mp4a.40.2' : ''),
    'video/mp4',
    'video/webm;codecs=vp9' + (audio ? ',opus' : ''),
    'video/webm;codecs=vp8' + (audio ? ',opus' : ''),
    'video/webm',
  ]
  for (const mimeType of formats) {
    if (!MediaRecorder.isTypeSupported(mimeType)) continue
    try {
      const recorder = new MediaRecorder(stream, {
        mimeType, videoBitsPerSecond: 14_000_000, audioBitsPerSecond: 192_000,
      })
      recorder.start(1000)
      return recorder
    } catch {
      // Some devices advertise a container without a usable encoder.
    }
  }
  throw Error('No encoder')
}

export function installCapture(
  canvas: HTMLCanvasElement,
  audio: () => MediaStream | undefined,
  hint: (message: string) => void
) {
  const style = document.createElement('style')
  style.textContent = `
    #clipCapture {
      margin:0 auto 0 22px; display:flex; flex:none; align-items:center; justify-content:center;
      gap:8px; min-height:36px; padding:0 11px; background:#101215df; color:var(--paper,#fff);
      font:700 13px var(--type,Arial); letter-spacing:.04em; white-space:nowrap;
    }
    #clipCapture svg { width:21px; height:18px; stroke-width:1.65; fill:none; stroke:currentColor }
    #clipCapture circle { fill:#ff4633; stroke:none }
    #clipCapture:hover { background:#343739 }
    #clipCapture[aria-pressed=true] { background:#ce291b; color:#fff }
    #clipCapture[aria-pressed=true] svg { display:none }
    #clipCapture[aria-pressed=true]::before { content:''; width:10px; height:10px; background:white }
    #clipCapture[aria-pressed=true] span { font:700 12px var(--mono,monospace) }
    .run #clipCapture { margin:0 0 0 auto; min-height:2.55em }
    .directing #clipCapture, .clean #clipCapture, .tunnel #clipCapture, :fullscreen #clipCapture { display:none }
    @media(max-width:999px), (max-height:540px) { #clipCapture { display:none } }
    #recordNote, #takeCounter {
      pointer-events:none; position:fixed; z-index:200; color:white; background:#131618de;
      font:700 14px/1.35 var(--type,Arial); padding:7px 12px;
    }
    #recordNote { left:50%; bottom:10%; transform:translateX(-50%); white-space:nowrap }
    #takeCounter { display:none; right:16px; top:16px; font-variant-numeric:tabular-nums }
    #takeCounter::before { content:'●'; color:#ff4937; padding-right:8px }
    body.capturing:is(.directing,.clean) #takeCounter, :fullscreen .capturing #takeCounter { display:block }
    body.preparing::after { content:'Preparing cameras…'; position:fixed; inset:0; z-index:190;
      display:grid; place-items:center; background:#0d1014dd; color:white; font:700 16px var(--type,Arial); pointer-events:none }
    html:lang(zh) body.preparing::after { content:'正在准备镜头…' }
  `
  document.head.append(style)
  const note = document.createElement('div')
  note.setAttribute('role', 'status')
  note.id = 'recordNote'
  note.hidden = true
  const counter = document.createElement('div')
  counter.id = 'takeCounter'
  document.body.append(note, counter)
  let timer = 0
  function notify(message: string) {
    if (!document.fullscreenElement && !document.body.matches('.directing,.clean')) return hint(message)
    note.textContent = message
    note.hidden = false
    clearTimeout(timer)
    timer = window.setTimeout(() => { note.hidden = true }, 2000)
  }
  const btn = document.createElement('button')
  btn.id = 'clipCapture'
  btn.setAttribute('aria-keyshortcuts', 'K')
  btn.innerHTML = '<svg viewBox="0 0 24 20" aria-hidden="true"><rect x="1" y="4" width="14" height="12" rx="1.5"/><path d="M15 8l7-4v12l-7-4Z"/><circle cx="8" cy="10" r="3"/></svg><span></span>'
  document.querySelector('header .buttons')?.before(btn)
  const label = btn.querySelector('span')!
  probeCodecs()
  let recorder: Pick<MediaRecorder,'stop'|'pause'|'resume'|'state'> | undefined
  let elapsed = 0, started = 0
  const seconds = () => Math.floor((elapsed + (recorder?.state === 'recording' ? performance.now() - started : 0)) / 1000)
  function update() {
    const time = seconds()
    const digits = (n: number) => String(n).padStart(2, '0')
    const title = recorder
      ? t('停止并下载 · K', 'Stop and download · K')
      : t('K 录制净画面 · 车库 Shift + K 自动拍一轮 · 上限 5 分钟或 256 MiB', 'K to record without HUD · Shift + K in garage for one take · Limit 5 min or 256 MiB')
    btn.setAttribute('aria-pressed', String(!!recorder))
    btn.setAttribute('aria-label', title)
    btn.title = title
    // The tab still signals recording when the user has hidden all overlays.
    const tab = document.title.replace(/^● REC ·\s*/, '')
    const next = recorder ? ('● REC · ' + tab).trimEnd() : tab
    if (next !== document.title) document.title = next
    label.textContent = recorder
      ? digits(Math.floor(time / 60)) + ':' + digits(time % 60)
      : t('录制', 'REC')
    counter.textContent = label.textContent
  }
  function stop() {
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    document.body.classList.remove('capturing')
  }
  const blocked = () => document.hidden || document.body.matches('.tunnel,.exporting') || !!document.querySelector('dialog[open]')
  function suspend() {
    if (!recorder || recorder.state === 'inactive') return
    if (blocked() && recorder.state === 'recording') {
      elapsed += performance.now() - started
      recorder.pause()
      document.body.classList.remove('capturing')
    } else if (!blocked() && recorder.state === 'paused') {
      started = performance.now()
      recorder.resume()
      document.body.classList.add('capturing')
    }
  }
  function toggle() {
    if (recorder) return stop()
    if (blocked()) return
    let surface: ReturnType<typeof captureSurface> | undefined
    try {
      const source = audio()?.getAudioTracks().find((track) => track.readyState === 'live')
      let watch = 0
      const complete = (file?: Blob) => {
        clearInterval(watch)
        surface?.release()
        recorder = undefined
        document.body.classList.remove('capturing')
        update()
        if (!file?.size) return notify(t('录制失败，请降低画质后重试', 'Recording failed. Try a lower graphics setting.'))
        const ext = file.type.startsWith('video/mp4') ? 'mp4' : 'webm'
        const link = document.createElement('a')
        link.href = URL.createObjectURL(file)
        link.download = 'APEX-' + new Date().toISOString().replace(/[:.]/g, '-') + '.' + ext
        document.body.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
        notify(t('已请求下载 · ', 'Download requested · ') + ext.toUpperCase())
      }
      recorder = liveMP4(canvas, source, ...captureSize(canvas), complete)
      if (!recorder) {
        surface = captureSurface(canvas)
        if (source) surface.stream.addTrack(source.clone())
        const active = recorder = encode(surface.stream)
        const chunks: Blob[] = []
        let bytes = 0, failed = false
        active.ondataavailable = ({ data }) => {
          if (!data.size) return
          chunks.push(data)
          bytes += data.size
          if (bytes >= 256 * 1024 * 1024) stop()
        }
        active.onerror = () => { failed = true; stop() }
        active.onstop = () => complete(failed || !bytes ? undefined : new Blob(chunks, {type:chunks[0].type || active.mimeType}))
      }
      elapsed = 0
      started = performance.now()
      document.body.classList.add('capturing')
      watch = window.setInterval(() => {
        if (seconds() >= 300) stop()
        else update()
      }, 500)
      update()
      notify(source ? t('录制中 · 按 K 保存', 'Recording · K to save') : t('静音录制 · 按 K 保存', 'Silent recording · K to save'))
    } catch {
      surface?.release()
      recorder = undefined
      notify(t('无法录制，请尝试桌面版 Chrome', 'Recording unavailable. Try Chrome on desktop.'))
    }
  }
  btn.onclick = toggle
  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.code !== 'KeyK' || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
    if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input,textarea,select'))) return
    event.preventDefault()
    toggle()
  })
  const observer = new MutationObserver(suspend)
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  for (const modal of document.querySelectorAll('dialog')) observer.observe(modal, { attributes: true, attributeFilter: ['open'] })
  canvas.addEventListener('webglcontextlost', stop)
  document.addEventListener('visibilitychange', suspend)
  window.addEventListener('apex-language', update)
  update()
  return {
    stop,
    get active() { return !!recorder },
    start() {
      if (!recorder) toggle()
      return recorder?.state === 'recording'
    },
  }
}
