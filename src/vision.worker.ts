import * as ort from 'onnxruntime-web/wasm'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { padded, suppressDuplicates, type Hit, type Rect } from './geometry'

const side = 640
let session: Promise<ort.InferenceSession> | undefined

function initialize(base: string) {
  ort.env.wasm.numThreads = 1
  ort.env.logLevel = 'error'
  if (import.meta.env.DEV) ort.env.wasm.wasmPaths = base + 'engine/'
  prepareZXingModule({ overrides: { locateFile: () => base + 'engine/zxing_reader.wasm' } })
  return ort.InferenceSession.create(base + 'models/yunet.onnx', { executionProviders: ['wasm'] })
}

// YuNet's 2023 model expects planar BGR pixel values in a 640px square.
// Decode the three stride heads and invert letterboxing into source coordinates.
async function detectTile(net: ort.InferenceSession, source: ImageBitmap, tile: Rect) {
  const ctx = new OffscreenCanvas(side, side).getContext('2d')!
  const scale = side / Math.max(tile.w, tile.h)
  const dx = (side - tile.w * scale) / 2
  const dy = (side - tile.h * scale) / 2
  ctx.drawImage(source, tile.x, tile.y, tile.w, tile.h, dx, dy, tile.w * scale, tile.h * scale)
  const rgba = ctx.getImageData(0, 0, side, side).data
  const plane = side * side
  const data = new Float32Array(3 * plane)
  for (let i = 0; i < plane; i++) {
    data[i] = rgba[4 * i + 2]
    data[plane + i] = rgba[4 * i + 1]
    data[2 * plane + i] = rgba[4 * i]
  }
  const results = await net.run({ input: new ort.Tensor('float32', data, [1, 3, side, side]) })
  const hits: Hit[] = []
  for (const stride of [8, 16, 32]) {
    const cells = side / stride
    const cls = results['cls_' + stride].data as Float32Array
    const obj = results['obj_' + stride].data as Float32Array
    const box = results['bbox_' + stride].data as Float32Array
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(cls[i] * obj[i])
      if (score < 0.65) continue
      const cx = tile.x + (((i % cells) + box[4 * i]) * stride - dx) / scale
      const cy = tile.y + ((Math.floor(i / cells) + box[4 * i + 1]) * stride - dy) / scale
      const w = (Math.exp(box[4 * i + 2]) * stride) / scale
      const h = (Math.exp(box[4 * i + 3]) * stride) / scale
      if (cx < tile.x || cy < tile.y || cx >= tile.x + tile.w || cy >= tile.y + tile.h) continue
      // Reject faces truncated at internal crop edges that the full-frame pass covers.
      if (
        (tile.x && cx - w / 2 < tile.x) ||
        (tile.y && cy - h / 2 < tile.y) ||
        (tile.x + tile.w < source.width && cx + w / 2 > tile.x + tile.w) ||
        (tile.y + tile.h < source.height && cy + h / 2 > tile.y + tile.h)
      )
        continue
      hits.push({ kind: 'Face', score, x: cx - w / 2, y: cy - h / 2, w, h })
    }
  }
  return hits
}

async function faces(source: ImageBitmap, base: string) {
  const net = await (session ??= initialize(base))
  const { width, height } = source
  const hits = await detectTile(net, source, { x: 0, y: 0, w: width, h: height })
  // Overlapping crops give smaller faces a second chance at a larger scale.
  if (Math.max(width, height) > 1000) {
    const w = Math.ceil(width * 0.6),
      h = Math.ceil(height * 0.6)
    for (const x of [0, width - w])
      for (const y of [0, height - h]) hits.push(...(await detectTile(net, source, { x, y, w, h })))
  }
  return suppressDuplicates(hits).map((r) => ({
    ...r,
    ...padded(r, width, height, r.w * 0.13, r.h * 0.075),
  }))
}

async function codes(source: ImageBitmap): Promise<Hit[]> {
  const scale = Math.min(1, 2200 / Math.max(source.width, source.height))
  const w = Math.round(source.width * scale),
    h = Math.round(source.height * scale)
  const ctx = new OffscreenCanvas(w, h).getContext('2d')!
  ctx.drawImage(source, 0, 0, w, h)
  const results = await readBarcodes(ctx.getImageData(0, 0, w, h), { minLineCount: 4 })
  return results
    .filter((r) => r.isValid)
    .map((r) => {
      const points = Object.values(r.position)
      const xs = points.map((p) => p.x / scale),
        ys = points.map((p) => p.y / scale)
      const x = Math.min(...xs),
        y = Math.min(...ys)
      const box = { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
      return {
        kind: r.symbology === 'QRCode' ? 'QR code' : 'Barcode',
        ...padded(box, source.width, source.height, Math.max(6, 0.055 * Math.max(box.w, box.h))),
      }
    })
}

self.onmessage = async ({ data }: MessageEvent<{ base: string; source: ImageBitmap; id: number }>) => {
  const { base, source, id } = data
  const [people, symbols] = await Promise.allSettled([faces(source, base), codes(source)])
  source.close()
  const failed = []
  if (people.status === 'rejected') {
    failed.push('faces')
    session = undefined
  }
  if (symbols.status === 'rejected') failed.push('codes')
  self.postMessage({
    id,
    failed,
    hits: [
      ...(people.status === 'fulfilled' ? people.value : []),
      ...(symbols.status === 'fulfilled' ? symbols.value : []),
    ],
  })
}
