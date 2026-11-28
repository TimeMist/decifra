// Copies Tesseract's worker, wasm core and per-country language data into public/tesseract so OCR never loads code from a CDN.
import { cpSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const out = join(root, 'public/tesseract')
const nm = (p) => join(root, 'node_modules', p)
mkdirSync(out, { recursive: true })
cpSync(nm('tesseract.js/dist/worker.min.js'), join(out, 'worker.min.js'))
for (const f of readdirSync(nm('tesseract.js-core')).filter((f) => /^tesseract-core.*lstm\.(js|wasm|wasm\.js)$/.test(f))) cpSync(nm(`tesseract.js-core/${f}`), join(out, f))
// One traineddata per jurisdiction pack (shared/brain/jurisdictions/*.json → ocr.tesseract).
const packs = resolve(root, '../shared/brain/jurisdictions')
for (const f of readdirSync(packs).filter((f) => f.endsWith('.json'))) {
  const lang = JSON.parse(readFileSync(join(packs, f), 'utf8')).ocr.tesseract
  cpSync(nm(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`), join(out, `${lang}.traineddata.gz`))
}
console.log('copied tesseract assets to public/tesseract')
