import { ArrayBufferTarget, Muxer } from './vendor/mp4-muxer.mjs'
import { movieBlob } from './race-credit'
import { reelLength } from './director'
import { t } from './language'

const rate = 24
const width = 1920, height = 1080
const frames = rate * reelLength
const frameTime = (i: number) => Math.round(i * 1e6 / rate)
const tick = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

// The bundled score has a single AAC-LC priming unit followed by exactly 48s
// of 48 kHz stereo. Keep the compressed audio intact across renders.
function soundtrack(mux: Muxer<ArrayBufferTarget>, data: Uint8Array) {
  let i = -1
  for (let p = 0; p < data.length; i++) {
    const size = ((data[p + 3] & 3) << 11) | (data[p + 4] << 3) | (data[p + 5] >> 5)
    if (data[p] !== 255 || data[p+1] !== 241 || data[p+2] !== 76 || size < 8 || p + size > data.length)
      throw Error('Invalid score')
    if (i >= 0) {
      const start = Math.round(i * 1024e6 / 48000)
      mux.addAudioChunkRaw(data.subarray(p + 7,p + size), 'key', start, Math.round((i+1) * 1024e6 / 48000) - start)
    }
    p += size
  }
  if (i * 1024 !== reelLength * 48000) throw Error('Score duration')
}

export function filmButton(start: () => void) {
  const btn = document.createElement('button')
  btn.id = 'makeFilm'
  btn.setAttribute('aria-keyshortcuts', 'Shift+J')
  const label = () => {
    btn.title = t('逐帧导出 48 秒短片，含配乐 · Shift + J', 'Export a 48s film with music · Shift + J')
    btn.textContent = t('导出短片', 'Export film')
  }
  label()
  window.addEventListener('apex-language', label)
  btn.onclick = start
  document.getElementById('clipCapture')!.after(btn)
}

export async function makeFilm(
  canvas: HTMLCanvasElement, render: (time: number) => void, signal: AbortSignal,
  loadMusic: () => Promise<Uint8Array>, model: string, finishPass?: number
) {
  const settings: VideoEncoderConfig = {
    codec: 'avc1.640028', width, height, framerate: rate, bitrate: 18_000_000, latencyMode: 'quality'
  }
  if (!window.VideoEncoder || !(await VideoEncoder.isConfigSupported(settings)).supported)
    throw Error('AVC unavailable')
  signal.throwIfAborted()
  const mux = new Muxer({
    target: new ArrayBufferTarget(), fastStart: 'in-memory',
    video: {codec: 'avc', width, height, frameRate: rate},
    audio: {codec: 'aac', sampleRate: 48000, numberOfChannels: 2}
  })
  soundtrack(mux, await loadMusic())
  signal.throwIfAborted()
  const stage = document.createElement('canvas')
  stage.width = width
  stage.height = height
  const ctx = stage.getContext('2d', {alpha:false})!
  let count = 0
  let failure: unknown
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try { mux.addVideoChunk(chunk, meta); count++ } catch (error) { failure = error }
    },
    error: error => { failure = error },
  })
  const status = document.createElement('button')
  status.id = 'cancelExport'
  status.onclick = () => window.dispatchEvent(new Event('apex-cancel-export'))
  document.body.append(status)
  try {
    encoder.configure(settings)
    for (let i = 0; i < frames; i++) {
      do {
        await tick()
        signal.throwIfAborted()
        if (failure) throw failure
      } while (encoder.encodeQueueSize > 5 || document.hidden)
      const time = i / rate
      const crossing = finishPass !== undefined && Math.abs(time - finishPass) < .24
      const n = time < 16 || (!finishPass && time >= 42) ? 2 : crossing ? 12
        : Math.abs(time - 27) < .18 || (!finishPass && Math.abs(time - 40.82) < .18) ? 10 : 4
      for (let sample = 0; sample < n; sample++) {
        render(time + (sample + .5) / (rate * 2 * n))
        ctx.globalAlpha = 1 / (sample + 1)
        ctx.drawImage(canvas, 0, 0, width, height)
      }
      const frame = new VideoFrame(stage, {timestamp: frameTime(i),duration: frameTime(i+1) - frameTime(i)})
      try { encoder.encode(frame,{keyFrame:i % rate === 0}) } finally { frame.close() }
      status.textContent = t('正在导出','Exporting') + '  ' + Math.floor((i+1)*100/frames) + '%    ·    ' + t('取消','Cancel') + '  Esc'
    }
    await encoder.flush()
    signal.throwIfAborted()
    if (failure || count !== frames) throw failure || Error('Missing frames')
    mux.finalize()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(movieBlob(mux.target.buffer))
    link.download = 'APEX-' + model + '-' + Date.now() + '.mp4'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  } finally {
    if (encoder.state !== 'closed') encoder.close()
    stage.width = stage.height = 0
    status.remove()
  }
}
