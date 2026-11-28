import { createWorker, type Worker } from 'tesseract.js'
import { DEFAULT_COUNTRY, packFor } from '../jurisdiction'

const workers = new Map<string, Promise<Worker>>()
let report: ((p: number) => void) | undefined

/**
 * On-device OCR. Tesseract runs in its own Web Worker, and its worker, wasm core and Portuguese data are
 * served from this app (public/tesseract, copied by scripts/copy-tesseract.mjs), so no third-party code sees the image.
 * `lang` is a Tesseract language from a jurisdiction pack; its traineddata must be copied there too.
 */
export async function extractImage(file: Blob, onProgress?: (p: number) => void, lang = packFor(DEFAULT_COUNTRY).ocr.tesseract): Promise<string> {
  report = onProgress
  const base = new URL('tesseract/', document.baseURI).href
  if (!workers.has(lang)) workers.set(lang, createWorker(lang, 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: base,
    workerBlobURL: false,
    logger: (m) => { if (m.status === 'recognizing text') report?.(m.progress) },
  }))
  const { data } = await (await workers.get(lang)!).recognize(file)
  return data.text
}
