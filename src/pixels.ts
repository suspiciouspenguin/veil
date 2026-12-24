import { parse } from 'exifr'
import type { Edits, Rect } from './geometry'

export type Picture = {
  source: HTMLCanvasElement
  name: string
  bytes: number
  sample: boolean
  scaled: boolean
  metadata: 'GPS found' | 'EXIF found' | 'None found' | 'Unknown'
}

export function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('This browser could not create an image canvas.')
  return ctx
}

export async function decode(file: Blob) {
  const img = await createImageBitmap(file)
  const k = Math.min(
    1,
    4096 / Math.max(img.width, img.height),
    Math.sqrt(12000000 / (img.width * img.height))
  )
  const ctx = canvasOf(Math.max(1, Math.floor(img.width * k)), Math.max(1, Math.floor(img.height * k)))
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height)
  img.close()
  return { source: ctx.canvas, scaled: k < 1 }
}

export async function readPicture(file: Blob, name: string, sample: boolean): Promise<Picture> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error('Choose a JPG, PNG or WebP image.')
  if (file.size > 32 * 1024 * 1024) throw new Error('Choose an image under 32 MB.')
  const image = await decode(file).catch(() => {
    throw new Error('Could not read the image. Try another file.')
  })
  let metadata: Picture['metadata']
  try {
    const tags = await parse(file, { tiff: true, exif: true, gps: true })
    metadata =
      tags?.GPSLatitude != null || tags?.GPSLongitude != null || tags?.latitude != null
        ? 'GPS found'
        : tags && Object.keys(tags).length
          ? 'EXIF found'
          : 'None found'
  } catch {
    metadata = 'Unknown'
  }
  return { ...image, bytes: file.size, name, sample, metadata }
}

function obscure(ctx: CanvasRenderingContext2D, { x, y, w, h }: Rect, edits: Edits) {
  if (edits.style === 'Solid') {
    ctx.fillStyle = '#14151b'
    ctx.fillRect(x, y, w, h)
    return
  }
  const blur = edits.style === 'Blur'
  const cells = Math.round(4 + 29 * Math.pow((101 - edits.strength) / 100, 1.5))
  const blockSize = Math.max(2, Math.min(w, h) / cells)
  const tiny = canvasOf(Math.max(1, Math.floor(w / blockSize)), Math.max(1, Math.floor(h / blockSize)))
  tiny.imageSmoothingQuality = 'high'
  tiny.drawImage(ctx.canvas, x, y, w, h, 0, 0, tiny.canvas.width, tiny.canvas.height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.imageSmoothingEnabled = blur
  // Overwrite the whole region first, including edges. Even browsers without
  // canvas filter support only receive the downsampled pixels here.
  ctx.drawImage(tiny.canvas, x, y, w, h)
  if (blur && 'filter' in ctx) {
    ctx.filter = 'blur(' + Math.max(1, blockSize * 1.15) + 'px)'
    ctx.drawImage(ctx.canvas, x, y, w, h, x, y, w, h)
  }
  ctx.restore()
}

export function render(source: HTMLCanvasElement, edits: Edits, output?: HTMLCanvasElement) {
  const ctx = output?.getContext('2d') ?? canvasOf(source.width, source.height)
  if (ctx.canvas.width !== source.width) ctx.canvas.width = source.width
  if (ctx.canvas.height !== source.height) ctx.canvas.height = source.height
  ctx.drawImage(source, 0, 0)
  for (const r of edits.masks) if (r.enabled) obscure(ctx, r, edits)
  return ctx.canvas
}

export function encode(canvas: HTMLCanvasElement, format: 'png' | 'jpeg') {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))),
      'image/' + format,
      0.94
    )
  })
}

export function fileSize(n: number) {
  return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB'
}
