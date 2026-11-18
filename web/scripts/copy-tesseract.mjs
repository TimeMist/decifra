// Copies Tesseract's worker, wasm core and Portuguese data into public/tesseract so OCR never loads code from a CDN.
import { cpSync, mkdirSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const out = join(root, 'public/tesseract')
const nm = (p) => join(root, 'node_modules', p)
mkdirSync(out, { recursive: true })
cpSync(nm('tesseract.js/dist/worker.min.js'), join(out, 'worker.min.js'))
for (const f of readdirSync(nm('tesseract.js-core')).filter((f) => /^tesseract-core.*lstm\.(js|wasm|wasm\.js)$/.test(f))) cpSync(nm(`tesseract.js-core/${f}`), join(out, f))
cpSync(nm('@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz'), join(out, 'por.traineddata.gz'))
console.log('copied tesseract assets to public/tesseract')
