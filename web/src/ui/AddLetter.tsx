import { useEffect, useState } from 'react'
import { readLetter } from '../ai/readLetter'
import { extractImage } from '../extract/ocr'
import { joinPages } from '../extract/pages'
import { extractPdf } from '../extract/pdf'
import { redact } from '../redact/redact'
import { detectLanguage } from '../route/language'
import { deviceStatus, estimateTokens, routeRead } from '../route/route'
import { saveLetter } from '../store/letters'
import { addReceipt } from '../store/receipts'
import type { Redaction, RouteDecision } from '../types'
import { packFor } from '../jurisdiction'
import { getCountry } from './country'
import { getBrain } from './getBrain'
import { SAMPLES } from './Home'
import { Icon } from './Icons'
import { go } from './nav'
import { ReviewGate } from './ReviewGate'

type Stage =
  | { name: 'pick' }
  | { name: 'paste' }
  | { name: 'extracting'; progress: string; image?: string }
  | { name: 'edit'; pages: string[] }
  | { name: 'review'; pages: string[]; redaction: Redaction; decision: RouteDecision }
  | { name: 'processing'; step: number; local: boolean }
  | { name: 'error'; message: string }

const STEPS_CLOUD = ['Hiding your personal details', 'Explaining the letter online', 'Putting your details back']
const STEPS_LOCAL = ['Reading the letter', 'Explaining it on your device']

/** Sample variants: a phone photo (default), an image-only scanned PDF, or the digital PDF with a text layer. */
const SAMPLE_FILES = {
  photo: (id: string) => [`${id}.photo.jpg`, `${id}.photo-2.jpg`],
  scan: (id: string) => [`${id}.scan.pdf`],
  pdf: (id: string) => [`${id}.pdf`],
}

export function AddLetter({ sample, format = 'photo' }: { sample?: string; format?: keyof typeof SAMPLE_FILES }) {
  const [stage, setStage] = useState<Stage>({ name: 'pick' })
  // A sample brings its own country; anything else is read with the pack for where the user lives.
  const country = SAMPLES.find((s) => s.id === sample)?.country ?? getCountry()

  async function extract(files: File[]) {
    const lang = packFor(country).ocr.tesseract
    try {
      const pages: string[] = []
      for (const [i, f] of files.entries()) {
        const progress = `Reading page ${i + 1} of ${files.length} on your device`
        const isPdf = f.type === 'application/pdf'
        setStage({ name: 'extracting', progress, image: isPdf ? undefined : URL.createObjectURL(f) })
        if (isPdf) pages.push(...(await extractPdf(f, lang, (img) => setStage({ name: 'extracting', progress, image: URL.createObjectURL(img) }))))
        else pages.push(await extractImage(f, undefined, lang))
      }
      setStage({ name: 'edit', pages })
    } catch (e) {
      setStage({ name: 'error', message: `Couldn't read that file: ${(e as Error).message}. Try a clearer photo or a PDF.` })
    }
  }

  useEffect(() => {
    if (!sample) return
    void Promise.all(SAMPLE_FILES[format](sample).map(async (name) => {
      const r = await fetch(`samples/${name}`)
      const type = r.headers.get('content-type') ?? ''
      // Hosting answers a missing file with the app's own page, so only a real image or PDF counts.
      return r.ok && /^(image\/|application\/pdf)/.test(type) ? new File([await r.blob()], name, { type: type.split(';')[0] }) : undefined
    })).then(async (found) => {
      const files = found.filter((f): f is File => !!f)
      if (!files.length) throw new Error('sample not found')
      await extract(files)
    }).catch(() => setStage({ name: 'error', message: 'That sample letter is missing.' }))
  }, [sample, format]) // eslint-disable-line react-hooks/exhaustive-deps

  async function decide(pages: string[]) {
    try {
      await prepare(pages)
    } catch (e) {
      setStage({ name: 'error', message: `The letter couldn't be prepared: ${(e as Error).message}. Nothing was sent. Try again.` })
    }
  }

  async function prepare(pages: string[]) {
    const brain = await getBrain(country)
    const text = joinPages(pages)
    const redaction = redact(text, brain.redaction)
    const decision = routeRead({
      language: await detectLanguage(text),
      tokens: estimateTokens(text, brain.routing),
      deviceReady: (await deviceStatus()) === 'ready',
    }, brain.routing)
    if (decision.route === 'local') await run(pages, redaction, decision)
    else setStage({ name: 'review', pages, redaction, decision })
  }

  async function run(pages: string[], redaction: Redaction, decision: RouteDecision) {
    const local = decision.route === 'local'
    setStage({ name: 'processing', step: local ? 0 : 1, local })
    try {
      const brain = await getBrain(country)
      const text = joinPages(pages)
      const out = await readLetter(text, redaction, decision, brain)
      if (!local) setStage({ name: 'processing', step: 2, local })
      const id = crypto.randomUUID()
      await saveLetter({
        id, createdAt: Date.now(), title: out.caseFile.summary.split(/(?<=\.)\s/)[0] || 'Letter', pages, originalText: text,
        redaction: out.redaction, caseFile: out.caseFile, caseSource: out.source, doneSteps: [], qa: [], country: brain.jurisdiction.id,
      })
      if (out.receipt) await addReceipt({ ...out.receipt, id: crypto.randomUUID(), letterId: id, at: Date.now() })
      go(`/letter/${id}`)
    } catch (e) {
      setStage({ name: 'error', message: `The letter couldn't be explained: ${(e as Error).message}. Nothing was saved. Try again.` })
    }
  }

  switch (stage.name) {
    case 'pick':
      return (
        <section className="stack add">
          <h2 className="page-title">Add a letter</h2>
          <p className="lede">Take a photo of each page, or choose the PDF you downloaded. The text is read on your phone or computer.</p>
          <label className="drop">
            <span className="drop-icons" aria-hidden="true"><Icon name="camera" size={28} /><Icon name="file" size={28} /></span>
            <span className="drop-title">Choose photos or a PDF</span>
            <span className="hint">JPEG, PNG or PDF. Several photos become one letter, in the order you pick them.</span>
            <input className="visually-hidden" type="file" accept="image/*,application/pdf" multiple capture="environment"
              onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) void extract(f) }} />
          </label>
          <button type="button" className="btn btn-quiet" onClick={() => setStage({ name: 'paste' })}>Paste the text instead</button>
          <p className="hint">Before anything is sent online, you'll see the letter with your personal details hidden. Nothing is sent until you say so.</p>
        </section>
      )
    case 'paste':
      return <PasteText onDone={(t) => void decide([t])} />
    case 'extracting':
      return <Decoding title="Reading your letter" steps={['Reading the text on your device']} step={0} detail={`${stage.progress}…`} image={stage.image} />
    case 'edit':
      return <EditPages pages={stage.pages} onContinue={(p) => void decide(p)} />
    case 'review':
      return (
        <ReviewGate
          redaction={stage.redaction}
          reason={stage.decision.reason}
          onChange={(redaction) => setStage({ ...stage, redaction })}
          onSend={() => void run(stage.pages, stage.redaction, stage.decision)}
          onCancel={() => setStage({ name: 'edit', pages: stage.pages })}
        />
      )
    case 'processing':
      return <Decoding title="Decoding your letter" steps={stage.local ? STEPS_LOCAL : STEPS_CLOUD} step={stage.step} />
    case 'error':
      return (
        <section className="stack">
          <p className="error-card" role="alert">{stage.message}</p>
          <button type="button" className="btn" onClick={() => setStage({ name: 'pick' })}>Start again</button>
        </section>
      )
  }
}

function PasteText({ onDone }: { onDone: (t: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onDone(text) }}>
      <h2 className="page-title">Paste the letter</h2>
      <label>
        <span className="label">Letter text</span>
        <textarea className="sheet-input" rows={14} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary">Continue</button>
    </form>
  )
}

function EditPages({ pages, onContinue }: { pages: string[]; onContinue: (p: string[]) => void }) {
  const [draft, setDraft] = useState(pages)
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); onContinue(draft) }}>
      <h2 className="page-title">Check the text</h2>
      <p className="lede">Fix anything the camera misread, especially numbers and dates.</p>
      {draft.map((p, i) => (
        <label key={i}>
          <span className="label">Page {i + 1}</span>
          <textarea className="sheet-input" rows={12} value={p} onChange={(e) => setDraft(draft.map((x, j) => (j === i ? e.target.value : x)))} />
        </label>
      ))}
      <button type="submit" className="btn btn-primary">Continue</button>
    </form>
  )
}

/** The signature moment: a sheet being read, its details sealed, beside the steps as they happen. */
function Decoding({ title, steps, step, detail, image }: { title: string; steps: string[]; step: number; detail?: string; image?: string }) {
  return (
    <section className="decoding" aria-labelledby="decoding-title">
      <div className={`decoding-sheet${image ? ' decoding-photo' : ''}`} aria-hidden="true">
        {image
          ? <img src={image} alt="" />
          : [92, 78, 86, 60, 88, 72, 40].map((w, i) => <span key={i} className="decoding-line" style={{ width: `${w}%` }} />)}
        <span className="decoding-seal decoding-seal-1"><Icon name="lock" size={12} /></span>
        <span className="decoding-seal decoding-seal-2"><Icon name="lock" size={12} /></span>
        <span className="decoding-marker" />
      </div>
      <div>
        <h2 id="decoding-title" className="page-title">{title}</h2>
        <ol className="steps" role="status" aria-live="polite">
          {steps.map((s, i) => (
            <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}>
              <span className="step-mark" aria-hidden="true">{i < step && <Icon name="check" size={14} />}</span>
              <span>{s}{i === step && detail && <small className="step-detail">{detail}</small>}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
