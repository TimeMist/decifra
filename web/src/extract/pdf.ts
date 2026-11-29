import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url'
import { extractImage } from './ocr'

// Browsers get a real worker; Node (tests) uses pdf.js's built-in fake worker.
if (typeof document !== 'undefined') pdfjs.GlobalWorkerOptions.workerSrc = workerUrl


interface Item { str: string; x: number; y: number; w: number }

/**
 * Text layer of each page, one string per page, lines joined by `\n`. A page with no text layer (a scan) is rendered
 * and read with on-device OCR in `ocrLang` (browser only: Node has no canvas).
 */
export async function extractPdf(file: Blob, ocrLang?: string, onPage?: (image: Blob) => void): Promise<string[]> {
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  const pages: string[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const content = await page.getTextContent()
    if (ocrLang && typeof document !== 'undefined' && !content.items.some((i) => 'str' in i && i.str.trim())) {
      // 3x the PDF's 72 dpi (~216 dpi): about a scan's own resolution, which is what Tesseract reads best.
      const viewport = page.getViewport({ scale: 3 })
      const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height })
      await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise
      const image = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('page render failed'))), 'image/png'))
      onPage?.(image)
      pages.push(await extractImage(image, undefined, ocrLang))
      continue
    }
    const items: Item[] = content.items
      .filter((i): i is typeof i & { str: string; transform: number[]; width: number } => 'str' in i && i.str !== '')
      .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width }))
      .sort((a, b) => b.y - a.y || a.x - b.x)
    const lines: Item[][] = []
    for (const it of items) {
      const last = lines[lines.length - 1]
      if (last && Math.abs(last[0].y - it.y) < 2) last.push(it)
      else lines.push([it])
    }
    pages.push(lines.map((l) => l.reduce((s, it, k) => s + (k && it.x - (l[k - 1].x + l[k - 1].w) > 2 ? ' ' : '') + it.str, '')).join('\n'))
  }
  await task.destroy()
  return pages
}
