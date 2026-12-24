import { chromium } from 'playwright'
import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'

const server = await createServer({
  server: { port: 4197, hmr: false, watch: null, strictPort: true, host: '127.0.0.1', open: false },
})
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:4197/')
  await page.waitForSelector('.person-target')
  const rows = await page.evaluate(async () => {
    const { groupImage, checkCoverage } = await import('/src/groupPixels.ts')
    const { scan } = await import('/src/scan.ts')
    const { readPicture, encode, decode } = await import('/src/pixels.ts')
    const { checkMetadata } = await import('/src/metadata.ts')
    const { source } = await readPicture(
      await (await fetch('./samples/street-friends.jpg')).blob(),
      'input.jpg',
      false
    )
    const result = await scan(source)
    if (result.failed.length || result.hits.length !== 3 || result.hits.some((m) => m.kind !== 'Face'))
      throw new Error('Fixture scan changed')
    const masks = result.hits.map((m, i) => ({ ...m, id: String(i), enabled: true }))
    const cases = ['pending', 'none', 'chat', 'both']
    const lines = [
      'left,center,right,audience,style,expected_visible,visible_exact,private_pixels_checked,reference_match,metadata_check,one_pixel_change_rejected',
    ]
    const read = (canvas, r) => canvas.getContext('2d').getImageData(r.x, r.y, r.w, r.h).data
    const before = masks.map((m) => read(source, m))
    for (let i = 0; i < 64; i++)
      for (const audience of ['chat', 'public'])
        for (const style of ['Stickers', 'Solid']) {
          const answers = [cases[i % 4], cases[(i >> 2) % 4], cases[i >> 4]]
          const choices = Object.fromEntries(answers.map((a, j) => [String(j), a]))
          const img = groupImage(source, masks, choices, audience, style)
          const png = await encode(img, 'png')
          img.width = 0
          const { source: out } = await decode(png)
          // Independent expectation, without calling the app's visibility function.
          const visible = answers.map((a) =>
            (audience === 'chat' ? ['chat', 'both'] : ['both']).includes(a)
          )
          let count = 0,
            hidden = 0
          for (const [j, m] of masks.entries()) {
            const after = read(out, m)
            const same = before[j].every((value, k) => value === after[k])
            if (same !== visible[j])
              throw new Error('Wrong disclosure ' + [...answers, audience, style, j])
            if (same) count++
            else hidden += m.w * m.h
          }
          const coverage = checkCoverage(out, masks, choices, audience, style)
          const clean = checkMetadata(await png.arrayBuffer())
          if (!coverage || !clean) throw new Error('Cover or metadata failed')
          const target = masks[visible.indexOf(false)]
          if (target) {
            const c = out.getContext('2d')
            const pixel = c.getImageData(target.x, target.y, 1, 1)
            pixel.data[0] ^= 1
            c.putImageData(pixel, target.x, target.y)
            if (checkCoverage(out, masks, choices, audience, style))
              throw new Error('One-pixel edit was missed')
          }
          lines.push(
            [
              ...answers,
              audience,
              style,
              visible.filter(Boolean).length,
              count,
              hidden,
              coverage,
              clean,
              target ? 'true' : 'n/a',
            ].join(',')
          )
          out.width = 0
        }
    return lines
  })
  await writeFile('submission/permission-matrix.csv', rows.join('\n') + '\n')
  console.log(rows.length - 1, 'PNGs checked in Chromium', browser.version())
} finally {
  await browser.close()
  await server.close()
}
