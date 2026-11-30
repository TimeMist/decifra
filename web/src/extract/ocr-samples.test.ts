// @vitest-environment node
// Privacy after OCR: every sample photo is read with the same Tesseract and language data the app ships, redacted with
// its country's rules, and every value in the sample's "--- PII ---" footer must be sealed. OCR errors are the risk.
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { createWorker, type Worker } from 'tesseract.js'
import { packFor } from '../jurisdiction'
import { redact } from '../redact/redact'

const dir = resolve(process.cwd(), '../samples/letters')
const photos = readdirSync(dir).filter((f) => /\.photo(-\d)?\.jpg$/.test(f))
const ids = [...new Set(photos.map((f) => f.replace(/\.photo(-\d)?\.jpg$/, '')))]
const workers = new Map<string, Promise<Worker>>()
const worker = (lang: string) => {
  if (!workers.has(lang)) workers.set(lang, createWorker(lang, 1, { langPath: resolve(process.cwd(), 'public/tesseract'), cachePath: resolve(process.cwd(), 'node_modules/.cache/tesseract') }))
  return workers.get(lang)!
}
afterAll(async () => { for (const w of workers.values()) await (await w).terminate() })

const flat = (s: string) => s.toLowerCase().replace(/\s+/g, '')
/** Character accuracy against the ground-truth text: 1 - edit distance / length, on whitespace-collapsed text. */
function accuracy(ocr: string, truth: string) {
  const a = ocr.replace(/\s+/g, ' ').trim(), b = truth.replace(/\s+/g, ' ').trim()
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return 1 - prev[b.length] / b.length
}

/** A short code (number plate) OCR misread by one character, or an email whose domain survived, still identifies the person. */
function expectNoNearMiss(sealed: string, value: string) {
  if (value.includes('@')) expect(sealed, `domain of "${value}" left the device`).not.toContain(flat(value.split('@')[1]))
  if (!/^(?=.*\d)[A-Z0-9]{2}(-[A-Z0-9]{2}){2}$/.test(value)) return
  const v = flat(value)
  for (let i = 0; i + v.length <= sealed.length; i++) {
    const w = sealed.slice(i, i + v.length)
    expect([...w].filter((c, j) => c !== v[j]).length, `"${w}" (misread "${value}") left the device`).toBeGreaterThan(1)
  }
}

describe.each(ids)('%s photo', (id) => {
  test('every personal detail is sealed after OCR', async () => {
    const [truth, footer] = readFileSync(resolve(dir, `${id}.txt`), 'utf8').split('--- PII ---')
    const pack = packFor(id.startsWith('es-') ? 'es' : 'pt')
    const pages = photos.filter((f) => f.startsWith(`${id}.photo`)).sort((a, b) => a.length - b.length || a.localeCompare(b)) // page 1 (".photo.jpg") before ".photo-2.jpg"
    let text = ''
    for (const p of pages) text += (await (await worker(pack.ocr.tesseract)).recognize(resolve(dir, p))).data.text + '\n'
    console.log(`${id}: OCR character accuracy ${(accuracy(text, truth) * 100).toFixed(1)}%`)

    const sealed = flat(redact(text, pack.redaction).redacted)
    for (const value of footer.split('\n').map((v) => v.trim()).filter(Boolean)) {
      expect(sealed, `"${value}" left the device`).not.toContain(flat(value))
      expectNoNearMiss(sealed, value)
      // A partly misread number still leaks if most of its digits survive.
      for (const run of value.match(/\d{6,}/g) ?? []) expect(sealed.replace(/\D/g, ' '), `digits of "${value}" left the device`).not.toMatch(new RegExp(`\\b${run}\\b`))
    }
  }, 120_000)
})

/** The page images inside an image-only scanned PDF (JPEG streams), in page order, at their own resolution. */
async function scanImages(file: string): Promise<Buffer[]> {
  const doc = await PDFDocument.load(readFileSync(file))
  return doc.getPages().map((p) => {
    const xobjects = p.node.Resources()!.lookup(PDFName.of('XObject')) as unknown as { values: () => unknown[] }
    const stream = doc.context.lookup(xobjects.values()[0] as never) as PDFRawStream
    return Buffer.from(stream.contents)
  })
}

describe.each(ids)('%s scan', (id) => {
  test('every personal detail is sealed after OCR', async () => {
    const [, footer] = readFileSync(resolve(dir, `${id}.txt`), 'utf8').split('--- PII ---')
    const pack = packFor(id.startsWith('es-') ? 'es' : 'pt')
    let text = ''
    for (const img of await scanImages(resolve(dir, `${id}.scan.pdf`))) text += (await (await worker(pack.ocr.tesseract)).recognize(img)).data.text + '\n'
    const sealed = flat(redact(text, pack.redaction).redacted)
    for (const value of footer.split('\n').map((v) => v.trim()).filter(Boolean)) {
      expect(sealed, `"${value}" left the device`).not.toContain(flat(value))
      expectNoNearMiss(sealed, value)
      for (const run of value.match(/\d{6,}/g) ?? []) expect(sealed.replace(/\D/g, ' '), `digits of "${value}" left the device`).not.toMatch(new RegExp(`\\b${run}\\b`))
      // A name whose full form OCR garbled can still leak word by word ("Sra. Kovalenko").
      if (/^\p{Lu}[\p{L}'-]+( \p{Lu}[\p{L}'-]+)+$/u.test(value)) for (const w of value.split(' ').filter((w) => w.length > 3)) expect(sealed, `"${w}" of "${value}" left the device`).not.toContain(flat(w))
    }
  }, 120_000)
})
