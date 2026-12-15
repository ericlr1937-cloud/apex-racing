// Seconds after the lights go out. Shared by the replay, live engines and
// offline mix. Designed reaction times, not measured driver telemetry.
export const reaction = (grid: number) => .156 + ((grid * 31) % 79) / 1000
export const shiftSpeeds = [29, 39, 49, 59, 68, 77, 85, 98]
const unit = (v: number) => Math.min(1, Math.max(0, v))

// Shared by the browser and the offline mix. Downshift below the upshift point
// to avoid hunting on a long, tightening radius.
export function engine(t: number, grid: number, speed: number, previous: number) {
  const age = t - reaction(grid)
  const surge = Math.sin(t * (4.4 + grid * .16) + grid * 7.83)
  if (age < 0) {
    const ready = unit((age + 4.5 + surge * .28) / 3)
    const blip = ((surge + 1) * .5) ** 3 * (1 - ready)
    return {
      gear: 0,
      rpm: 3580 + 6480 * ready + 1080 * blip + 145 * surge,
      load: .21 + .45 * ready + .10 * blip,
    }
  }
  let gear = Math.max(0, previous)
  while (gear < 7 && speed >= shiftSpeeds[gear]) gear++
  while (gear && speed < shiftSpeeds[gear - 1] * .87) gear--
  const road = gear ? 12250 * speed / shiftSpeeds[gear] : 4200 + 8050 * unit(speed / shiftSpeeds[0])
  const clutch = 7300 + 3200 * Math.exp(-age * 7) + 410 * surge
  return {
    gear,
    rpm: Math.min(12600, Math.max(road, clutch * unit(3.8 - age))),
    load: .44 + .59 * unit(speed / 9 + unit(3.8 - age)),
  }
}
