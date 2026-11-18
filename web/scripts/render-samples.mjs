// Renders samples/letters/*.txt (without the PII footer) to PDFs for the demo and extraction tests.
// A line "Página 2" starts a new page. Run: node web/scripts/render-samples.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PDFDocument, StandardFonts } from 'pdf-lib'

const dir = resolve(import.meta.dirname, '../../samples/letters')

for (const f of readdirSync(dir).filter((f) => f.endsWith('.txt'))) {
  const text = readFileSync(resolve(dir, f), 'utf8').split('--- PII ---')[0].trimEnd()
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const size = 10.5
  const wrap = (line) => {
    const out = []
    let cur = ''
    for (const w of line.split(' ')) {
      const next = cur ? `${cur} ${w}` : w
      if (font.widthOfTextAtSize(next, size) > 480) { out.push(cur); cur = w } else cur = next
    }
    return [...out, cur]
  }
  for (const pageText of text.split(/\n(?=Página 2\n)/)) {
    const page = doc.addPage([595, 842])
    let y = 790
    for (const line of pageText.split('\n').flatMap(wrap)) {
      page.drawText(line, { x: 57, y, size, font })
      y -= size * 1.45
    }
  }
  writeFileSync(resolve(dir, f.replace(/\.txt$/, '.pdf')), await doc.save())
  console.log('rendered', f)
}
