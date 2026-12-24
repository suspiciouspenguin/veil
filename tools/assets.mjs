import { copyFile, mkdir } from 'node:fs/promises'

const files = [
  'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm',
  'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs',
  'zxing-wasm/dist/reader/zxing_reader.wasm',
  'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
]
await mkdir('public/engine', { recursive: true })
await Promise.all(
  files.map((file) => copyFile('node_modules/' + file, 'public/engine/' + file.split('/').pop()))
)

const licenses = [
  'qrcode/license',
  'dijkstrajs/LICENSE.md',
  'react/LICENSE',
  'react-dom/LICENSE',
  'scheduler/LICENSE',
  'lucide-react/LICENSE',
  '@fontsource-variable/inter/LICENSE',
  '@fontsource-variable/manrope/LICENSE',
  'tesseract.js/LICENSE.md',
  'tesseract.js-core/LICENSE',
  'bmp-js/LICENSE',
  'idb-keyval/LICENCE',
  'is-url/LICENSE-MIT',
  'regenerator-runtime/LICENSE',
  'wasm-feature-detect/LICENSE',
  'zlibjs/LICENSE',
  'exifr/LICENSE',
  'zxing-wasm/LICENSE',
]
await mkdir('public/engine/licenses', { recursive: true })
for (const file of licenses) {
  const name = file.split('/').at(-2)
  await copyFile('node_modules/' + file, 'public/engine/licenses/' + name + '.txt')
}
