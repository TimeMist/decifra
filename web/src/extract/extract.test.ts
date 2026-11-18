// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { extractPdf } from './pdf'
import { joinPages } from './pages'

const sample = (f: string) => readFileSync(resolve(process.cwd(), '../samples/letters', f))

test('extractPdf reads each page', async () => {
  const pages = await extractPdf(new Blob([sample('aima-convocatoria.pdf')]))
  expect(pages).toHaveLength(2)
  expect(pages[0]).toContain('Convocatória')
  expect(pages[0]).toContain('AIMA-2026/0458812')
  expect(pages[1]).toContain('reagendamento')
})

test('extractPdf keeps line breaks', async () => {
  const [page] = await extractPdf(new Blob([sample('financas-coima.pdf')]))
  expect(page.split('\n')).toContain('Oleksandr Kovalenko')
})

test('joinPages keeps order', () => {
  expect(joinPages(['um', 'dois'])).toBe('um\n\n--- page break ---\n\ndois')
})
