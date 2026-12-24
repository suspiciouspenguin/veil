import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  asMask,
  coverAll,
  intersection,
  padded,
  residuals,
  suppressDuplicates,
  type Hit,
} from '../src/geometry.ts'
import { checkMetadata } from '../src/metadata.ts'

const a: Hit = { kind: 'Face', x: 20, y: 15, w: 45, h: 55, score: 0.9 }
const b: Hit = { ...a, x: 21, score: 0.91 }
const c: Hit = { ...a, x: 115 }

test('crop overlaps keep the better detection and independent faces', () => {
  assert.deepEqual(suppressDuplicates([c, b, a]), [b, c])
  assert.equal(intersection(a, c), 0)
})
test('mask padding covers the original and clamps to image edges', () => {
  assert.deepEqual(padded(a, 80, 80, 22), { x: 0, y: 0, w: 80, h: 80 })
  assert.deepEqual(padded(b, 100, 100, 2.5, 2.5), { x: 18, y: 12, w: 51, h: 61 })
})
test('remember uncovered regions, without doubling later hits', () => {
  const exposed = { ...asMask(a), enabled: false }
  assert.deepEqual(residuals([], [exposed]), [exposed])
  assert.deepEqual(residuals([b], [exposed]), [b])
  assert.deepEqual(residuals([], [exposed, asMask(a)]), [])
})
test('repair enables masks and adds new detections', () => {
  const result = coverAll(
    { style: 'Pixelate', strength: 60, masks: [{ ...asMask(a), enabled: false }] },
    [a, c]
  )
  assert.equal(result.style, 'Solid')
  assert.equal(result.masks.length, 2)
  assert.ok(result.masks.every((m) => m.enabled))
})
test('reject truncated metadata and suspicious JPEG & PNG segments', () => {
  const jpeg = (tag: number) =>
    Uint8Array.from([255, 216, 255, tag, 0, 4, 0, 0, 255, 218, 0, 0, 255, 217]).buffer
  for (const tag of [0xe1, 0xed, 0xfe]) assert.equal(checkMetadata(jpeg(tag)), false)
  assert.equal(checkMetadata(new ArrayBuffer(4)), false)
  const png = Uint8Array.from([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 101, 88, 73, 102, 0, 0, 0, 0, 0, 0, 0, 0, 73, 69, 78,
    68, 0, 0, 0, 0,
  ])
  assert.equal(checkMetadata(png.buffer), false)
})

import { canShow, unexpectedHits, parseInvite } from '../src/permission.ts'

test('only explicit scope matches expose a face, and a non-face always stays covered', () => {
  const face = asMask(a),
    text = asMask({ ...a, kind: 'Text' })
  assert.equal(canShow(face, {}, 'chat'), false)
  assert.equal(canShow(face, { [face.id]: 'chat' }, 'public'), false)
  assert.equal(canShow(face, { [face.id]: 'chat' }, 'chat'), true)
  assert.equal(canShow(face, { [face.id]: 'both' }, 'public'), true)
  assert.equal(canShow(text, { [text.id]: 'both' }, 'public'), false)
})

test('each shared face can account for only one second-pass result', () => {
  const code: Hit = { ...a, kind: 'QR code' }
  assert.deepEqual(unexpectedHits([a, b, code, c], [asMask(a)]), [b, code, c])
})
test('reject invalid QR routes, repeated codes and appended payloads', () => {
  assert.equal(parseInvite('#answer=1-123456-123456-345678'), null)
  assert.equal(parseInvite('#answer=2-987654-123456-345678?name=photo'), null)
  assert.equal(parseInvite('#answer=0-987654-123456-345678'), null)
  assert.equal(parseInvite('#answer=1-987654-123456-345678')?.number, 1)
})
