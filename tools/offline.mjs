import { readdir, writeFile, rm, mkdir, copyFile } from 'node:fs/promises'
import { join } from 'node:path'

async function walk(dir = '') {
  const files = await readdir(join('dist', dir), { withFileTypes: true })
  return (
    await Promise.all(
      files.map((f) => {
        const path = join(dir, f.name)
        return f.isDirectory() ? walk(path) : './' + path
      })
    )
  ).flat()
}
// Vite bundles the ONNX runtime and resolves its WASM relative to the worker.
for (const ext of ['mjs', 'wasm']) await rm('dist/engine/ort-wasm-simd-threaded.' + ext, { force: true })
// Only precache public application assets. Never cache arbitrary runtime requests.
const files = (await walk()).filter((path) => path !== './sw.js')
await writeFile(
  'dist/sw.js',
  `
const prefix = 'veil-' + self.registration.scope + '-'
const cache = prefix + '${Date.now()}'
const files = ${JSON.stringify(files)}
const index = new URL('./index.html', self.registration.scope).href
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cache).then(c => c.addAll(files)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(k => k.startsWith(prefix) && k !== cache).map(k => caches.delete(k))))
    .then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const key = event.request.mode === 'navigate' && new URL(event.request.url).pathname === new URL(self.registration.scope).pathname ? index : event.request
  event.respondWith(caches.open(cache).then(c => c.match(key, {ignoreVary: true})).then(r => r || fetch(event.request)))
})
`
)

// Publish the optional walkthrough separately from the app's offline cache.
await mkdir('dist/demo', { recursive: true })
await Promise.all([
  copyFile('submission/demo.html', 'dist/demo/index.html'),
  copyFile('submission/cover.png', 'dist/demo/cover.png'),
  copyFile('submission/Veil-demo.mp4', 'dist/demo/Veil-demo.mp4'),
])
