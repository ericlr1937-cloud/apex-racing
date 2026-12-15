// Keep the race running forward without converting a single late browser
// frame into one large camera jump. Repay short delays over several frames.
// The film, seeks, pauses and deterministic exports use their own exact clock.
export class RaceClock {
  private cadence = 1000 / 60
  private lag = 0

  reset() {
    this.cadence = 1000 / 60
    this.lag = 0
  }

  step(ms: number) {
    if (ms <= 0) return 0
    // A browser freeze is a temporary pause. Do not try to replay seconds
    // of missed action at high speed once the compositor is available.
    const delta = Math.min(ms, 120)
    this.cadence += 0.18 * (Math.min(delta, this.cadence * 2.5) - this.cadence)
    const due = delta + this.lag
    const advance = Math.min(due, this.cadence * 1.19)
    this.lag = Math.min(120, due - advance)
    return advance
  }
}
