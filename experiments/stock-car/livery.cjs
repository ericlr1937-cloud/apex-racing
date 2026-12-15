// Draw the original livery in metres. Both door maps read left-to-right.
const fs = require('node:fs')
const { chromium } = require('playwright')
async function make() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const png = await page.evaluate((variant) => {
      const rival = variant === '91' || variant === '91-blue'
      const no = rival ? '91' : '27'
      const c = document.createElement('canvas')
      c.width = c.height = 4096
      const ctx = c.getContext('2d')
      const fire = variant === '91-blue' ? '#0069ea' : '#ff470c',
        ink = '#10141b',
        chalk = '#fffaf1',
        gold = '#ffb116'
      const rect = (col, x, y, w, h) => {
        ctx.fillStyle = col
        ctx.fillRect(x, y, w, h)
      }
      const poly = (col, ...points) => {
        ctx.beginPath()
        for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
        ctx.closePath()
        ctx.fillStyle = col
        ctx.fill()
      }
      const label = (t, x, y, size, w, color = chalk, f = 'Arial Black') => {
        ctx.save()
        ctx.translate(x, y)
        ctx.transform(1, 0, -0.18, 1, 0, 0)
        ctx.font = '900 ' + size + 'px "' + f + '", sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const scale = w / ctx.measureText(t).width
        ctx.scale(scale, 1)
        ctx.fillStyle = color
        ctx.fillText(t, 0, 0)
        ctx.restore()
      }
      const digits = (x, y, s, col) => {
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(s, s)
        ctx.transform(1, 0, -0.16, 1, 0, 0)
        if (rival) {
          ctx.translate(-0.614, -0.5)
          poly(
            col,
            0,
            0.14,
            0.13,
            0,
            0.59,
            0,
            0.69,
            0.1,
            0.69,
            0.88,
            0.56,
            1,
            0.02,
            1,
            0.02,
            0.8,
            0.448,
            0.8,
            0.448,
            0.635,
            0.098,
            0.635,
            0,
            0.527,
          )
          rect(ink === col ? chalk : ink, 0.23, 0.2, 0.22, 0.235)
          poly(col, 0.768, 0.18, 0.982, 0, 1.226, 0, 1.226, 1, 0.981, 1, 0.981, 0.247, 0.768, 0.414)
          ctx.restore()
          return
        }
        ctx.translate(-0.66, -0.5)
        poly(
          col,
          0,
          0.35,
          0,
          0.12,
          0.12,
          0,
          0.62,
          0,
          0.62,
          0.48,
          0.23,
          0.72,
          0.23,
          0.8,
          0.62,
          0.8,
          0.62,
          1,
          0,
          1,
          0,
          0.62,
          0.39,
          0.38,
          0.39,
          0.2,
          0.23,
          0.2,
          0.23,
          0.35,
        )
        poly(col, 0.68, 0, 1.34, 0, 1.34, 0.2, 0.99, 1, 0.72, 1, 1.08, 0.21, 0.68, 0.21)
        ctx.restore()
      }
      const flash = (x, y, s, col = chalk) => {
        for (let i = 0; i < 3; i++) {
          let a = x + (i - 1) * s * 0.53
          poly(
            col,
            a - 0.44 * s,
            y + 0.5 * s,
            a + 0.02 * s,
            y - 0.5 * s,
            a + 0.41 * s,
            y - 0.5 * s,
            a - 0.05 * s,
            y + 0.5 * s,
          )
        }
      }
      rect(fire, 0, 0, 4096, 4096)
      for (const side of [1, -1]) {
        ctx.save()
        ctx.translate(2048, side === 1 ? 512 : 1536)
        ctx.scale(800 * side, 800)
        // Origin is z = -0.02 in the car's original coordinates.
        ctx.beginPath()
        ctx.rect(-2.56, -0.64, 5.12, 1.28)
        ctx.clip()
        poly(ink, -2.56, 0.54, -1.1, 0.48, -0.35, 0.44, 1.32, -0.2, 2.56, -0.28, 2.56, 1, -2.56, 1)
        poly(chalk, -0.85, 0.51, 1.03, -0.15, 1.27, -0.15, 0.2, 0.51)
        poly(fire, 0.02, 0.49, 1.26, -0.19, 1.34, -0.19, 0.134, 0.47)
        poly(gold, -0.91, 0.503, 1.02, -0.17, 1.12, -0.17, -0.81, 0.493)
        poly(ink, -2.56, 0.54, 0.01, 0.49, 2.56, 0.08, 2.56, 0.64, -2.56, 0.64)
        poly(chalk, -2.56, 0.535, -1.19, 0.5, -0.4, 0.496, -1.1, 0.52, -2.56, 0.56)
        ctx.scale(side, 1)
        const cx = -0.275 * side
        ctx.save()
        ctx.translate(cx, 0.213)
        ctx.transform(1, 0, -0.14, 1, 0, 0)
        rect(ink, -0.342, -0.265, 0.684, 0.53)
        rect(chalk, -0.334, -0.257, 0.668, 0.51)
        rect(ink, -0.334, -0.257, 0.668, 0.077)
        ctx.restore()
        label('O V A L     /     S P R I N T', cx + 0.03, -0.005, 0.057, 0.55)
        digits(cx, 0.247, 0.342, ink)
        label('VELOCITY', 1.46 * side, -0.089, 0.074, 0.381)
        label('R A C E    S Y S T E M S', 1.464 * side, -0.043, 0.023, 0.303)
        label('A P E X     W O R K S', -0.32 * side, 0.548, 0.047, 0.82)
        flash(-0.882 * side, 0.171, 0.083)
        label('FORGE', -0.878 * side, 0.254, 0.063, 0.217)
        label('S P O R T', -0.878 * side, 0.315, 0.035, 0.191)
        label('AX/7', -0.88 * side, 0.387, 0.061, 0.153, ink)
        label('R  /  ' + no, 0.65 * side, -0.082, 0.054, 0.211, ink)
        ctx.restore()
      }
      // Hood and roof
      ctx.setTransform(780, 0, 0, 780, 1024, 2060)
      rect(ink, -0.515, -0.01, 1.03, 2.535)
      rect(chalk, -0.511, -0.01, 0.031, 2.54)
      rect(chalk, 0.48, -0.01, 0.031, 2.54)
      flash(0, 0.92, 0.25, fire)
      label('A P E X', 0, 1.205, 0.258, 0.81)
      label('M O T O R W O R K S', 0, 1.37, 0.057, 0.675)
      digits(0, 1.855, 0.26, chalk)
      ctx.setTransform(780, 0, 0, 780, 3072, 2060)
      rect(ink, -0.518, 0, 1.036, 2.6)
      rect(chalk, -0.515, 0, 0.034, 2.6)
      rect(chalk, 0.481, 0, 0.034, 2.6)
      ctx.save()
      ctx.translate(0, 1.28)
      ctx.rotate(Math.PI)
      digits(0, 0, 0.58, chalk)
      ctx.restore()
      // Bumpers, back deck & windscreen header
      ctx.setTransform(620, 0, 0, 620, 800, 3440)
      rect(fire, -1.29, -0.03, 5.32, 1.06)
      rect(ink, -0.52, -0.03, 1.04, 0.418)
      rect(chalk, -0.51, -0.03, 0.035, 0.418)
      rect(chalk, 0.475, -0.03, 0.035, 0.418)
      rect(ink, -1.29, 0.912, 2.55, 0.16)
      label('APEX', -0.785, 0.77, 0.079, 0.272)
      label('APEX', 0.785, 0.77, 0.079, 0.272)
      ctx.translate(2.56, 0)
      rect(ink, -1.28, 0.52, 2.6, 0.53)
      label('A P E X', 0, 0.385, 0.142, 0.705)
      label(no, -0.727, 0.4, 0.16, 0.203, ink)
      label('M O T O R W O R K S', 0, 0.499, 0.038, 0.528, ink)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      rect(ink, 1950, 2048, 2146, 330)
      label('A P E X     /     W O R K S', 3043, 2210, 153, 1550)
      ctx.fillStyle = chalk
      rect(fire, 3490, 3440, 606, 656)
      return c.toDataURL('image/png').split(',')[1]
    }, process.argv[3] || '27')
    fs.writeFileSync(process.argv[2], Buffer.from(png, 'base64'))
  } finally {
    await browser.close()
  }
}
make().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
