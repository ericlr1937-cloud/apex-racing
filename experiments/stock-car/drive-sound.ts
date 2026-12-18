import { clamp, lap, modelId, trackId, wrap, type Race } from './race'

// Artistic voicing. One cycle spans two crank revolutions. Uneven lower
// orders give the exhaust a pulse beneath the main firing frequency.
type Voice = [cylinders: number, pitch: number, pulse: number, edge: number, boost: number]
const voices: Record<string, Voice> = {
  '930': [6, 1, .91, .33, .66], m4: [6, 1, .2, .6, .92],
  '458': [8, 1, .14, .85, 0], formula: [6, 1.65, .08, .96, .63],
  veneno: [12, 1, .13, .67, 0], xz: [8, .95, .61, .59, 0],
  wrx: [4, .96, .74, .47, .66], brz: [4, 1, .35, .58, 0],
  focus: [4, .97, .29, .58, .7], i20: [4, .91, .42, .53, .89],
  escudo: [6, 1.1, .38, .8, 1], leszkikrov: [4, .91, .68, .46, .44],
  h1: [8, .57, .7, .19, .15], lf: [6, .87, .51, .48, .31],
  ford: [8, .93, .47, .57, 0], concept: [10, 1.09, .14, .71, 0],
}

// Crossfade the end of the applause into the lead-in to avoid a loop click.
function applause(ctx: BaseAudioContext, raw: AudioBuffer) {
  const rate = raw.sampleRate, fade = Math.round(rate * .42)
  const begin = Math.round(1.55 * rate), n = Math.round(rate * 8.65)
  const loop = ctx.createBuffer(raw.numberOfChannels, n, rate)
  for (let ch = 0; ch < raw.numberOfChannels; ch++) {
    const src = raw.getChannelData(ch), dst = loop.getChannelData(ch)
    dst.set(src.subarray(begin, begin + n))
    for (let i = 0; i < fade; i++) {
      const w = (i + 1) / fade
      dst[n - fade + i] = dst[n - fade + i] * Math.sqrt(1 - w) + src[begin - fade + i] * Math.sqrt(w)
    }
  }
  return loop
}

export function driveSound(ctx: BaseAudioContext, output: AudioNode, noise: AudioNode,
  crowdData?: () => Promise<Uint8Array>) {
  const gain = (level = 0) => {
    const g = ctx.createGain()
    g.gain.value = level
    return g
  }
  const mix = gain(), motor = gain(), rival = gain(), turbine = gain(), rolling = gain(), crowd = gain()
  const windowFilter = ctx.createBiquadFilter(), pipe = ctx.createBiquadFilter()
  const road = ctx.createBiquadFilter(), wall = ctx.createBiquadFilter()
  const exhaust = ctx.createBiquadFilter(), breath = gain()
  const inlet = ctx.createBiquadFilter(), intake = gain(), relief = gain(), induction = gain(1)
  const scatter = ctx.createBiquadFilter(), jitter = gain()
  const echo = ctx.createDelay(.2), bounce = gain()
  const engine = ctx.createOscillator(), other = ctx.createOscillator(), spool = ctx.createOscillator()
  const pan = ctx.createStereoPanner(), stands = ctx.createStereoPanner()
  engine.connect(pipe).connect(motor).connect(windowFilter)
  exhaust.type = 'bandpass'
  exhaust.Q.value = .84
  noise.connect(exhaust).connect(breath).connect(motor)
  // The engine excites the intake as each cylinder fills. The broadband
  // component follows these pulses and keeps its pitch on a gear change.
  inlet.type = 'bandpass'
  inlet.Q.value = .65
  noise.connect(inlet).connect(induction).connect(intake).connect(motor)
  engine.connect(induction.gain)
  induction.connect(relief).connect(windowFilter)
  scatter.frequency.value = 44
  noise.connect(scatter).connect(jitter).connect(engine.detune)
  other.connect(rival).connect(pan).connect(windowFilter)
  spool.connect(turbine).connect(windowFilter)
  road.type = 'bandpass'
  road.Q.value = .48
  noise.connect(road).connect(rolling).connect(windowFilter)
  crowd.connect(stands).connect(windowFilter)
  wall.frequency.value = 1700
  echo.delayTime.value = .057
  motor.connect(echo).connect(wall).connect(bounce).connect(windowFilter)
  windowFilter.connect(mix).connect(output)
  engine.start()
  other.start()
  spool.start()
  let id = '', lastGear = 0, cutEnd = 0, running = false, lastPower = 0, released = 0
  let crowdState: 'ready' | 'loading' | 'failed' | 'idle' = 'idle'
  let triedRace: Race | undefined
  const previous = new Map<AudioParam, number>()
  const glide = (param: AudioParam, val: number, tau = .043) => {
    if (previous.get(param) === val) return
    // Don't slew from the Web Audio default (440 Hz) on first ignition.
    if (!previous.has(param) && param !== mix.gain) param.setValueAtTime(val, ctx.currentTime)
    else param.setTargetAtTime(val, ctx.currentTime, tau)
    previous.set(param, val)
  }
  function configure([cylinders, , pulse, edge]: Voice) {
    const real = new Float32Array(97), imag = new Float32Array(97)
    imag[cylinders / 2] = pulse
    imag[1] = .31 * pulse
    for (let k = 1; k <= 8; k++) {
      imag[cylinders * k] = Math.pow(edge, k - 1) / Math.sqrt(k)
      imag[cylinders * k - 1] = (pulse * .45 + .081) / k
      real[cylinders * k + 1] = (edge * .23 + .095) / k
      if (k > 1) real[cylinders * k - cylinders / 2] = (.14 + pulse) / k
    }
    const wave = ctx.createPeriodicWave(real, imag)
    engine.setPeriodicWave(wave)
    other.setPeriodicWave(wave)
  }
  async function loadCrowd(data: () => Promise<Uint8Array>) {
    crowdState = 'loading'
    try {
      const raw = await ctx.decodeAudioData((await data()).slice().buffer)
      const source = ctx.createBufferSource()
      source.buffer = applause(ctx, raw)
      source.loop = true
      source.connect(crowd)
      source.start()
      crowdState = 'ready'
      triedRace = undefined
    } catch (error) {
      crowdState = 'failed'
      console.warn('Grandstand unavailable', error)
    }
  }
  return function update(rpm: number, throttle: number, paused: boolean, race?: Race,
    inside = false, water = 0, rain = 0) {
    if (paused) {
      if (running) glide(mix.gain, 0, .012)
      running = false
      lastGear = 0
      lastPower = 0
      cutEnd = 0
      return
    }
    const profile = voices[modelId] ?? voices.xz
    if (id !== modelId) {
      id = modelId
      configure(profile)
      lastGear = 0
      lastPower = 0
    }
    running = true
    const trackside = race && race.mode !== 'garage'
    if (crowdData && trackside && (crowdState === 'idle' ||
        (crowdState === 'failed' && triedRace !== race))) {
      triedRace = race
      void loadCrowd(crowdData)
    }
    const [, pitch, pulse, edge, boost] = profile
    const gear = race?.gear ?? 0
    if (lastGear && gear > lastGear) cutEnd = ctx.currentTime + .079
    lastGear = gear
    const cut = ctx.currentTime < cutEnd
    const power = cut ? .02 : throttle
    const v = trackside ? Math.abs(race.player.v) : 0
    const speed = Math.min(1, v / 55), revs = rpm / 8000
    const city = trackId === 'quays'
    if (lastPower - power > .42 && revs > .27 && ctx.currentTime >= released) {
      const t = ctx.currentTime
      const amount = (.022 + .15 * boost) * revs * (lastPower - power)
      relief.gain.cancelScheduledValues(t)
      relief.gain.setTargetAtTime(amount, t, .011)
      relief.gain.setTargetAtTime(0, t + .036, .041 + .056 * boost)
      released = t + .21
    }
    lastPower = power
    glide(mix.gain, inside ? .73 : 1, .021)
    glide(windowFilter.frequency, inside ? 1170 : 14500, .075)
    glide(engine.frequency, pitch * rpm / 120, .026)
    // Small, band-limited cycle variation. A lumpy idle settles under load.
    glide(jitter.gain, 115 + pulse * 295 + 320 * (1 - power))
    glide(inlet.frequency, 480 + 1690 * edge + 520 * revs)
    glide(intake.gain, (.15 + .43 * power) * (.37 + .68 * revs) * (.54 + edge))
    glide(exhaust.frequency, 110 + (240 + 320 * edge) * revs)
    glide(breath.gain, .61 + (1.32 + pulse) * power)
    glide(motor.gain, (.026 + .038 * revs + .056 * power) * (cut ? .39 : 1), cut ? .009 : .04)
    glide(pipe.frequency, 360 + (640 + 2700 * edge) * (.33 * revs + .67 * power))
    glide(spool.frequency, 480 + 2450 * revs + 220 * power, .13)
    glide(turbine.gain, boost * revs * power * .0075, .095)
    glide(road.frequency, 340 + 420 * speed + 1850 * water + rain * 590)
    glide(rolling.gain, trackside ? .009 * rain + speed * (.029 + .049 * water) : 0, .08)
    glide(bounce.gain, city && trackside ? .22 : .046)
    if (!trackside) {
      glide(rival.gain, 0)
      glide(crowd.gain, 0)
      return
    }
    const a = race.player, b = race.other
    const ds = wrap(b.s - a.s + lap / 2) - lap / 2, dx = b.d - a.d
    const distance = Math.hypot(ds, dx)
    const closing = (a.v - b.v) * ds / Math.max(1, distance)
    const rivalHz = Math.max(1100, Math.abs(b.v) * 180) * pitch / 120
    glide(other.frequency, rivalHz * clamp(343 / (343 - closing), .75, 1.33))
    glide(pan.pan, dx / Math.max(4, distance))
    glide(rival.gain, distance > 110 ? 0 : .058 / (1 + (distance / 11) ** 2))
    const s = wrap(a.s)
    const near = (center: number, depth: number) => {
      const d = Math.abs(s - center)
      return Math.max(0, 1 - (Math.min(d, lap - d) / depth) ** 2) ** 2
    }
    const left = city ? near(190, 76) : near(120, 172)
    const right = city ? near(348, 93) : near(308, 139)
    glide(stands.pan, (right - left) * .63, .12)
    glide(crowd.gain, (.13 - .048 * speed) * (left + right) * (inside ? .46 : 1), .11)
  }
}
