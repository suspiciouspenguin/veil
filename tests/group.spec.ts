import { test, expect, type Page } from '@playwright/test'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { readFile } from 'node:fs/promises'
import { checkMetadata } from '../src/metadata'

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function first(p: Page) {
  await p.goto('/')
  await expect(p.locator('.person-row')).toHaveCount(3)
}
async function choose(p: Page, index: number, choice: string) {
  await btn(p, 'Choose for Person 0' + index).click()
  await p.locator('.options button').filter({ hasText: choice }).click()
  await btn(p, 'Confirm choice').click()
}
test('a fresh photo has no assumed answers, and changing a response updates both PNGs', async ({
  page,
}) => {
  await first(page)
  await page.getByLabel('Choose image').setInputFiles('public/samples/street-friends.jpg')
  await expect(page.getByText('0/3')).toBeVisible()
  await expect(page.locator('.audience-stats')).toContainText('0 visible')
  await choose(page, 1, 'Group chat only')
  await choose(page, 2, 'Both versions')
  await expect(page.getByText('No answer yet')).toHaveCount(1)
  await expect(page.locator('.audience-stats')).toContainText('1 visible')
  await btn(page, 'Group chat').click()
  await expect(page.locator('.audience-stats')).toContainText('2 visible')
  await btn(page, 'Check and export').click()
  await expect(page.getByText('No unexpected detections')).toHaveCount(2)
  for (const [i, label] of ['group chat', 'public post'].entries()) {
    const download = btn(page, 'Download ' + label)
    await expect(download).toBeDisabled()
    await page.getByRole('checkbox').nth(i).check()
    const downloadPromise = page.waitForEvent('download')
    await download.click()
    const file = await downloadPromise
    expect(file.suggestedFilename()).toBe(i ? 'veil-public-post.png' : 'veil-group-chat-only.png')
    expect(checkMetadata(Uint8Array.from(await readFile(await file.path())).buffer)).toBe(true)
  }
  await btn(page, 'Close').click()
  await choose(page, 2, 'Keep me covered')
  await expect(page.locator('.audience-stats')).toContainText('1 visible')
  await btn(page, 'Public post').click()
  await expect(page.locator('.audience-stats')).toContainText('0 visible')
  await btn(page, 'Check and export').click()
  await expect(page.getByText('No unexpected detections')).toHaveCount(2)
  await expect(page.locator('.copy-check').nth(1)).toContainText('3 regions')
})
test('two browser contexts exchange a QR response without sending a photo', async ({
  page,
  browser,
}) => {
  await first(page)
  await btn(page, 'Collect choices').click()
  await btn(page, 'Answer on another phone').click()
  const url = await page.locator('.by-phone a').getAttribute('href')
  expect(url).toMatch(/\/#answer=1-\d{6}-\d{6}-\d{6}$/)
  await expect(page.locator('.by-phone img')).toHaveAttribute('src', /^data:image\/png/)
  prepareZXingModule({
    overrides: { wasmBinary: Uint8Array.from(await readFile('public/engine/zxing_reader.wasm')).buffer },
  })
  const qr = await page.locator('.by-phone img').evaluate((img) => {
    const source = img as HTMLImageElement
    const canvas = document.createElement('canvas')
    canvas.width = source.naturalWidth
    canvas.height = source.naturalHeight
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(source, 0, 0)
    return {
      data: [...ctx.getImageData(0, 0, canvas.width, canvas.height).data],
      width: canvas.width,
      height: canvas.height,
    }
  })
  const decoded = await readBarcodes({
    ...qr,
    data: new Uint8ClampedArray(qr.data),
    colorSpace: 'srgb',
  } as ImageData)
  expect(decoded[0].text).toBe(url)
  const guest = await browser.newPage({ viewport: { width: 375, height: 800 }, serviceWorkers: 'block' })
  const requests: string[] = []
  guest.on('request', (r) => requests.push(r.method() + ' ' + r.url()))
  await guest.goto(url!)
  await guest.locator('.options button').nth(1).click()
  await btn(guest, 'Confirm choice').click()
  const code = (await guest.locator('output').textContent())!
  expect(
    requests.some((r) => r.includes('street-friends') || r.includes(code) || !r.startsWith('GET '))
  ).toBe(false)
  await page.locator('#number-code').fill('000000')
  await btn(page, 'Apply').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.locator('#number-code').fill(code)
  await btn(page, 'Apply').click()
  await expect(page.getByText('1/3')).toBeVisible()
  await expect(page.locator('.person-row').first()).toContainText('Group chat only')
  await btn(page, 'Ask next person').click()
  await btn(page, 'Answer on another phone').click()
  await page.locator('#number-code').fill(code)
  await btn(page, 'Apply').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await guest.close()
})
test('mobile review and manual covers survive switching audiences', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await first(page)
  await btn(page, 'Draw cover').click()
  const photo = (await page.locator('.group-frame').boundingBox())!
  await page.mouse.move(photo.x + 12, photo.y + 10)
  await page.mouse.down()
  await page.mouse.move(photo.x + 50, photo.y + 40)
  await page.mouse.up()
  await expect(page.locator('.undo-extra')).toBeVisible()
  await btn(page, 'Solid').click()
  await btn(page, 'Group chat').click()
  await btn(page, 'Check and export').click()
  await expect(page.locator('.copy-check')).toHaveCount(2)
  await expect(page.locator('.copy-check').first()).toContainText('2 regions')
  await expect(page.locator('.copy-check').last()).toContainText('3 regions')
  expect(await page.locator('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
})
test('failed face model cannot produce a checked group download', async ({ browser }) => {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  await page.route('**/models/yunet.onnx', (r) => r.abort())
  await page.goto('/')
  await expect(page.getByText(/Scan incomplete for faces/)).toBeVisible()
  await expect(btn(page, 'Check and export')).toBeDisabled()
})

test('a failed import preserves existing choices and covers in the group workspace', async ({
  page,
}) => {
  await first(page)
  await choose(page, 1, 'Keep me covered')
  await btn(page, 'Draw cover').click()
  const box = (await page.locator('.group-frame').boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + 60)
  await page.mouse.up()
  await page
    .getByLabel('Choose image')
    .setInputFiles({ name: 'bad.jpg', buffer: Buffer.from('broken'), mimeType: 'image/jpeg' })
  await expect(page.getByRole('alert')).toContainText('Could not read')
  await expect(page.locator('.undo-extra')).toBeVisible()
  await expect(page.getByText('1/3')).toBeVisible()
  await expect(page.locator('.person-row').first()).toContainText('Keep covered')
  await expect(page.locator('.audience-stats')).toContainText('0 visible')
})
