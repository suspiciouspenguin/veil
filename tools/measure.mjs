// Repeatable demonstration on one fixture, not a population accuracy estimate.
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:4173/#editor')
  await page.waitForSelector('.mask')
  const button = (name) => page.getByRole('button', { name, exact: true })
  const rows = ['fixture,format,style,strength,original_regions,export_findings']
  for (const style of ['Pixelate', 'Blur', 'Solid']) {
    await button(style).click()
    for (const strength of style === 'Solid' ? [null] : [25, 50, 60, 65, 70, 75, 80, 90, 100]) {
      if (strength) await page.getByLabel('Mask strength').fill(String(strength))
      const before = await page.getByRole('switch', { checked: true }).count()
      await button('Export image').click()
      await page.waitForSelector('.proof img')
      if (await page.getByText(/Incomplete scan|Metadata check failed/).count())
        throw new Error('Incomplete scan')
      const count = await page.locator('.proof i').count()
      rows.push(['street-friends.jpg', 'PNG', style, strength, before, count].join(','))
      console.log(rows.at(-1))
      await button('Close').click()
    }
  }
  await writeFile('submission/measurements.csv', rows.join('\n') + '\n')
  console.log('Chromium ' + browser.version())
} finally {
  await browser.close()
}
