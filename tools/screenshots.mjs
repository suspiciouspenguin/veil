import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const button = (name) => page.getByRole('button', { name, exact: true })
const save = async (name) => {
  await page.mouse.move(0, 0)
  await page.waitForTimeout(350)
  await page.screenshot({ path: 'submission/screenshots/' + name + '.png', fullPage: true })
}
await mkdir('submission/screenshots', { recursive: true })
await page.goto('http://127.0.0.1:4173/')
await page.waitForSelector('.person-row')
await save('01-public')
await button('Group chat').click()
await save('02-group')
await button('Check and export').click()
await page.locator('.copy-check').nth(1).waitFor()
await save('03-both-copies')
await button('Close').click()
await button('Collect choices').click()
await save('04-choice')
await button('Close').click()
await button('Redact').click()

await page.waitForSelector('.mask')
await save('06-editor')
await button('Compare').click()
await page.getByLabel('Compare original with edited photo').fill('36')

await button('Done comparing').click()
await page.getByLabel('Mask strength').fill('50')
await button('Export image').click()
await page.getByText(/3 faces are still detectable/).waitFor()
await save('07-weak-masks')
await button('Try stronger masks').click()
await page.getByText('No detections on re-scan').waitFor()
await save('08-recheck')
await button('Close').click()
await button('Sample images').click()
await page.locator('.popup button').nth(1).click()
await page.getByRole('switch', { name: 'Email 01' }).waitFor()
await save('09-event-pass')
await page.setViewportSize({ width: 390, height: 844 })
await page.goto('http://127.0.0.1:4173/')
await page.reload()
await page.waitForSelector('.person-row')
await save('05-mobile')

// Devpost cover composed from the editor's live masked canvas and logo.
await page.setViewportSize({ width: 1440, height: 960 })
await page.waitForTimeout(300)
await page.evaluate(() => {
  const box = document.querySelector('.group-frame')
  const tile = document.createElement('main')
  const image = document.createElement('img')
  image.src = box.querySelector('canvas').toDataURL()
  tile.append(image)
  tile.insertAdjacentHTML(
    'beforeend',
    '<div class="veil"><div class="wordmark"><img src="./veil.svg"/>Veil</div><p>One photo. Two audiences. Everyone chooses.</p></div>'
  )
  document.body.replaceChildren(tile)
})
await page.addStyleTag({
  content: `
  main,main>img{position:relative;width:1440px;height:960px}
  .mask{--length:24px}.number{font-size:18px;line-height:33px;padding:0 10px;border-radius:7px;bottom:calc(100% + 10px)}
  .veil{position:absolute;inset:0;background:linear-gradient(transparent 44%,#0b0a1e14 50%,#100e21e6 100%);color:#fff;padding:70px 85px;display:flex;flex-direction:column;justify-content:end}
  .wordmark{display:flex;align-items:center;gap:29px;font:800 154px/1.12 Manrope;letter-spacing:-10px}
  .wordmark img{width:166px;filter:brightness(0) invert(1)}
  .veil p{margin-top:21px;font-size:50px;font-weight:570;letter-spacing:-2px}
`,
})
await page.waitForTimeout(320)
await page.screenshot({ path: 'submission/cover.png' })
await browser.close()
