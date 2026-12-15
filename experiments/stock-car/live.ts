import { ArrayBufferTarget, Muxer } from './vendor/mp4-muxer.mjs'
import { movieBlob } from './race-credit'

type Processor = new (o: { track: MediaStreamTrack; maxBufferSize: number }) => {
  readable: ReadableStream<AudioData>
}
const Processor = (window as Window & { MediaStreamTrackProcessor?: Processor }).MediaStreamTrackProcessor
const avc = { codec: 'avc1.640028', bitrate: 14_000_000, framerate: 30, latencyMode: 'quality' } as const
const aac = { codec: 'mp4a.40.2', bitrate: 192_000, numberOfChannels: 2 }
const limit = 256 * 1024 * 1024
const micros = (frames: number, hz: number) => Math.round(frames * 1e6 / hz)
let videoOK = false
const rates = new Set<number>()

export function probeCodecs() {
  if (window.VideoEncoder) {
    void VideoEncoder.isConfigSupported({ ...avc, width: 1920, height: 1080 })
      .then(x => { videoOK = !!x.supported }).catch(() => {})
  }
  if (window.AudioEncoder && Processor) {
    for (const sampleRate of [44100,48000]) {
      void AudioEncoder.isConfigSupported({ ...aac, sampleRate })
        .then(x => { if (x.supported) rates.add(sampleRate) }).catch(() => {})
    }
  }
}

// Camera and audio use one pause-aware clock. Never infer elapsed time from
// encoder throughput. Keep the previous image on screen over a missed frame.
export function liveMP4(
  canvas: HTMLCanvasElement, track: MediaStreamTrack | undefined, width: number, height: number,
  complete: (file?: Blob) => void
) {
  const hz = track?.getSettings().sampleRate || 48000
  if (!videoOK || (track && (!Processor || !rates.has(hz))) ||
      !window.MediaRecorder?.isTypeSupported('video/mp4')) return
  const mux = new Muxer({
    target: new ArrayBufferTarget(), fastStart: 'in-memory',
    video: {codec:'avc', width, height, frameRate:30},
    audio: track ? {codec:'aac', sampleRate:hz, numberOfChannels:2} : undefined,
    firstTimestampBehavior: 'offset'
  })
  const start = performance.now()
  let paused = 0, pauseTime = 0, state: RecordingState = 'recording'
  const elapsed = () => (pauseTime || performance.now()) - start - paused
  let bytes = 0, samples = 0, last = -1, failure: unknown
  const held = document.createElement('canvas')
  held.width = width
  held.height = height
  let prior: VideoFrame | undefined
  function fail(error: unknown) {
    failure = error
    stop()
  }
  const video = new VideoEncoder({
    output(chunk, meta) {
      try {
        mux.addVideoChunk(chunk,meta)
        bytes += chunk.byteLength
        if (bytes >= limit) stop()
      } catch (e) { fail(e) }
    },
    error: fail
  })
  video.configure({...avc, width, height})
  const audioFrames: EncodedAudioChunk[] = []
  let audioMeta: EncodedAudioChunkMetadata | undefined
  const sound = track && new AudioEncoder({
    output(chunk, meta) {
      if (meta?.decoderConfig) audioMeta = meta
      audioFrames.push(chunk)
      bytes += chunk.byteLength
    },
    error: fail
  })
  const clone = track?.clone()
  const reader = clone && Processor && new Processor({track:clone,maxBufferSize:100}).readable.getReader()
  function writeAudio(length: number, input?: AudioData) {
    const planes = new Float32Array(length * 2)
    if (input) {
      for (let i=0;i<2;i++) input.copyTo(planes.subarray(i*length,(i+1)*length), {
        planeIndex: Math.min(i,input.numberOfChannels-1), format:'f32-planar', frameCount:length
      })
    }
    const block = new AudioData({format:'f32-planar', sampleRate:hz, numberOfChannels:2,
      numberOfFrames:length, timestamp:micros(samples,hz), data:planes})
    try { sound!.encode(block); samples += length } finally { block.close() }
  }
  function silence(length:number) {
    while (length>0) {
      const size = Math.min(length,hz)
      writeAudio(size)
      length -= size
    }
  }
  async function readAudio() {
    if (!reader || !sound) return
    sound.configure({...aac, sampleRate:hz})
    while (state !== 'inactive') {
      const {done,value} = await reader.read()
      if (done) return
      try {
        if (state !== 'recording' || value.timestamp < (start + paused)*1000) continue
        const target = Math.round((value.timestamp/1000 - start - paused)*hz/1000)
        if (target < samples - hz * .04) continue
        if (target > samples + hz * .04) silence(Math.min(target, Math.round(elapsed()*hz/1000))-samples)
        writeAudio(value.numberOfFrames, value)
      } finally { value.close() }
    }
  }
  function image(source: HTMLCanvasElement | VideoFrame, tick: number) {
    const frame = new VideoFrame(source,{timestamp:micros(tick,30),duration:micros(tick+1,30)-micros(tick,30)})
    try {
      video.encode(frame,{keyFrame:last<0 || Math.floor(tick/30)!==Math.floor(last/30)})
      prior?.close()
      prior = frame.clone()
      last = tick
    } finally { frame.close() }
  }
  function draw(event: Event) {
    if (state !== 'recording') return
    const tick = last === -1 ? 0 : event instanceof CustomEvent && typeof event.detail === 'number'
      ? Math.round(event.detail*30) : Math.floor((elapsed()+1)*.03)
    if (tick <= last || video.encodeQueueSize >= 6) return
    try {
      if (Math.abs(canvas.width/canvas.height-width/height) < .004) {
        image(canvas,tick)
      } else {
        // Preserve the take's original framing across window / orientation changes.
        const ctx = held.getContext('2d',{alpha:false})!
        const fit = Math.min(width/canvas.width,height/canvas.height)
        const w = canvas.width*fit, h = canvas.height*fit
        ctx.fillRect(0,0,width,height)
        ctx.drawImage(canvas,(width-w)/2,(height-h)/2,w,h)
        image(held,tick)
      }
    } catch (error) { fail(error) }
  }
  async function finish(end: number) {
    try {
      if (failure || !prior) throw failure ?? Error('No camera frames')
      const final = Math.max(last,Math.round(end*.03)-1)
      if (final>last) image(prior,final)
      const total = Math.round((final+1)*hz/30)
      if (sound) silence(total-samples)
      await Promise.all([video.flush(), sound?.flush()])
      if (failure) throw failure
      if (sound) {
        // AAC encoders may prepend priming and append padding on flush.
        // Measure surplus units against actual PCM length, then trim to picture.
        const units = Math.ceil(total/1024)
        const first = Math.min(2, Math.max(0,audioFrames.length-Math.ceil(samples/1024)))
        if (audioFrames.length-first < units) throw Error('Incomplete audio')
        for (let i=0;i<units;i++) {
          const chunk = audioFrames[first+i]
          const packet = new Uint8Array(chunk.byteLength)
          chunk.copyTo(packet)
          const t = micros(i*1024,hz)
          const duration = micros(Math.min(total,(i+1)*1024),hz)-t
          mux.addAudioChunkRaw(packet,'key',t,duration,i===0?audioMeta:undefined)
        }
      }
      mux.finalize()
      complete(movieBlob(mux.target.buffer, !!track))
    } catch (error) {
      console.warn('Live capture',error)
      complete()
    } finally {
      prior?.close()
      if (video.state!=='closed') video.close()
      if (sound && sound.state!=='closed') sound.close()
      held.width = held.height = 0
    }
  }
  function stop() {
    if (state === 'inactive') return
    const end = elapsed()
    state = 'inactive'
    canvas.removeEventListener('apex-frame',draw)
    void reader?.cancel().catch(()=>{})
    clone?.stop()
    void finish(end)
  }
  canvas.addEventListener('apex-frame',draw)
  void readAudio().catch(fail)
  return {
    stop,
    get state() { return state },
    pause() { pauseTime = performance.now(); state = 'paused' },
    resume() { paused += performance.now()-pauseTime; pauseTime = 0; state = 'recording' }
  }
}
