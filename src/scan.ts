import { createWorker, OEM, PSM } from 'tesseract.js'
import { intersection, padded, type Hit } from './geometry'
import { canvasOf } from './pixels'

export type Scan = { hits: Hit[]; failed: string[] }
const base = new URL('./', document.baseURI).href
const assets = base + 'engine/'
let vision: Worker | undefined
let ocr: ReturnType<typeof createWorker> | undefined
let seq = 0

async function findObjects(source: HTMLCanvasElement): Promise<Scan> {
  const worker = (vision ??= new Worker(new URL('./vision.worker.ts', import.meta.url), {
    type: 'module',
  }))
  const bitmap = await createImageBitmap(source)
  const id = ++seq
  return new Promise((resolve, reject) => {
    function finish() {
      clearTimeout(timer)
      worker.removeEventListener('message', result)
      worker.removeEventListener('error', fail)
    }
    function result({ data }: MessageEvent<Scan & { id: number }>) {
      if (data.id === id) {
        finish()
        resolve(data)
      }
    }
    function fail() {
      finish()
      worker.terminate()
      if (vision === worker) vision = undefined
      reject(new Error('Vision worker unavailable'))
    }
    const timer = setTimeout(fail, 45000)
    worker.addEventListener('message', result)
    worker.addEventListener('error', fail)
    worker.postMessage({ source: bitmap, base, id }, [bitmap])
  })
}

async function findText(source: HTMLCanvasElement): Promise<Hit[]> {
  const worker = await (ocr ??= createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: assets + 'worker.min.js',
    corePath: assets,
    langPath: assets,
    workerBlobURL: false,
    cacheMethod: 'none',
    errorHandler: () => {},
  }))
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: '150' })
  const { width, height } = source
  const scale = Math.min(2, 1800 / Math.max(width, height))
  const ctx = canvasOf(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
  ctx.drawImage(source, 0, 0, ctx.canvas.width, ctx.canvas.height)
  const { data } = await worker.recognize(ctx.canvas, {}, { blocks: true, text: false })
  const hits: Hit[] = []
  for (const block of data.blocks ?? [])
    for (const paragraph of block.paragraphs) {
      for (const { text, confidence, bbox } of paragraph.lines) {
        const value = text.trim()
        const email = /\S+@\S+/.test(value)
        const number = value.replace(/\D/g, '').length >= 4
        // Drop noise, but accept lower-confidence contact and numeric strings.
        if (value.replace(/[^A-Za-z0-9]/g, '').length < 3 || confidence < (email || number ? 37 : 72))
          continue
        const r = {
          x: bbox.x0 / scale,
          y: bbox.y0 / scale,
          w: (bbox.x1 - bbox.x0) / scale,
          h: (bbox.y1 - bbox.y0) / scale,
        }
        hits.push({
          kind: email ? 'Email' : number ? 'Number' : 'Text',
          ...padded(r, width, height, Math.max(3, r.h * 0.22)),
          score: confidence / 100,
        })
      }
    }
  return hits
}

export async function scan(source: HTMLCanvasElement): Promise<Scan> {
  let timer: number | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('Text scan timed out')), 45000)
  })
  const [objects, lines] = await Promise.allSettled([
    findObjects(source),
    Promise.race([findText(source), deadline]),
  ])
  clearTimeout(timer)
  const result: Scan =
    objects.status === 'fulfilled' ? objects.value : { failed: ['faces', 'codes'], hits: [] }
  if (lines.status === 'rejected') {
    result.failed.push('text')
    ocr?.then((w) => w.terminate()).catch(() => {})
    ocr = undefined
  } else {
    for (const line of lines.value) {
      if (
        !result.hits.some(
          (h) =>
            (h.kind === 'Barcode' || h.kind === 'QR code') &&
            intersection(h, line) > 0.65 * line.w * line.h
        )
      )
        result.hits.push(line)
    }
  }
  return result
}
