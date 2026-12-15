// Retain each car's recent passage times in race distance order. Keep the
// newest sample exact, coalescing very slow steps to bound storage by distance.
class Trace {
  private distance: Float64Array
  private clock: Float64Array
  private first = 0
  private end = 0

  constructor(private readonly capacity: number) {
    this.distance = new Float64Array(capacity)
    this.clock = new Float64Array(capacity)
  }

  clear() {
    this.first = this.end = 0
  }

  add(s: number, time: number) {
    const n = this.capacity
    // A contact can push a car backwards. Replace that part of the trace
    // when it drives forward again, preserving the binary-search ordering.
    while (this.end > this.first && this.distance[(this.end - 1) % n] >= s) this.end--
    if (
      this.end - this.first >= 2 &&
      this.distance[(this.end - 1) % n] - this.distance[(this.end - 2) % n] < 0.25
    )
      this.end--
    const index = this.end++ % n
    this.distance[index] = s
    this.clock[index] = time
    this.first = Math.max(this.first, this.end - n)
  }

  at(s: number): number | null {
    const n = this.capacity
    let lo = this.first,
      hi = this.end - 1
    if (lo > hi || s < this.distance[lo % n] || s > this.distance[hi % n]) return null
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2)
      if (this.distance[mid % n] <= s) lo = mid
      else hi = mid
    }
    const a = lo % n,
      b = hi % n
    if (a === b) return this.clock[a]
    const t = (s - this.distance[a]) / (this.distance[b] - this.distance[a])
    return this.clock[a] + t * (this.clock[b] - this.clock[a])
  }
}

export class Timing {
  gap: number | null = null
  delta: number | null = null
  lastLap: number | null = null
  private player: Trace
  private rival: Trace
  private current: Trace
  private best: Trace
  private lapNumber = 0
  private started = 0

  constructor(
    private readonly finish: number,
    private readonly lap: number,
  ) {
    const capacity = Math.ceil(lap * 4) + 8
    this.player = new Trace(capacity)
    this.rival = new Trace(capacity)
    this.current = new Trace(capacity)
    this.best = new Trace(capacity)
  }

  update(time: number, playerS: number, rivalS: number, lapNumber: number, lapTime: number, bestLap: number) {
    this.player.add(playerS, time)
    this.rival.add(rivalS, time)
    const passage = playerS > rivalS ? this.player.at(rivalS) : this.rival.at(playerS)
    this.gap = passage === null ? null : Math.max(0, time - passage)
    this.delta = null
    if (!lapNumber) return

    if (lapNumber !== this.lapNumber) {
      // The race clock already interpolated the finish crossing within the
      // physics step. Reuse it for both ends of the lap, including overshoot.
      const crossing = time - lapTime
      if (this.lapNumber && lapNumber === this.lapNumber + 1) {
        this.lastLap = crossing - this.started
        if (bestLap > 0 && Math.abs(this.lastLap - bestLap) < 1e-7) {
          this.current.add(this.lap, bestLap)
          const previous = this.best
          this.best = this.current
          this.current = previous
        }
      }
      this.started = crossing
      this.lapNumber = lapNumber
      this.current.clear()
      this.current.add(0, 0)
    }
    const distance = Math.max(0, playerS - (this.finish + (lapNumber - 1) * this.lap))
    if (distance > 0) this.current.add(distance, lapTime)
    const reference = this.best.at(distance)
    if (reference !== null) this.delta = lapTime - reference
  }
}
