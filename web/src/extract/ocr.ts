import { createWorker, type Worker } from 'tesseract.js'

let worker: Promise<Worker> | undefined
let report: ((p: number) => void) | undefined

/**
 * On-device OCR (Tesseract runs in its own Web Worker; the image never leaves the browser).
 * shortcut: worker, core and `por` language data load from tesseract.js's default CDN on first use; self-host under public/ if offline OCR is needed.
 */
export async function extractImage(file: Blob, onProgress?: (p: number) => void): Promise<string> {
  report = onProgress
  worker ??= createWorker('por', 1, {
    logger: (m) => { if (m.status === 'recognizing text') report?.(m.progress) },
  })
  const { data } = await (await worker).recognize(file)
  return data.text
}
