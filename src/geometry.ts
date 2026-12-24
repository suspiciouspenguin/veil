export type Rect = { x: number; y: number; w: number; h: number }
export type Kind = 'Face' | 'Text' | 'Email' | 'Number' | 'QR code' | 'Barcode' | 'Manual'
export type Hit = Rect & { kind: Kind; score?: number }
export type Mask = Hit & { id: string; enabled: boolean }
export type Style = 'Pixelate' | 'Blur' | 'Solid'
export type Edits = { masks: Mask[]; strength: number; style: Style }

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

export function padded(r: Rect, width: number, height: number, dx: number, dy = dx): Rect {
  const x = clamp(Math.floor(r.x - dx), 0, width - 1)
  const y = clamp(Math.floor(r.y - dy), 0, height - 1)
  return {
    x,
    y,
    w: clamp(Math.ceil(r.x + r.w + dx), x + 1, width) - x,
    h: clamp(Math.ceil(r.y + r.h + dy), y + 1, height) - y,
  }
}

export function intersection(a: Rect, b: Rect) {
  return (
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  )
}

export function suppressDuplicates(hits: Hit[]) {
  const result: Hit[] = []
  for (const h of [...hits].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))) {
    if (
      !result.some((r) => {
        const shared = intersection(h, r)
        return shared > 0.32 * (h.w * h.h + r.w * r.h - shared)
      })
    )
      result.push(h)
  }
  return result.sort((a, b) => a.x - b.x)
}

export function label(m: Mask, masks: Mask[]) {
  const group = masks.filter((other) => other.kind === m.kind)
  return (
    (m.kind === 'Manual' ? 'Custom mask' : m.kind) +
    ' ' +
    String(group.findIndex((other) => m.id === other.id) + 1).padStart(2, '0')
  )
}

let nextMaskId = 0
export function asMask(hit: Hit): Mask {
  return { ...hit, id: String(++nextMaskId), enabled: true }
}

// A failed second detector pass should never hide the fact that a known area
// was deliberately left visible. Keep those findings even without a second hit.
export function residuals(hits: Hit[], masks: Mask[]) {
  const exposed = masks.filter(
    (m) =>
      !m.enabled &&
      m.kind !== 'Manual' &&
      !masks.some((other) => other.enabled && intersection(m, other) === m.w * m.h)
  )
  return [...hits, ...exposed.filter((m) => !hits.some((h) => intersection(m, h) > 0.4 * m.w * m.h))]
}

export function coverAll(edits: Edits, findings: Hit[]): Edits {
  const masks = edits.masks.map((m) => ({ ...m, enabled: true }))
  for (const hit of findings) {
    if (!masks.some((m) => intersection(hit, m) >= 0.98 * hit.w * hit.h)) {
      masks.push(asMask(hit))
    }
  }
  return { ...edits, masks, style: 'Solid' }
}
