import { createWorker, type Worker } from 'tesseract.js'

let worker: Promise<Worker> | undefined
let report: ((p: number) => void) | undefined

/**
 * On-device OCR. Tesseract runs in its own Web Worker, and its worker, wasm core and Portuguese data are
 * served from this app (public/tesseract, copied by scripts/copy-tesseract.mjs), so no third-party code sees the image.
 */
export async function extractImage(file: Blob, onProgress?: (p: number) => void): Promise<string> {
  report = onProgress
  const base = new URL('tesseract/', document.baseURI).href
  worker ??= createWorker('por', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: base,
    workerBlobURL: false,
    logger: (m) => { if (m.status === 'recognizing text') report?.(m.progress) },
  })
  const { data } = await (await worker).recognize(file)
  return data.text
}
