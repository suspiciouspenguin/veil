import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import exifr from 'exifr'
import { checkMetadata } from '../src/metadata'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function load(page: Page) {
  await page.goto('/#editor')
  await expect(page.getByRole('switch')).toHaveCount(3)
}

test('weak masks remain detectable, automatic repair rechecks bytes and removes GPS', async ({
  page,
}) => {
  await load(page)
  await expect(page.getByText('Location data detected')).toBeVisible()
  await page.getByLabel('Mask strength').fill('50')
  await button(page, 'Export image').click()
  await expect(page.getByText(/3 faces are still detectable/)).toBeVisible()
  await expect(button(page, 'Download PNG')).toBeDisabled()
  await button(page, 'Try stronger masks').click()
  await expect(page.getByText('No detections on re-scan')).toBeVisible()
  await expect(page.locator('.trials')).toContainText('0 hits')
  for (const format of ['PNG', 'JPEG']) {
    if (format === 'JPEG') await button(page, format).click()
    const event = page.waitForEvent('download')
    await button(page, 'Download ' + format).click()
    const file = await event
    const data = await readFile(await file.path())
    expect(checkMetadata(Uint8Array.from(data).buffer)).toBeTruthy()
    const tags = await exifr.parse(data)
    expect(tags?.latitude).toBeUndefined()
    expect(tags?.Model).toBeUndefined()
    const bytes = await page
      .locator('.proof img')
      .evaluate(async (img) =>
        Array.from(
          new Uint8Array(await (await fetch((img as HTMLImageElement).src)).arrayBuffer()).slice(0, 64)
        )
      )
    expect([...data.subarray(0, 64)]).toEqual(bytes)
    expect(data.byteLength).toBe(
      await page
        .locator('.proof img')
        .evaluate(async (img) => (await (await fetch((img as HTMLImageElement).src)).blob()).size)
    )
  }
})
test('human review, undo, comparison, manual masks and solid repair', async ({ page }) => {
  await load(page)
  const face = page.getByRole('switch').first()
  await face.click()
  await expect(face).toHaveAttribute('aria-checked', 'false')
  await button(page, 'Undo').click()
  await expect(face).toHaveAttribute('aria-checked', 'true')
  await button(page, 'Redo').click()
  await button(page, 'Compare').click()
  await page.getByLabel('Compare original with edited photo').fill('20')
  await button(page, 'Done comparing').click()
  await button(page, 'Draw mask').click()
  const r = (await page.locator('.frame:visible').boundingBox())!
  await page.mouse.move(r.x + 20, r.y + 40)
  await page.mouse.down()
  await page.mouse.move(r.x + 115, r.y + 100)
  await page.mouse.up()
  await expect(page.getByRole('switch')).toHaveCount(4)
  await button(page, 'Delete Custom mask 01').click()
  await expect(page.getByRole('switch')).toHaveCount(3)
  await button(page, 'Export image').click()
  await expect(page.locator('.proof i')).toHaveCount(1)
  await button(page, 'Cover all with solid & recheck').click()
  await expect(page.getByText('No detections on re-scan')).toBeVisible()
  await expect(page.getByText('3 of 3 masks applied')).toBeVisible()
})
test('offline reload, real file input, text and QR recognition, no off-origin requests', async ({
  page,
  context,
}) => {
  const unexpected: string[] = []
  context.on('request', (r) => {
    if (
      r.method() !== 'GET' ||
      (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:4192/'))
    )
      unexpected.push(r.url())
  })
  await load(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('switch')).toHaveCount(3)
  await page.getByLabel('Choose image').setInputFiles('public/samples/event-pass.png')
  for (const name of ['QR code 01', 'Text 01', 'Email 01', 'Number 01', 'Number 02']) {
    await expect(page.getByRole('switch', { name })).toHaveAttribute('aria-checked', 'true')
  }
  await expect(button(page, 'Solid')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Export image').click()
  await expect(button(page, 'Download PNG')).toBeEnabled()
  expect(unexpected).toEqual([])
})
test('model failure is reported and blocks an unchecked download', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.route('**/models/yunet.onnx', (r) => r.abort())
  await page.goto('/#editor')
  await expect(page.getByText(/Couldn’t scan faces/)).toBeVisible()
  await button(page, 'Export image').click()
  await expect(page.getByText(/Incomplete scan for faces/)).toBeVisible()
  await expect(button(page, 'Download PNG')).toBeDisabled()
  await context.close()
})
test('phone layout, manual controls and invalid upload', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await load(page)
  await button(page, 'Unmask all').click()
  await button(page, 'Undo').click()
  await expect(page.getByRole('switch').first()).toHaveAttribute('aria-checked', 'true')
  await page
    .getByLabel('Choose image')
    .setInputFiles({ name: 'bad.png', buffer: Buffer.from('broken'), mimeType: 'image/png' })
  await expect(page.getByRole('alert')).toContainText('Could not read')
  await button(page, 'Dismiss').click()
  await button(page, 'Export image').click()
  await expect(button(page, 'Download PNG')).toBeEnabled()
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375)
  expect(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})
