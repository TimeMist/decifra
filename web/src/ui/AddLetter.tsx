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
import { go } from './nav'
import { ReviewGate } from './ReviewGate'

type Stage =
  | { name: 'pick' }
  | { name: 'paste' }
  | { name: 'extracting'; progress: string }
  | { name: 'edit'; pages: string[] }
  | { name: 'review'; pages: string[]; redaction: Redaction; decision: RouteDecision }
  | { name: 'processing'; step: number; local: boolean }
  | { name: 'error'; message: string }

const STEPS_CLOUD = ['Removing your details', 'Explaining in the cloud', 'Putting your details back']
const STEPS_LOCAL = ['Reading on this device', 'Explaining on this device']

export function AddLetter({ sample }: { sample?: string }) {
  const [stage, setStage] = useState<Stage>({ name: 'pick' })
  // A sample brings its own country; anything else is read with the pack for where the user lives.
  const country = SAMPLES.find((s) => s.id === sample)?.country ?? getCountry()

  async function extract(files: File[]) {
    try {
      const pages: string[] = []
      for (const [i, f] of files.entries()) {
        setStage({ name: 'extracting', progress: `Reading page ${i + 1} of ${files.length} on this device` })
        if (f.type === 'application/pdf') pages.push(...(await extractPdf(f)))
        else pages.push(await extractImage(f, undefined, packFor(country).ocr.tesseract))
      }
      setStage({ name: 'edit', pages })
    } catch (e) {
      setStage({ name: 'error', message: `Couldn't read that file: ${(e as Error).message}. Try a clearer photo or a PDF.` })
    }
  }

  useEffect(() => {
    if (!sample) return
    void fetch(`samples/${sample}.pdf`).then(async (r) => {
      if (!r.ok) throw new Error('sample not found')
      await extract([new File([await r.blob()], `${sample}.pdf`, { type: 'application/pdf' })])
    }).catch(() => setStage({ name: 'error', message: 'That sample letter is missing.' }))
  }, [sample])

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
        <section className="stack">
          <h2>Add a letter</h2>
          <p className="lede">Take a photo of each page, or choose the PDF you downloaded. The text is read on this device.</p>
          <label className="drop">
            <span className="drop-title">Choose photos or a PDF</span>
            <span className="hint">JPEG, PNG or PDF. Several photos become one letter, in the order you pick them.</span>
            <input type="file" accept="image/*,application/pdf" multiple capture="environment"
              onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) void extract(f) }} />
          </label>
          <button type="button" className="btn btn-quiet" onClick={() => setStage({ name: 'paste' })}>Paste the text instead</button>
        </section>
      )
    case 'paste':
      return <PasteText onDone={(t) => void decide([t])} />
    case 'extracting':
      return <p className="status" role="status">{stage.progress}…</p>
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
    case 'processing': {
      const steps = stage.local ? STEPS_LOCAL : STEPS_CLOUD
      return (
        <ol className="steps" role="status" aria-live="polite">
          {steps.map((s, i) => <li key={s} className={i < stage.step ? 'done' : i === stage.step ? 'now' : ''}>{s}</li>)}
        </ol>
      )
    }
    case 'error':
      return (
        <section className="stack">
          <p className="error" role="alert">{stage.message}</p>
          <button type="button" className="btn" onClick={() => setStage({ name: 'pick' })}>Start again</button>
        </section>
      )
  }
}

function PasteText({ onDone }: { onDone: (t: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onDone(text) }}>
      <h2>Paste the letter</h2>
      <label>
        <span className="label">Letter text</span>
        <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary">Continue</button>
    </form>
  )
}

function EditPages({ pages, onContinue }: { pages: string[]; onContinue: (p: string[]) => void }) {
  const [draft, setDraft] = useState(pages)
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); onContinue(draft) }}>
      <h2>Check the text</h2>
      <p className="lede">Fix anything the camera misread, especially numbers and dates.</p>
      {draft.map((p, i) => (
        <label key={i}>
          <span className="label">Page {i + 1}</span>
          <textarea rows={12} value={p} onChange={(e) => setDraft(draft.map((x, j) => (j === i ? e.target.value : x)))} />
        </label>
      ))}
      <button type="submit" className="btn btn-primary">Continue</button>
    </form>
  )
}
