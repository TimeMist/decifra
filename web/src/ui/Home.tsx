import { useEffect, useState } from 'react'
import { daysLeft } from '../deadline/deadline'
import { restore } from '../redact/restore'
import { listLetters } from '../store/letters'
import type { Letter } from '../types'
import { bundledPacks } from '../jurisdiction'
import { Icon } from './Icons'
import { getCountry, setCountry } from './country'
import { ModelStatus } from './ModelStatus'
import { Stamp } from './Stamp'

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
  { id: 'imt-troca-carta', label: 'Driving licence exchange (IMT)', country: 'pt' },
  { id: 'camara-taxa', label: 'Unpaid municipal fee (Câmara Municipal)', country: 'pt' },
  { id: 'sns-taxas-moderadoras', label: 'Unpaid health user fees (SNS)', country: 'pt' },
  { id: 'irn-nacionalidade', label: 'Nationality application (IRN)', country: 'pt' },
  { id: 'es-aeat-requerimiento', label: 'Request for tax documents (Agencia Tributaria)', country: 'es' },
  { id: 'es-seguridad-social-deuda', label: 'Unpaid self-employed contributions (Seguridad Social)', country: 'es' },
  { id: 'es-extranjeria-huellas', label: 'Fingerprint appointment for your TIE (Extranjería)', country: 'es' },
]

const today = () => new Date().toISOString().slice(0, 10)
export const split = (label: string) => { const m = /^(.*) \((.*)\)$/.exec(label); return m ? { what: m[1], who: m[2] } : { what: label, who: '' } }

/** A fragment of a letter, annotated the way Decifra does it: the proof sits beside the promise. */
function Specimen() {
  return (
    <figure className="specimen" aria-label="Example: a letter with your name hidden and the deadline highlighted">
      <div className="sheet specimen-sheet" aria-hidden="true">
        Exmo. Senhor <span className="seal"><Icon name="lock" size={14} />your name</span>{'\n'}
        NIF: <span className="seal"><Icon name="lock" size={14} />tax number</span>{'\n\n'}
        Dispõe do prazo de <mark className="hl">15 dias úteis</mark> para apresentar defesa ou proceder ao pagamento da coima.
      </div>
      <div className="note specimen-note" aria-hidden="true">
          <h4>Deadline</h4>
        <p>15 working days</p>
      </div>
      <figcaption className="hint">We hide your name, address and ID numbers before anything is sent. Only the letter with those parts hidden is explained online.</figcaption>
    </figure>
  )
}

export function Home() {
  const [letters, setLetters] = useState<Letter[]>()
  const [country, setCountryState] = useState(getCountry)
  useEffect(() => { void listLetters().then(setLetters) }, [])

  return (
    <div className="stack-lg">
      <section className="hero">
        <div className="hero-copy">
          <h2 className="hero-title">Understand the official letter you just got.</h2>
          <p className="lede">Letters from the tax office, social security or immigration in Portugal and Spain, explained in plain English: what it is, the deadline, and what to do next. Your name, tax number and address never leave your phone or computer.</p>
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
                    <Stamp urgency={l.caseFile.urgency} small />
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
        <p className="hint">Made-up letters and people, written to look like real ones. Open one to see it, then let Decifra read it like a photo you took yourself.</p>
        <div className="country-tabs" role="tablist" aria-label="Country">
          {Object.values(bundledPacks).map((p) => (
            <button key={p.id} type="button" role="tab" id={`tab-${p.id}`} aria-selected={country === p.id} aria-controls="sample-grid"
              className={`country-tab${country === p.id ? ' country-tab-on' : ''}`} onClick={() => { setCountry(p.id); setCountryState(p.id) }}>
              {p.name}
            </button>
          ))}
        </div>
        <p className="hint">Letters you add are read as letters from {bundledPacks[country as keyof typeof bundledPacks]?.name ?? country}.</p>
        <ul className="samples" id="sample-grid" role="tabpanel" aria-labelledby={`tab-${country}`}>
          {SAMPLES.filter((s) => s.country === country).map((s) => {
            const { what, who } = split(s.label)
            return (
              <li key={s.id}>
                <a className="sample-card" href={`#/sample/${s.id}`} aria-label={s.label}>
                  <img className="sample-thumb" src={`samples/${s.id}.thumb.jpg`} alt="" width={360} height={456} loading="lazy" />
                  <span className="sample-from">{who}</span>
                  <span className="sample-what">{what}</span>
                </a>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
