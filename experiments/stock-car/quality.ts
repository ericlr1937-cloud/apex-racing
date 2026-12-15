export const levels = ['standard', 'high', 'cinema'] as const
export type Quality = (typeof levels)[number]
export const quality: { level: Quality; adaptive: boolean } = { level: 'high', adaptive: true }

export const profiles = {
  standard: { label: '标准', shadow: 768, mirror: 96, hz: 15, paint: 1024, pixels: 1440000, dpr: 1.25 },
  high: { label: '高画质', shadow: 1024, mirror: 144, hz: 24, paint: 2048, pixels: 2048 * 1152, dpr: 1.5 },
  cinema: { label: '电影', shadow: 2048, mirror: 224, hz: 40, paint: 4096, pixels: 2560 * 1440, dpr: 2 },
}

const isLevel = (s: string | null): s is Quality => levels.some((level) => level === s)
export function readQuality(compact: boolean) {
  let level = null,
    adaptive = null
  try {
    level = localStorage.getItem('apex.graphics')
    adaptive = localStorage.getItem('apex.adaptive')
  } catch {
    /* Storage may be unavailable on file URLs. */
  }
  const params = new URLSearchParams(location.search)
  const selected = params.get('quality') ?? level
  quality.level = isLevel(selected) ? selected : compact ? 'standard' : 'high'
  quality.adaptive = (params.get('adaptive') ?? adaptive) !== 'off'
}
export function saveQuality() {
  try {
    localStorage.setItem('apex.graphics', quality.level)
    localStorage.setItem('apex.adaptive', quality.adaptive ? 'on' : 'off')
  } catch {
    /* Keep changes active in the current session. */
  }
}

export function pixelRatio(width: number, height: number, density: number, compact: boolean, scale: number) {
  const p = profiles[quality.level]
  const cap = compact ? Math.min(p.pixels, quality.level === 'standard' ? 1024000 : 1843200) : p.pixels
  const native = density * (quality.level === 'cinema' && !compact ? 1.25 : 1)
  return Math.min(native, p.dpr, Math.sqrt(cap / Math.max(1, width * height))) * scale
}

// Judge sustained misses against a 60 Hz budget. Ignore isolated long frames,
// wait through a camera change and use a slower climb back to full resolution.
export class Resolution {
  scale = 1
  private elapsed = 0
  private frames = 0
  private misses = 0
  private healthy = 0
  private cooldown = 0
  reset(restore = true) {
    this.elapsed = this.frames = this.misses = this.healthy = 0
    this.cooldown = 0.8
    if (restore) this.scale = 1
  }
  sample(seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0) return false
    // A single stall cannot fill a sample window, but sustained 300 ms
    // frames must still advance the cooldown and count as misses.
    seconds = Math.min(seconds, 0.25)
    if (this.cooldown > 0) {
      this.cooldown -= seconds
      return false
    }
    this.elapsed += seconds
    this.frames++
    if (seconds > 0.021) this.misses++
    if (this.elapsed < 1) return false
    const bad = this.misses / this.frames
    this.elapsed = this.frames = this.misses = 0
    this.healthy = bad < 0.04 ? this.healthy + 1 : 0
    const next =
      bad > 0.23
        ? Math.max(0.7, this.scale - 0.1)
        : this.healthy >= 4
          ? Math.min(1, this.scale + 0.05)
          : this.scale
    if (Math.abs(this.scale - next) < 0.001) return false
    this.scale = Math.round(next * 100) / 100
    this.reset(false)
    return true
  }
}
