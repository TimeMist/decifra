import { useEffect, useState } from 'react'
import { daysLeft } from '../deadline/deadline'
import { restore } from '../redact/restore'
import { listLetters } from '../store/letters'
import type { Letter } from '../types'
import { bundledPacks } from '../jurisdiction'
import { ModelStatus } from './ModelStatus'

export const SAMPLES = [
  { id: 'financas-coima', label: 'Fine for a late tax return (Finanças)', country: 'pt' },
  { id: 'financas-liquidacao', label: 'Tax assessment to pay (Finanças)', country: 'pt' },
  { id: 'financas-falta-entrega', label: 'Missing VAT return (Finanças)', country: 'pt' },
  { id: 'aima-convocatoria', label: 'Appointment summons (AIMA)', country: 'pt' },
  { id: 'aima-documentos', label: 'Missing documents (AIMA)', country: 'pt' },
  { id: 'aima-renovacao', label: 'Residence card expiring (AIMA)', country: 'pt' },
  { id: 'es-aeat-requerimiento', label: 'Request for tax documents (Agencia Tributaria)', country: 'es' },
  { id: 'es-seguridad-social-deuda', label: 'Unpaid self-employed contributions (Seguridad Social)', country: 'es' },
  { id: 'es-extranjeria-huellas', label: 'Fingerprint appointment for your TIE (Extranjería)', country: 'es' },
]

const today = () => new Date().toISOString().slice(0, 10)

export function Home() {
  const [letters, setLetters] = useState<Letter[]>()
  useEffect(() => { void listLetters().then(setLetters) }, [])

  return (
    <div className="stack-lg">
      <section className="hero">
        <h2 className="hero-title">Understand the official letter you just got.</h2>
        <p className="lede">Letters from the tax office, social security or immigration in Portugal and Spain, explained in plain English: what it is, the deadline, and what to do next. Your name, tax number and address never leave this device.</p>
        <a className="btn btn-primary btn-large" href="#/add">Add a letter</a>
        <ModelStatus />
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
                  <a href={`#/letter/${l.id}`} className={`letter-row urgency-${l.caseFile.urgency}`}>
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
        <p className="hint">Fictional letters with made-up people, written to look like the real ones.</p>
        {Object.values(bundledPacks).map((p) => (
          <div key={p.id}>
            <h3>{p.name}</h3>
            <ul className="samples">
              {SAMPLES.filter((s) => s.country === p.id).map((s) => <li key={s.id}><a href={`#/add/sample/${s.id}`}>{s.label}</a></li>)}
            </ul>
          </div>
        ))}
      </section>
    </div>
  )
}
