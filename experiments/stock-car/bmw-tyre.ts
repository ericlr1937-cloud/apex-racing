import * as T from 'three'

// Keep the imported tread blocks and sipes. All four tyres share a single
// linear relief / albedo strip, running from the bead to the tread centre.
const width = 2048, height = 256

export function bmwRubber() {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  const strip = g.createImageData(width, height)
  let seed = 335
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let y = 0; y < height; ++y) {
    const v = height - y
    const face = v < 68
    const base = v < 24 ? 74 : face ? 104 : 117 + 6 * Math.sin(v * .37) + 4 * Math.sin(v * .71)
    for (let x = 0; x < width; ++x) {
      const grey = base + (noise() - .5) * (face ? 18 : 43)
      const offset = 4 * (x + y * width)
      strip.data[offset] = strip.data[offset + 1] = strip.data[offset + 2] = grey
      strip.data[offset + 3] = 255
    }
  }
  g.putImageData(strip, 0, 0)
  g.translate(0, height)
  for (const v of [23, 27, 61, 64, 68]) {
    g.fillStyle = '#494949'
    g.fillRect(0, -v, width, 1)
    g.fillStyle = '#969696'
    g.fillRect(0, -v - 1, width, 1)
  }
  // Low-contrast moulded lettering and short diagonal shoulder ribs.
  for (let i = 0; i < 2; ++i) {
    g.save()
    g.translate(1024 * i, -43)
    g.transform(1, 0, -.28, 1, 0, 0)
    g.textBaseline = 'middle'
    g.font = '900 36px Arial, sans-serif'
    g.fillStyle = '#bcbcbc'
    g.fillText('APEX', 71, 1)
    g.font = 'bold 22px Arial, sans-serif'
    g.fillStyle = '#a4a4a4'
    g.fillText('SPORT', 187, 2)
    g.font = 'bold 16px Arial, sans-serif'
    g.fillText('295/30 ZR20', 602, 1)
    g.font = 'bold 11px Arial, sans-serif'
    g.fillText('RADIAL   •   TUBELESS', 726, 1)
    g.fillStyle = '#888888'
    for (const start of [306, 901]) {
      for (let k = 0; k < 28; k++) g.fillRect(start + 4 * k, -13, 1.5, 26)
    }
    g.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = T.RepeatWrapping
  map.anisotropy = 4
  return new T.MeshPhysicalMaterial({
    name: 'Rubber', color: 0x363739, roughness: .81, specularIntensity: .39,
    map, bumpMap: map, bumpScale: .0015,
  })
}

// The GLB tyres have no UVs. Use wheel-local angle so the text stays attached
// during steering and spin. Split only the seam vertices, not every triangle.
export function unwrapTyre(geo: T.BufferGeometry, side: number) {
  const p = geo.attributes.position, n = geo.attributes.normal
  const uv: number[] = []
  const pos = Array.from(p.array), normals = Array.from(n.array)
  const mid = (geo.boundingBox!.min.x + geo.boundingBox!.max.x) * .5
  for (let i = 0; i < p.count; ++i) {
    const x = Math.abs(p.getX(i) - mid), y = p.getY(i), z = p.getZ(i)
    const u = .5 + Math.atan2(-side * z, y) / (2 * Math.PI)
    const radial = Math.hypot(y, z)
    const v = Math.min(radial, .318) - .252 + Math.max(0, .132 - x)
    uv.push(u, v * 1000 / height)
  }
  const index = geo.index!.clone()
  const split = new Map<number, number>()
  for (let i = 0; i < index.count; i += 3) {
    const a = uv[index.getX(i) * 2], b = uv[index.getX(i + 1) * 2], c = uv[index.getX(i + 2) * 2]
    if (Math.max(a, b, c) - Math.min(a, b, c) <= .5) continue
    for (let j = i; j < i + 3; ++j) {
      const k = index.getX(j)
      if (uv[k * 2] > .5) continue
      if (!split.has(k)) {
        split.set(k, uv.length / 2)
        uv.push(uv[k * 2] + 1, uv[k * 2 + 1])
        pos.push(p.getX(k), p.getY(k), p.getZ(k))
        normals.push(n.getX(k), n.getY(k), n.getZ(k))
      }
      index.setX(j, split.get(k)!)
    }
  }
  geo.setIndex(index)
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
}
