import { engine, reaction } from './launch'

export type CarSound = { speed: number; pan: number; distance: number; radial: number; active: boolean }
const unit = (v: number) => Math.min(1, Math.max(0, v))

// One loop contains forty four-stroke cycles at 8,000 rpm. Ring the two
// exhaust banks separately, including their tails across the loop boundary.
function exhaust(family: number, random: () => number) {
  const rate = 24000
  const buffer = new AudioBuffer({ numberOfChannels: 1, length: rate * 0.6, sampleRate: rate })
  const data = buffer.getChannelData(0)
  for (let bank = 0; bank < 2; bank++) {
    const impulse = new Float32Array(600)
    for (const [hz, level, decay] of [
      [88, 0.86, 150],
      [171, 0.66, 190],
      [350, 0.45, 240],
      [741, 0.31, 340],
      [1210, 0.23, 420],
      [2120, 0.19, 560],
      [3570, 0.14, 680],
      [5100, 0.07, 860],
    ]) {
      const w = 2 * Math.PI * hz * (0.95 + family * 0.035 + bank * 0.14)
      for (let i = 0; i < impulse.length; i++) {
        const t = i / rate
        impulse[i] += level * Math.sin(w * t) * Math.exp(-decay * t)
      }
    }
    const balance = [1, 0.76 + 0.1 * family, 1.14 - 0.08 * family]
    for (let fire = 0; fire < 120; fire++) {
      const start = 120 * fire + 60 * bank + Math.floor(3 * random())
      const strength = balance[fire % 3] * (0.8 + random() * 0.4) * (1 - 0.29 * bank)
      for (let i = 0; i < impulse.length; i++) {
        data[(start + i) % data.length] += strength * impulse[i]
      }
    }
  }
  // Remove the pressure offset, then mix turbulent intake and crank orders.
  const dc = data.reduce((a, b) => a + b, 0) / data.length
  let intake = 0
  for (let i = 0; i < data.length; i++) {
    const phase = (2 * Math.PI * i) / 360
    intake = intake * 0.78 + (random() - 0.5) * 0.27
    data[i] = Math.tanh(
      (data[i] - dc) * 1.25 +
        intake +
        0.21 * Math.sin(phase) +
        0.16 * Math.sin(phase * 3) +
        0.19 * Math.sin(phase * 6) +
        0.06 * Math.sin(phase * 19),
    )
  }
  return buffer
}

// Generate the PCM once while the scene is loading. Opening audio still
// requires a gesture, but never needs to synthesize a full bank on that frame.
let prepared: AudioBuffer[] | undefined
export function prepareGridAudio() {
  if (prepared) return prepared
  let seed = 84619
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  return (prepared = Array.from({ length: 4 }, (_, i) => exhaust(i, random)))
}

export function createGridAudio(ctx: AudioContext, out: AudioNode, load: () => Promise<Uint8Array>) {
  let seed = 31181
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const mix = ctx.createGain()
  const master = ctx.createGain()
  master.gain.value = 0
  const soft = ctx.createWaveShaper()
  soft.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.84 * Math.tanh((i - 1024) / 860))
  mix.connect(soft).connect(master).connect(out)
  // Two different grandstand returns behind the direct field, no feedback.
  for (const [delay, side, level] of [
    [0.046, -0.81, 0.25],
    [0.093, 0.88, 0.18],
  ]) {
    const echo = ctx.createDelay(0.1)
    echo.delayTime.value = delay
    const wall = ctx.createBiquadFilter()
    wall.frequency.value = 2350
    const pan = ctx.createStereoPanner()
    pan.pan.value = side
    const wet = ctx.createGain()
    wet.gain.value = level
    mix.connect(echo).connect(wall).connect(pan).connect(wet).connect(soft)
  }
  function loop(buffer: AudioBuffer) {
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    src.start(0, random() * buffer.duration)
    return src
  }
  const noise = ctx.createBuffer(2, 48000, 24000)
  for (let ch = 0; ch < 2; ch++) {
    const data = noise.getChannelData(ch)
    for (let i = 0; i < data.length; i++) data[i] = 2 * random() - 1
  }
  function bed(frequency: number, q: number) {
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = frequency
    band.Q.value = q
    const level = ctx.createGain()
    level.gain.value = 0
    loop(noise).connect(band).connect(level).connect(mix)
    return level.gain
  }
  const stands = bed(560, 1.48)
  const wind = bed(155, 0.56)
  const spin = bed(1340, 3.2)
  const banks = prepareGridAudio()
  const voices = Array.from({ length: 20 }, (_, i) => {
    const src = loop(banks[i % 4])
    const filter = ctx.createBiquadFilter()
    const level = ctx.createGain()
    level.gain.value = 0
    const pan = ctx.createStereoPanner()
    src.connect(filter).connect(level).connect(pan).connect(mix)
    return {
      pitch: src.playbackRate,
      cutoff: filter.frequency,
      level: level.gain,
      pan: pan.pan,
      tuning: 0.968 + 0.064 * random(),
      gear: -1,
      changed: 0,
      weight: 0,
    }
  })
  let open = false
  let last = -Infinity
  let previous = -Infinity
  // One stereo cut of rfhache's two Brazil recordings. Its clock starts at
  // the first light. Never loop it or pitch-shift it in accelerated replay.
  let track: AudioBuffer | undefined
  let requested = false
  let source: AudioBufferSourceNode | undefined
  let origin = 0
  const standsMic = ctx.createGain()
  standsMic.gain.value = 0
  standsMic.connect(out)
  function stopTrack() {
    if (!source) return
    source.stop()
    source.disconnect()
    source = undefined
    standsMic.gain.cancelScheduledValues(ctx.currentTime)
    standsMic.gain.value = 0
  }
  function fieldRecording(t: number, level: number, now: number) {
    const cursor = t + 5
    if (!level || cursor < 0 || cursor >= 24) {
      stopTrack()
      return 0
    }
    if (!requested) {
      requested = true
      void load()
        .then((data) => ctx.decodeAudioData(data.slice().buffer))
        .then((buffer) => { track = buffer })
        .catch(() => console.warn('Trackside audio unavailable, using live engines'))
    }
    // On a cold start Chrome can report "running" while its audio clock is
    // still parked in the first render quantum. Wait for actual playback
    // before lining up the recording, avoiding an immediate second cue.
    if (!track || now < 0.025 || cursor >= track.duration) return 0
    if (!source || Math.abs(now - origin - cursor) > 0.3) {
      stopTrack()
      source = ctx.createBufferSource()
      source.buffer = track
      source.connect(standsMic)
      source.start(now, cursor)
      origin = now - cursor
    }
    standsMic.gain.setTargetAtTime(level, now, 0.044)
    return level * unit((t + .1) * 3) * unit((24 - cursor) / 2) * (1 - 0.42 * unit((cursor - 11) / 3))
  }
  function silence() {
    stopTrack()
    if (open) master.gain.setTargetAtTime(0, ctx.currentTime, 0.009)
    open = false
  }
  function update(timeMs: number, vehicles: ReadonlyArray<CarSound>, level: number) {
    const now = ctx.currentTime
    const t = timeMs / 1000
    if (open && now - last < 0.021 && Math.abs(t - previous) < 0.1) return
    const continuous = open && t >= previous && t - previous < 0.36
    last = now
    previous = t
    const recorded = fieldRecording(t, level, now)
    master.gain.setTargetAtTime(1 - 0.58 * recorded, now, open ? 0.06 : 0.018)
    open = true
    let power = 0
    let airflow = 0
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i],
        car = vehicles[i]
      const weight = car?.active ? unit((320 - car.distance) / 100) / (1 + car.distance / 12) : 0
      if (!weight && v.weight) v.level.setTargetAtTime(0, now, 0.038)
      v.weight = weight
      power += weight * weight
      if (weight) airflow += weight * weight * car.speed
    }
    // Normalize by signal power, so a full grid retains dynamics and a car
    // receding alone still fades out. No audio nodes allocated on the frame loop.
    const trim = 0.49 / Math.sqrt(Math.max(0.47, power))
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i]
      if (!v.weight) continue
      const car = vehicles[i]
      const { gear, rpm, load: power } = engine(t, i, car.speed, continuous ? v.gear : -1)
      if (!continuous) v.changed = -1
      else if (gear !== v.gear) v.changed = now
      v.gear = gear
      const flutter = Math.sin(t * 52 + i * 13.5)
      const load = power * (0.38 + 0.62 * unit((now - v.changed) / 0.085))
      const doppler = 343 / (343 + Math.max(-85, Math.min(85, car.radial)))
      v.pitch.setTargetAtTime(((rpm + 52 * flutter) * v.tuning * doppler) / 8000, now, 0.027)
      v.level.setTargetAtTime(trim * load * v.weight, now, 0.021)
      v.pan.setTargetAtTime(car.pan * 0.9, now, 0.042)
      v.cutoff.setTargetAtTime(920 + 7600 * load * v.weight, now, 0.054)
    }
    const launch = unit((t - reaction(0)) * 11) * unit(1.5 - t)
    const air = unit(airflow / (Math.max(power, 0.1) * 77))
    spin.setTargetAtTime(0.24 * launch, now, 0.024)
    wind.setTargetAtTime(0.27 * air + 0.35 * launch, now, 0.067)
    stands.setTargetAtTime(
      0.059 + 0.105 * unit(1 - Math.abs(t - 0.44) / 3.5) + 0.015 * Math.sin(t * 1.7),
      now,
      0.14,
    )
  }
  return { update, silence }
}
