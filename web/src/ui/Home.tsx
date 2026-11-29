import { useEffect, useState } from 'react'
import { daysLeft } from '../deadline/deadline'
import { restore } from '../redact/restore'
import { listLetters } from '../store/letters'
import type { Letter } from '../types'
import { bundledPacks } from '../jurisdiction'
import { Icon } from './Icons'
import { ModelStatus } from './ModelStatus'
import { URGENCY } from './Stamp'

export const SAMPLES = [
  { id: 'financas-coima', label: 'Fine for a late tax return (Finanças)', country: 'pt' },
  { id: 'financas-liquidacao', label: 'Tax assessment to pay (Finanças)', country: 'pt' },
  { id: 'financas-falta-entrega', label: 'Missing VAT return (Finanças)', country: 'pt' },
  { id: 'aima-convocatoria', label: 'Appointment summons (AIMA)', country: 'pt' },
  { id: 'aima-documentos', label: 'Missing documents (AIMA)', country: 'pt' },
  { id: 'aima-renovacao', label: 'Residence card expiring (AIMA)', country: 'pt' },
  { id: 'seguranca-social-divida', label: 'Unpaid contributions (Segurança Social)', country: 'pt' },
  { id: 'ansr-contraordenacao', label: 'Speeding fine (ANSR)', country: 'pt' },
  { id: 'tribunal-citacao', label: 'Court summons (Tribunal)', country: 'pt' },
  { id: 'es-aeat-requerimiento', label: 'Request for tax documents (Agencia Tributaria)', country: 'es' },
  { id: 'es-seguridad-social-deuda', label: 'Unpaid self-employed contributions (Seguridad Social)', country: 'es' },
  { id: 'es-extranjeria-huellas', label: 'Fingerprint appointment for your TIE (Extranjería)', country: 'es' },
]

const today = () => new Date().toISOString().slice(0, 10)
const split = (label: string) => { const m = /^(.*) \((.*)\)$/.exec(label); return m ? { what: m[1], who: m[2] } : { what: label, who: '' } }

/** A fragment of a letter, annotated the way Decifra does it: the proof sits beside the promise. */
function Specimen() {
  return (
    <figure className="specimen" aria-label="Example: a letter with your name sealed and the deadline highlighted">
      <div className="sheet specimen-sheet" aria-hidden="true">
        Exmo. Senhor <span className="seal"><Icon name="lock" size={14} />your name</span>{'\n'}
        NIF: <span className="seal"><Icon name="lock" size={14} />tax number</span>{'\n\n'}
        Dispõe do prazo de <mark className="hl">15 dias úteis</mark> para apresentar defesa ou proceder ao pagamento da coima.
      </div>
      <div className="note specimen-note" aria-hidden="true">
        <img className="pin" src="/plates/pin.png" alt="" width={56} height={56} />
        <h4>Deadline</h4>
        <p>15 working days</p>
      </div>
      <figcaption className="hint">Your name and numbers are sealed on this device. Only the sealed text is explained in the cloud.</figcaption>
    </figure>
  )
}

export function Home() {
  const [letters, setLetters] = useState<Letter[]>()
  useEffect(() => { void listLetters().then(setLetters) }, [])

  return (
    <div className="stack-lg">
      <section className="hero">
        <div className="hero-copy">
          <h2 className="hero-title">Understand the official letter you just got.</h2>
          <p className="lede">Letters from the tax office, social security or immigration in Portugal and Spain, explained in plain English: what it is, the deadline, and what to do next. Your name, tax number and address never leave this device.</p>
          <a className="btn btn-primary btn-large" href="#/add">Add a letter</a>
          <ModelStatus />
        </div>
        <Specimen />
      </section>

      {letters && letters.length > 0 && (
        <section aria-labelledby="yours">
          <h2 id="yours">Your letters</h2>
          <ul className="letters">
            {letters.map((l) => {
              const d = l.caseFile.deadline
              const left = d?.kind === 'absolute' ? daysLeft(d.date, today()) : undefined
              return (
                <li key={l.id}>
                  <a href={`#/letter/${l.id}`} className="letter-row">
                    <span className={`mini-stamp mini-stamp-${l.caseFile.urgency}`}>{URGENCY[l.caseFile.urgency]}</span>
                    <span className="letter-title">{restore(l.title, l.redaction.map)}</span>
                    <span className="letter-meta">
                      {left !== undefined ? (left >= 0 ? `${left} days left` : 'Deadline passed') : d ? 'Deadline counts from when you received it' : 'No deadline in the letter'}
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="samples">
        <h2 id="samples">No letter at hand? Try a sample</h2>
        <p className="hint">Fictional letters with made-up people, written to look like the real ones. Each opens as a phone photo, read on this device like one you take yourself.</p>
        {Object.values(bundledPacks).map((p) => (
          <div key={p.id} className="sample-group">
            <h3>{p.name}</h3>
            <ul className="samples">
              {SAMPLES.filter((s) => s.country === p.id).map((s) => {
                const { what, who } = split(s.label)
                return (
                  <li key={s.id}>
                    <a className="sample-card" href={`#/add/sample/${s.id}`} aria-label={`${s.label}: photo of the letter`}>
                      <img className="sample-thumb" src={`samples/${s.id}.thumb.jpg`} alt="" width={360} height={456} loading="lazy" />
                      <span className="sample-from">{who}</span>
                      <span className="sample-what">{what}</span>
                    </a>
                    <p className="sample-formats">Also as a <a href={`#/add/sample/${s.id}/scan`} aria-label={`${s.label}: scanned PDF`}>scanned PDF</a> or <a href={`#/add/sample/${s.id}/pdf`} aria-label={`${s.label}: digital PDF`}>digital PDF</a></p>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </section>
    </div>
  )
}
