import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url'

// Browsers get a real worker; Node (tests) uses pdf.js's built-in fake worker.
if (typeof document !== 'undefined') pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

interface Item { str: string; x: number; y: number; w: number }

/** Text layer of each page, one string per page, lines joined by `\n`. */
export async function extractPdf(file: Blob): Promise<string[]> {
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  const pages: string[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent()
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
