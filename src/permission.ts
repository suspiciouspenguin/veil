import { intersection, type Hit, type Mask } from './geometry.ts'

export type Answer = 'pending' | 'none' | 'chat' | 'both'
export type Audience = 'chat' | 'public'
export type Answers = Record<string, Answer>
export type Cover = 'Stickers' | 'Solid'

export const scopes = [
  { id: 'none', label: 'Keep me covered', detail: 'Hide my face in both copies.' },
  { id: 'chat', label: 'Group chat only', detail: 'Show me in the group chat. Cover me in public.' },
  { id: 'both', label: 'Both versions', detail: 'Show me in the group chat and the public post.' },
] as const

export const audienceNames = { chat: 'Group chat', public: 'Public post' }

export function canShow(mask: Mask, choices: Answers, audience: Audience) {
  const answer = choices[mask.id]
  return mask.kind === 'Face' && (answer === 'both' || (answer === 'chat' && audience === 'chat'))
}

// A detector box can shift after rendering. Match a visible face at most once.
// Unknown, duplicate and non-face hits need a second look.
export function unexpectedHits(hits: Hit[], allowed: Mask[]) {
  const available = new Set(allowed)
  return hits.filter((h) => {
    if (h.kind !== 'Face') return true
    let best: Mask | undefined
    let overlap = 0.5
    for (const m of available) {
      const shared = intersection(m, h)
      const iou = shared / (m.w * m.h + h.w * h.h - shared)
      if (iou > overlap) {
        overlap = iou
        best = m
      }
    }
    if (!best) return true
    available.delete(best)
    return false
  })
}

const usedCodes = new Set<string>()
export function inviteCodes() {
  const codes = new Set<string>()
  while (codes.size < scopes.length) {
    const value = crypto.getRandomValues(new Uint32Array(1))[0]
    const code = String(100000 + (value % 900000))
    if (!usedCodes.has(code)) {
      codes.add(code)
      usedCodes.add(code)
    }
  }
  return [...codes]
}

export function parseInvite(hash: string) {
  const match = /^#answer=(\d{1,4})-([1-9]\d{5})-([1-9]\d{5})-([1-9]\d{5})$/.exec(hash)
  if (!match || !Number(match[1]) || new Set(match.slice(2)).size !== 3) return null
  return { number: Number(match[1]), codes: match.slice(2) }
}
