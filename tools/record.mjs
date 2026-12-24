// Record the production UI, with presentation-only captions and a pointer.
import { chromium } from 'playwright'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const dir = await mkdtemp(join(tmpdir(), 'veil-record-'))
const size = { width: 1440, height: 900 }
const preview = process.argv.includes('--preview')
const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: size,
  recordVideo: preview ? undefined : { dir, size },
})
const page = await context.newPage()
const button = (name) => page.getByRole('button', { name, exact: true })
const pause = (ms) => page.waitForTimeout(preview ? 45 : ms)
const clock = Date.now()
const cues = []
let section = '',
  line = ''
const rawTime = () => (Date.now() - clock) / 1000
const overlay = async () =>
  page.evaluate(
    ([chapter, text]) => {
      const target = document.querySelector('dialog[open]') || document.body
      const { banner, cursor } = window.demo
      if (!target.contains(banner) || target !== banner.parentNode) target.append(banner, cursor)
      banner.children[0].textContent = chapter
      banner.children[1].textContent = text
    },
    [section, line]
  )
async function cue(heading, text) {
  section = heading
  line = text
  await overlay()
  cues.push([rawTime(), heading, text])
  console.log(rawTime(), heading, text)
  if (preview) await page.screenshot({ path: join(dir, 'frame-' + cues.length + '.png') })
}
async function glide(x, y, ms = 570) {
  await page.evaluate(
    ({ x, y, ms }) =>
      new Promise((resolve) => {
        const { cursor } = window.demo
        const from = cursor.getBoundingClientRect()
        const start = performance.now()
        function frame(t) {
          const u = Math.max(0, Math.min(1, (t - start) / ms))
          const s = u * u * (3 - 2 * u)
          cursor.style.left = from.x + (x - from.x) * s + 'px'
          cursor.style.top = from.y + (y - from.y) * s + 'px'
          if (u < 1) requestAnimationFrame(frame)
          else resolve()
        }
        requestAnimationFrame(frame)
      }),
    { x, y, ms: preview ? 1 : ms }
  )
  await page.mouse.move(x, y)
}
async function click(el) {
  const r = await el.boundingBox()
  await glide(r.x + r.width / 2, r.y + r.height / 2)
  await pause(190)
  await page.evaluate(() =>
    window.demo.cursor.animate([{ scale: '1' }, { scale: '.70' }, { scale: '1' }], { duration: 280 })
  )
  await el.click()
  await overlay()
  await pause(240)
}
await page.goto('http://127.0.0.1:4173/')
await page.waitForSelector('.person-row')
await page.waitForFunction(() => !!navigator.serviceWorker.controller)
await mkdir('submission', { recursive: true })
console.log(dir)
await page.addStyleTag({
  content: `
  .nav{height:66px}.file-bar{min-height:88px}.workspace{min-height:618px}
  .inspector{--pad:22px}.mask-list{max-height:212px;margin-top:10px}
  .mask-row{padding:10px}.appearance{padding:20px 0}.styles{margin:15px 0 18px}
  .bounds{inset:31px 28px 85px}
  footer{display:none}dialog{margin-top:auto;margin-bottom:auto;bottom:100px;overflow:visible}
  .dialog-body{background:#fff;border-radius:20px}
  .narration{position:fixed;bottom:0;left:0;z-index:200;display:flex;align-items:center;gap:28px;width:100vw;height:100px;
    background:#161526;color:white;padding:0 58px;pointer-events:none;letter-spacing:-.4px;font:510 23px/1.36 Inter}
  .narration b{flex:none;display:flex;align-items:center;gap:11px;font-size:15px;letter-spacing:1.3px;text-transform:uppercase;color:#c5b9ff;white-space:nowrap;border-right:1px solid #ffffff42;padding-right:28px;height:38px}
  .narration b:before{content:"";background:#9077ff;width:11px;height:11px;border-radius:3px}
  .pointer{position:fixed;z-index:300;top:660px;left:870px;width:25px;height:31px;filter:drop-shadow(0px 1px 2px #15142966);pointer-events:none;transform-origin:0 0}
`,
})
await page.evaluate(() => {
  const banner = document.createElement('div')
  banner.className = 'narration'
  banner.innerHTML = '<b></b><span></span>'
  const cursor = document.createElement('div')
  cursor.className = 'pointer'
  cursor.innerHTML =
    '<svg viewBox="0 0 25 32"><path d="M2 2L22 17L13 18L18 28L13 30L8 20L2 25Z" stroke="white" stroke-width="2" fill="#161526"/></svg>'
  window.demo = { cursor, banner }
})
await cue('Veil', '“Yes to the group chat. Please keep me off the public page.”')
await pause(4350)
await click(button('Group chat'))
await cue(
  'One photo',
  'The same photo is going to two places. Why should everyone have to give the same answer?'
)
await pause(4380)
await click(button('Public post'))
await cue(
  'The idea',
  'Veil makes a different copy for each audience. This synthetic photo starts with sample answers.'
)
await pause(5200)
await context.setOffline(true)
await cue('Offline', 'The browser is now offline. Let’s start over and ask everyone in this photo.')
await click(button('Collect choices'))
await pause(3600)
await cue(
  'No profiles',
  'YuNet finds face locations on the device. Nobody has to enroll a selfie or create an account.'
)
await pause(5180)
await cue(
  'First friend',
  'Pass the device to the first person. She only wants her face shown in the group chat.'
)
await click(page.locator('.options button').nth(1))
await pause(3000)
await click(button('Confirm choice'))
await pause(1130)
await cue(
  'No reply',
  'A missing answer always keeps the face covered. So far, nobody has opted into the public post.'
)
await pause(4660)
await click(button('Ask next person'))
await cue(
  'Second friend',
  'The next person wants to answer on his own phone. The QR contains no name or image.'
)
await click(page.locator('.alternative'))
await page.locator('.by-phone img').waitFor()
await pause(3110)
const reply = await page.locator('.by-phone a').getAttribute('href')
await page.evaluate((address) => {
  const dialog = document.querySelector('dialog[open]')
  dialog.style.right = '418px'
  const guest = document.createElement('iframe')
  guest.id = 'phone-preview'
  guest.setAttribute('title', 'Guest response page')
  guest.style.cssText =
    'position:fixed;top:53px;right:270px;width:374px;height:690px;border:6px solid #22232c;border-radius:25px;box-shadow:0 20px 75px #13083e30;background:#fff'
  guest.src = address
  dialog.append(guest)
}, reply)
const phone = page.frameLocator('#phone-preview')
await phone.locator('.options button').nth(2).waitFor()
await cue(
  'Guest page',
  'The guest page is shown on the right. A separate phone needs a reachable site to open the QR.'
)
await pause(5400)
await click(phone.locator('.options button').nth(2))
await click(phone.locator('.confirm-answer'))
const code = await phone.locator('output').textContent()
await cue(
  'In person',
  'He agrees to both copies and shows his reply code. It links the answer to this request.'
)
await pause(2460)
await click(page.locator('#number-code'))
await page.keyboard.type(code, { delay: preview ? 0 : 210 })
await pause(1430)
await click(button('Apply'))
await cue(
  'Trust',
  'The photographer records the choice. This is an in-person agreement. Veil cannot verify identity.'
)
await pause(5600)
await click(button('Ask next person'))
await cue(
  'Third friend',
  'She wants to stay out of both versions. Veil keeps an opaque cover over her face.'
)
await click(page.locator('.options button').first())
await pause(3240)
await click(button('Confirm choice'))
await pause(1020)
await cue('Group chat', 'Two people chose to appear in the chat.')
await click(button('Group chat'))
await pause(3520)
await cue('Public post', 'Only one agreed to a public post. Watch the person on the left.')
await pause(1370)
await click(button('Public post'))
await pause(2620)
await cue(
  'Extra context',
  'A shirt design can identify someone too. Draw a cover once and it goes into both copies.'
)
await click(button('Draw cover'))
const r = await page.locator('.frame:visible').boundingBox()
const sx = r.x + r.width * 0.416,
  sy = r.y + r.height * 0.477
await glide(sx, sy)
await page.mouse.down()
for (let i = 1; i <= 24; i++) {
  const x = sx + (r.width * 0.203 * i) / 24,
    y = sy + (r.height * 0.3 * i) / 24
  await page.mouse.move(x, y)
  await page.evaluate(
    ([x, y]) => {
      window.demo.cursor.style.left = x + 'px'
      window.demo.cursor.style.top = y + 'px'
    },
    [x, y]
  )
  if (!preview) await page.waitForTimeout(32)
}
await page.mouse.up()
await pause(2330)
await cue(
  'Actual files',
  'Veil creates two PNGs, then reopens the exact files it will offer for download.'
)
await click(button('Check and export'))
await page.locator('.copy-check').nth(1).waitFor()
await glide(710, 680)
await pause(3920)
await cue(
  'Two checks',
  'AI looks for unexpected faces, text and codes. Veil also checks every covered pixel against a cover drawn without the photo.'
)
await pause(6880)
await cue(
  'Stress test',
  'On this one image we tested 64 answer combinations, two audiences and two styles. All 256 PNGs followed the choices.'
)
await pause(6790)
await cue(
  'One pixel',
  '238 files had a cover. Changing even one test pixel inside a cover triggered the check in every case.'
)
await pause(6250)
await cue(
  'Your call',
  'AI can miss details. Review the exact copy and check its intended audience before downloading.'
)
await click(page.getByRole('checkbox').nth(1))
await pause(1780)
const download = page.waitForEvent('download')
await click(button('Download public post'))
await download
await pause(1900)
await cue('Veil', 'One photo. Two audiences. A choice for every person in the frame.')
await glide(734, 695)
await pause(5640)
const video = page.video()
const duration = rawTime()
await context.close()
await browser.close()
if (!preview) {
  const file = await video.path()
  const start = Math.floor(cues[0][0] * 10) / 10
  await writeFile(
    'submission/captions.md',
    '# Veil demo transcript\n\n' +
      cues
        .map(([time, chapter, text]) => {
          const t = Math.floor(time - start)
          return (
            '**' +
            Math.floor(t / 60) +
            ':' +
            String(t % 60).padStart(2, '0') +
            ' · ' +
            chapter +
            '**  \n' +
            text
          )
        })
        .join('\n\n') +
      '\n'
  )
  console.log('Captured ' + duration + ' seconds.')
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-ss',
    String(start),
    '-i',
    file,
    '-an',
    '-c:v',
    'libopenh264',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-b:v',
    '4500k',
    '-movflags',
    '+faststart',
    'submission/Veil-demo.mp4',
  ])
}
