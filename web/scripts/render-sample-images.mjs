// Renders each samples/letters/*.txt as a realistic letter, then a phone photo (*.photo.jpg, one per page) and an
// image-only scanned PDF (*.scan.pdf, no text layer). Headless Chrome draws the page and the photo scene; ffmpeg
// adds sensor grain and compression. The crest is invented: no real agency branding.
// Run (from the repo root): node web/scripts/render-sample-images.mjs [sample-id]
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PDFDocument } from 'pdf-lib'

const dir = resolve(import.meta.dirname, '../../samples/letters')
const pub = resolve(import.meta.dirname, '../public/samples')
const only = process.argv[2]
const tmp = mkdtempSync(join(tmpdir(), 'samples-'))
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** Splits a sample into letterhead, recipient, references, body and signature, by its blank-line blocks. */
function parse(text) {
  const lines = text.split('\n')
  const blocks = []
  for (const l of lines) {
    if (!l.trim()) { if (blocks.at(-1)?.length) blocks.push([]) } else (blocks.at(-1) ?? blocks[blocks.push([]) - 1]).push(l)
  }
  const b = blocks.filter((x) => x.length)
  const head = b.shift()
  const sample = head[0].startsWith('SAMPLE') ? head.shift() : ''
  const isRef = (blk) => blk.every((l) => /^[^:]{2,40}:\s/.test(l))
  const recipient = b.length && !isRef(b[0]) && b[0].length <= 5 ? b.shift() : []
  const refs = b.length && isRef(b[0]) ? b.shift() : []
  const signature = b.at(-1)?.length === 1 && b.at(-1)[0].length < 70 ? b.pop() : []
  return { sample, head, recipient, refs, body: b, signature }
}

// A generic invented crest: concentric ring, laurel ticks and a star. Not any real emblem.
const crest = `<svg viewBox="0 0 64 64" width="58" height="58" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="none" stroke="#1d2b4f" stroke-width="2.4"/><circle cx="32" cy="32" r="22" fill="none" stroke="#1d2b4f" stroke-width="1"/>${Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return `<line x1="${32 + Math.cos(a) * 24}" y1="${32 + Math.sin(a) * 24}" x2="${32 + Math.cos(a) * 27}" y2="${32 + Math.sin(a) * 27}" stroke="#1d2b4f" stroke-width="1.6"/>` }).join('')}<path d="M32 18l3.6 7.6 8.3 1-6.1 5.7 1.6 8.2L32 36.5l-7.4 4 1.6-8.2-6.1-5.7 8.3-1z" fill="#1d2b4f"/></svg>`

const barcode = (seed) => {
  let x = 0, s = [...seed].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7)
  const bars = []
  while (x < 230) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; const w = 1 + (s % 3); if (s & 4) bars.push(`<rect x="${x}" y="0" width="${w}" height="34"/>`); x += w + 1 }
  return `<svg width="230" height="34" fill="#111">${bars.join('')}</svg>`
}

function pageHtml(p, n, pages, id) {
  const refs = p.refs.map((l) => { const [k, ...v] = l.split(':'); return `<tr><th>${esc(k)}:</th><td>${esc(v.join(':').trim())}</td></tr>` }).join('')
  const body = p.body.map((blk) => blk.every((l) => l.startsWith('- ')) ? `<ul>${blk.map((l) => `<li>${esc(l.slice(2))}</li>`).join('')}</ul>` : blk.map((l) => (l.startsWith('- ') ? `<p class="li">${esc(l)}</p>` : `<p>${esc(l)}</p>`)).join('')).join('')
  return `<div class="page">
    <div class="sample">${esc(p.sample)}</div>
    ${n === 1 ? `<header><div class="crest">${crest}</div><div class="head">${p.head.map((l, i) => `<div class="${i ? 'sub' : 'org'}">${esc(l)}</div>`).join('')}</div></header>
    <div class="row"><table class="refs">${refs}</table>${p.recipient.length ? `<div class="window">${p.recipient.map(esc).join('<br>')}</div>` : ''}</div>` : '<div class="cont"></div>'}
    <main>${body}</main>
    ${n === pages ? `<div class="sign">${p.signature.map(esc).join('<br>')}<div class="line"></div></div>` : ''}
    <footer><div>${barcode(id + n)}</div><div class="pg">${n} / ${pages}</div></footer>
  </div>`
}

const css = `
  @page { margin: 0 }
  body { margin: 0; }
  .page { width: 794px; height: 1123px; box-sizing: border-box; padding: 54px 64px 40px; background: #fdfdfb; color: #151515;
    font: 13.4px/1.5 "Times New Roman", Times, serif; position: relative; overflow: hidden; }
  .sample { position: absolute; top: 18px; right: 64px; font: 600 10px/1 Helvetica, Arial, sans-serif; letter-spacing: .08em; color: #8a8a8a; text-transform: uppercase; }
  header { display: flex; gap: 14px; align-items: center; border-bottom: 1.5px solid #1d2b4f; padding-bottom: 12px; }
  .org { font: 700 14.5px/1.25 Helvetica, Arial, sans-serif; letter-spacing: .02em; color: #1d2b4f; }
  .sub { font: 12px/1.35 Helvetica, Arial, sans-serif; color: #333; }
  .row { display: flex; justify-content: space-between; align-items: flex-start; margin: 26px 0 26px; gap: 24px; }
  .refs { font: 12px/1.45 Helvetica, Arial, sans-serif; border-collapse: collapse; }
  .refs th { text-align: left; font-weight: 600; padding: 2px 12px 2px 0; color: #333; white-space: nowrap; }
  .refs td { padding: 2px 0; }
  .window { width: 290px; padding: 12px 16px; font: 13px/1.45 Helvetica, Arial, sans-serif; }
  .cont { height: 30px; }
  main p { margin: 0 0 9px; text-align: justify; }
  main ul { margin: 0 0 9px; padding-left: 22px; }
  .sign { margin-top: 26px; margin-left: 52%; font-size: 13px; }
  .sign .line { width: 190px; border-bottom: 1px solid #333; margin-top: 30px; }
  footer { position: absolute; left: 64px; right: 64px; bottom: 30px; display: flex; justify-content: space-between; align-items: flex-end; font: 10px Helvetica, Arial, sans-serif; color: #555; }
`

// The photo: the page lying on a desk, shot from a little off-axis under a window, with its shadow and a fold.
const scene = (page) => `<html><head><style>${css}
  body { width: 1500px; height: 1900px; overflow: hidden;
    background: radial-gradient(ellipse at 30% 20%, #b48a62 0%, #8d6544 55%, #5e422b 100%); }
  .grain { position: absolute; inset: 0; opacity: .35; background-image: repeating-linear-gradient(92deg, rgba(60,35,15,.25) 0 2px, transparent 2px 9px), repeating-linear-gradient(88deg, rgba(255,230,200,.08) 0 1px, transparent 1px 13px); }
  .stage { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) perspective(2200px) rotateX(9deg) rotateY(-3deg) rotateZ(-2.2deg) scale(1.42); }
  .page { box-shadow: 0 40px 50px -18px rgba(20,10,0,.65), 0 2px 4px rgba(0,0,0,.25); }
  .fold { position: absolute; left: 0; right: 0; top: 37%; height: 26px; background: linear-gradient(180deg, transparent, rgba(0,0,0,.07) 45%, rgba(255,255,255,.35) 55%, transparent); }
  .light { position: absolute; inset: 0; background: linear-gradient(115deg, rgba(255,250,235,.20) 0%, transparent 38%, rgba(0,0,0,.10) 75%, rgba(0,0,0,.28) 100%); pointer-events: none; }
</style></head><body><div class="grain"></div><div class="stage">${page.replace('<div class="page">', '<div class="page"><div class="fold"></div>')}</div><div class="light"></div></body></html>`

const flat = (page) => `<html><head><style>${css} body { width: 794px; height: 1123px; overflow: hidden; }</style></head><body>${page}</body></html>`

// Minimal headless Chrome over CDP.
const port = 9400 + Math.floor(Math.random() * 400)
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'chr-'))}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page') } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let mid = 0
const waiting = new Map()
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id) })
const send = (method, params = {}) => new Promise((r) => { const i = ++mid; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
async function shoot(html, w, h, dpr, out) {
  const file = join(tmp, 'p.html')
  writeFileSync(file, html)
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: false })
  await send('Page.navigate', { url: `file://${file}` }); await sleep(600)
  writeFileSync(out, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'))
}
const ff = (...args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args])

for (const f of readdirSync(dir).filter((f) => f.endsWith('.txt') && (!only || f.startsWith(only)))) {
  const id = f.replace(/\.txt$/, '')
  const text = readFileSync(resolve(dir, f), 'utf8').split('--- PII ---')[0].trimEnd()
  const parts = text.split(/\n(?=Página 2\n)/)
  const p = parse(parts[0])
  const pages = [pageHtml({ ...p, signature: parts.length > 1 ? [] : p.signature }, 1, parts.length, id)]
  if (parts.length > 1) {
    const rest = parts[1].split('\n').slice(1).join('\n').trim()
    const p2 = parse(`x\n\n${rest}`)
    pages.push(pageHtml({ ...p2, sample: p.sample, head: [], body: [p2.recipient, p2.refs, ...p2.body].filter((b) => b.length), recipient: [], refs: [] }, 2, 2, id))
  }

  const pdf = await PDFDocument.create()
  for (const [i, page] of pages.entries()) {
    const n = i + 1, suffix = n === 1 ? '' : `-${n}`
    // Phone photo: grain, a touch of softness, JPEG at phone quality.
    await shoot(scene(page), 1500, 1900, 1.3, join(tmp, 'scene.png'))
    ff('-i', join(tmp, 'scene.png'), '-vf', 'noise=alls=7:allf=t,gblur=sigma=0.6,eq=saturation=0.92', '-q:v', '6', resolve(dir, `${id}.photo${suffix}.jpg`))
    // Scan: the flat page at 2x (~190 dpi), greyscale, slightly skewed, with toner grain.
    await shoot(flat(page), 794, 1123, 2, join(tmp, 'flat.png'))
    ff('-i', join(tmp, 'flat.png'), '-vf', 'format=gray,rotate=0.6*PI/180:fillcolor=0xf2f2f2:ow=iw:oh=ih,gblur=sigma=0.5,noise=alls=16:allf=t,curves=all=0/0 0.15/0.04 0.8/0.93 1/0.97', '-q:v', '5', join(tmp, 'scan.jpg'))
    copyFileSync(join(tmp, 'scan.jpg'), resolve(dir, `${id}.scan${suffix}.jpg`)) // the scan as an image, for the sample preview
    const img = await pdf.embedJpg(readFileSync(join(tmp, 'scan.jpg')))
    pdf.addPage([595, 842]).drawImage(img, { x: 0, y: 0, width: 595, height: 842 })
  }
  writeFileSync(resolve(dir, `${id}.scan.pdf`), await pdf.save())
  // A small thumbnail for the Home gallery, and every variant where the web app serves samples.
  ff('-i', resolve(dir, `${id}.photo.jpg`), '-vf', 'scale=360:-1', '-q:v', '7', resolve(dir, `${id}.thumb.jpg`))
  for (const f of readdirSync(dir).filter((f) => f.startsWith(`${id}.`) && /\.(photo(-\d)?\.jpg|scan(-\d)?\.jpg|scan\.pdf|thumb\.jpg)$/.test(f))) copyFileSync(resolve(dir, f), resolve(pub, f))
  console.log('rendered', id, `${pages.length} page(s)`)
}
ws.close(); chrome.kill()
