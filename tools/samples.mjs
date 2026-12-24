import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import QRCode from 'qrcode'
import piexif from 'piexifjs'

// A deliberately synthetic geotag at 0° N, 0° E for the metadata demo.
const path = 'public/samples/street-friends.jpg'
const jpeg = await readFile(path, 'binary')
const zero = [
  [0, 1],
  [0, 1],
  [0, 1],
]
const exif = piexif.dump({
  '0th': { [piexif.ImageIFD.Model]: 'Veil demo camera' },
  GPS: { 1: 'N', 2: zero, 3: 'E', 4: zero },
})
await writeFile(path, piexif.insert(exif, jpeg), 'binary')

const qr = await QRCode.toDataURL('https://example.org/entry/ABC-482913', { width: 336, margin: 2 })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
await page.setContent(`<style>
body{display:grid;place-items:center;background:repeating-radial-gradient(circle at 100% 100%,transparent 0px 30px,#ffffff35 31px 33px),#7462e6;color:#161824;font-family:'Liberation Sans',Arial,sans-serif}
main{position:relative;display:flex;flex-direction:column;box-shadow:0 25px 65px #16057855;background:#fffdf9;border-radius:40px;width:1200px;overflow:hidden}
h1{display:flex;align-items:center;margin:0;padding:64px 58px;background:#ccf57c;font-size:70px;letter-spacing:-3px;font-weight:700}
span{font-size:30px;margin-left:auto;letter-spacing:1px;text-transform:uppercase;padding:12px 24px;border:3px solid;border-radius:55px}
aside{float:right;border-left:dashed 4px #ccc;padding:25px 48px 35px 68px}
section{padding:68px 62px 72px;font-size:43px;line-height:1.62}
b{font-size:54px}
p{margin:42px 0 0;color:#423589;font-size:40px}
</style><main><h1>Design Week 2026<span>Day pass</span></h1><section><aside><img alt="" src="${qr}" /></aside>
<b>Alex Morgan</b><br/>alex@example.org<br/>+1 202 555 0142<p>Ticket # 482913</p></section></main>`)
await page.screenshot({ path: 'public/samples/event-pass.png' })
await browser.close()
