import { canvasOf, decode, encode } from './pixels'
import { checkMetadata } from './metadata'
import { scan } from './scan'
import type { Hit, Mask, Rect } from './geometry'
import { canShow, unexpectedHits, type Answers, type Audience, type Cover } from './permission'

const colors = ['#bb98ff', '#94edc8', '#ffdb56', '#ff9987']

// Draw from primitives only. Every lookup depends on location and style,
// never on colors sampled from the person behind the cover.
function sticker(ctx: CanvasRenderingContext2D, box: Rect, index: number) {
  const { x, y, w, h } = box
  const theme = index % colors.length
  ctx.save()
  ctx.translate(x + w / 2, y + h / 2)
  ctx.scale(w / 100, h / 100)
  ctx.fillStyle = colors[theme]
  ctx.strokeStyle = 'white'
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.beginPath()
  // Scalloped silhouette around the entire detection rectangle.
  for (let i = 0; i <= 224; i++) {
    const a = (i * Math.PI) / 112
    const u = Math.cos(a),
      v = Math.sin(a)
    const radius = (62.5 + 3.6 * (1 + Math.sin(12 * a + theme))) / Math.pow(u ** 4 + v ** 4, 0.25)
    ctx.lineTo(radius * u, radius * v)
  }
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  ctx.rotate(theme % 2 ? 0.14 : -0.14)
  ctx.fillStyle = ctx.strokeStyle = '#22202c'
  ctx.lineCap = 'round'
  ctx.lineWidth = 5
  for (const side of [-1, 1]) {
    ctx.beginPath()
    if (theme === 2 && side === 1) {
      ctx.moveTo(29, -21)
      ctx.lineTo(14, -13)
      ctx.lineTo(29, -6)
      ctx.stroke()
    } else if (theme === 1) {
      ctx.arc(side * 21, -9, 9, Math.PI + 0.18, Math.PI * 2 - 0.18)
      ctx.stroke()
    } else {
      ctx.ellipse(side * 18, -14, 5.5, 12, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.beginPath()
  ctx.arc(0, 3, 29, 0.29, Math.PI - 0.29)
  ctx.stroke()
  ctx.restore()
}

export function paintCovers(
  ctx: CanvasRenderingContext2D,
  masks: Mask[],
  choices: Answers,
  audience: Audience,
  style: Cover
) {
  let index = -1
  for (const m of masks) {
    if (m.kind === 'Face') index++
    if (canShow(m, choices, audience)) continue
    // Always paint an opaque rectangle before any optional decorative shape.
    ctx.fillStyle = m.kind === 'Face' && style === 'Stickers' ? colors[index % colors.length] : '#1b1924'
    ctx.fillRect(m.x, m.y, m.w, m.h)
    if (m.kind === 'Face' && style === 'Stickers') sticker(ctx, m, index)
  }
}

export function groupImage(
  source: HTMLCanvasElement,
  masks: Mask[],
  choices: Answers,
  audience: Audience,
  style: Cover,
  output?: HTMLCanvasElement
) {
  const ctx = output?.getContext('2d', { alpha: false }) ?? canvasOf(source.width, source.height)
  if (ctx.canvas.width !== source.width) ctx.canvas.width = source.width
  if (ctx.canvas.height !== source.height) ctx.canvas.height = source.height
  ctx.drawImage(source, 0, 0)
  paintCovers(ctx, masks, choices, audience, style)
  return ctx.canvas
}

// Reference render has *no access* to the original. Even if the detector
// misses a face on the second pass, the PNG must contain the intended opaque
// pixels throughout every known private rectangle. Compare all four channels.
export function checkCoverage(
  output: HTMLCanvasElement,
  masks: Mask[],
  choices: Answers,
  audience: Audience,
  style: Cover
) {
  const actual = output.getContext('2d', { willReadFrequently: true })!
  const ref = canvasOf(output.width, output.height)
  ref.fillStyle = '#ff00cc'
  ref.fillRect(0, 0, output.width, output.height)
  paintCovers(ref, masks, choices, audience, style)
  try {
    for (const m of masks) {
      if (canShow(m, choices, audience)) continue
      const { x, y, w, h } = m
      if (x < 0 || y < 0 || w < 1 || h < 1 || x + w > output.width || y + h > output.height) return false
      for (let offset = 0; offset < h; offset += 256) {
        const rows = Math.min(h - offset, 256)
        const a = new Uint32Array(actual.getImageData(x, y + offset, w, rows).data.buffer)
        const b = new Uint32Array(ref.getImageData(x, y + offset, w, rows).data.buffer)
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
      }
    }
    return true
  } finally {
    ref.canvas.width = 0
  }
}

export type CopyCheck = {
  url: string
  audience: Audience
  covered: number
  visible: number
  failed: string[]
  unexpected: Hit[]
  missing: number
  opaque: boolean
  clean: boolean
}

export async function checkCopy(
  source: HTMLCanvasElement,
  masks: Mask[],
  choices: Answers,
  audience: Audience,
  style: Cover,
  failed: string[]
): Promise<CopyCheck> {
  const allowed = masks.filter((m) => canShow(m, choices, audience))
  const image = groupImage(source, masks, choices, audience, style)
  const blob = await encode(image, 'png')
  image.width = 0
  const clean = checkMetadata(await blob.arrayBuffer())
  const { source: output } = await decode(blob)
  const opaque =
    output.width === source.width &&
    output.height === source.height &&
    checkCoverage(output, masks, choices, audience, style)
  const result = await scan(output)
  const unexpected = unexpectedHits(result.hits, allowed)
  output.width = 0
  return {
    url: URL.createObjectURL(blob),
    audience,
    visible: allowed.length,
    covered: masks.length - allowed.length,
    unexpected,
    missing: allowed.length - (result.hits.length - unexpected.length),
    failed: [...new Set([...failed, ...result.failed])],
    opaque,
    clean,
  }
}
