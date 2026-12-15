// FIA circuit map, control line as origin. Positions and heights are metres.
// The F1 elevation chart labels T2 at 21.1 m and the straight at 13.7 m.
// Use that range, interpolating the unlabelled crests and hollows from the
// drawing. The pit apron stays on the existing zero datum. No surveyed camber.
export const shanghaiLength = 5451
export const timingLines = [1430, 2999] as const
const heights = [
  [0, 0], [355, 0], [601, 3.8], [747, 7.25], [906, .27], [1050, .24],
  [1350, 2.15], [1600, .84], [1830, 1.92], [2010, .29], [2170, .26],
  [2365, 2.84], [2560, .16], [2670, .37], [3030, .38], [3150, .72],
  [3308, 3.32], [3560, 2.08], [3820, .52], [4060, -.15], [4620, -.15],
  [4810, .32], [4910, .21], [5175, 2.22], [5350, 0], [shanghaiLength, 0],
]
// Monotone cubic with zero derivatives at extrema and continuous grade
// at the other anchors. Avoid a kink in the onboard camera at the crest.
const slopes = heights.slice(1).map(([s, y], i) => (y - heights[i][1]) / (s - heights[i][0]))
const tangent = heights.map((_, i) => {
  const a = slopes[i - 1], b = slopes[i]
  return a * b > 0 ? (2 * a * b) / (a + b) : 0
})
export function shanghaiHeight(s: number) {
  const i = heights.findIndex(([at]) => at > s)
  if (i <= 0) return 0
  const [a, y] = heights[i - 1], [b, z] = heights[i]
  const t = (s - a) / (b - a), u = 1 - t
  return y + (z - y) * t * t * (1 + 2 * u) +
    t * u * (b - a) * (u * tangent[i - 1] - t * tangent[i])
}

// Approximate escape areas, kept away from facing sections of the spiral.
// Start of flare, full width, end of plateau, return to verge, extra metres.
const left = [
  [418, 581, 729, 806, 24], [1450, 1586, 1620, 1712, 23],
  [2200, 2325, 2390, 2450, 12], [3275, 3360, 3525, 3740, 17],
  [4740, 4805, 4819, 4867, 20],
]
const right = [
  [936, 1007, 1037, 1155, 8], [1820, 1950, 2060, 2155, 11],
  [2470, 2548, 2583, 2618, 10], [3000, 3139, 3155, 3208, 20],
]
export function extraVerge(s: number, side: number) {
  for (const [a,b,c,d,width] of side < 0 ? left : right) {
    if (s <= a || s >= d) continue
    const t = Math.min(1, (s - a) / (b - a), (d - s) / (d - c))
    return width * t * t * (3 - 2 * t)
  }
  return 0
}

// Approach, exit, side, combination kerb, blue edge. The two special
// treatments follow section 24 of the 2025 FIA event notes. The lengths
// and the side of the blue stripe are visual estimates.
const kerbs = [
  [486, 625, 1], [590, 680, -1], [708, 823, 1, 1],
  [863, 950, -1], [935, 1010, 1], [1006, 1115, -1], [1064, 1186, 1],
  [1300, 1370, 1], [1538, 1633, 1, 1, 1], [1622, 1740, -1, 0, 1],
  [1860, 2050, -1], [2110, 2170, 1], [2270, 2410, 1], [2395, 2480, -1],
  [2515, 2590, -1, 0, 1], [2590, 2640, 1, 0, 1], [2640, 2715, -1, 1, 1],
  [2705, 2830, 1, 0, 1], [3102, 3182, -1, 1], [3198, 3260, 1],
  [3260, 3340, -1], [3330, 3490, 1], [3488, 3680, -1],
  [4775, 4844, 1, 0, 1], [4830, 4910, -1, 0, 1], [4900, 4960, 1],
  [5143, 5221, -1, 1, 1], [5206, 5340, 1, 0, 1],
]
export function shanghaiKerb(s: number, side: number) {
  for (const [a, b, sign, combo = 0, blue = 0] of kerbs) {
    if (side !== sign || s <= a || s >= b) continue
    const t = Math.min(1, (s - a) / 10, (b - s) / 10)
    return { width: (combo ? 1.34 : .91) * t, combo, blue }
  }
  return { width: 0, combo: 0, blue: 0 }
}
