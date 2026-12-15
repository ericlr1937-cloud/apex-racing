// Monochrome relief keeps the road's channel-packed paint masks independent.
// Only the composited track maps are uploaded. The small CPU stencils are
// reused across circuit changes and can be skipped on a failed photo request.
export type Surfaces = Partial<Record<'paving' | 'concrete' | 'grass', HTMLCanvasElement>>
export async function surfaces(load: (name: string) => Promise<HTMLImageElement>): Promise<Surfaces> {
  const masks: Surfaces = {}
  const details = { paving: [1280, 22], concrete: [384, 36], grass: [512, 26] } as const
  await Promise.all(
    (Object.keys(details) as (keyof Surfaces)[]).map(async (key) => {
      const [size, contrast] = details[key]
      try {
        const img = await load(key)
        const tile = document.createElement('canvas')
        tile.width = tile.height = size
        const ctx = tile.getContext('2d', { willReadFrequently: true })!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, size, size)
        const pixels = ctx.getImageData(0, 0, size, size)
        const data = pixels.data
        let sum = 0,
          squares = 0
        for (let i = 0; i < data.length; i += 4) {
          const y = (data[i] + 2 * data[i + 1] + data[i + 2]) >> 2
          sum += y
          squares += y * y
          data[i] = y
        }
        const mean = sum / (size * size)
        const scale = contrast / Math.sqrt(Math.max(1, squares / (size * size) - mean * mean))
        for (let i = 0; i < data.length; i += 4) {
          data[i] = data[i + 1] = data[i + 2] = 128 + (data[i] - mean) * scale
        }
        ctx.putImageData(pixels, 0, 0)
        masks[key] = tile
      } catch (err) {
        console.warn('Skipping optional surface', key, err)
      }
    })
  )
  return masks
}

export function detail(
  g: CanvasRenderingContext2D,
  mask: HTMLCanvasElement | undefined,
  w: number,
  h: number,
  size: number,
  opacity: number
) {
  if (!mask) return
  g.save()
  g.globalCompositeOperation = 'overlay'
  g.globalAlpha = opacity
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) g.drawImage(mask, x, y, size, size)
  }
  g.restore()
}
