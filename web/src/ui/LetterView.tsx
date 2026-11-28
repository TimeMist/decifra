import { useEffect, useState } from 'react'
import { getCatalogueEntry, type CatalogueEntry } from '../catalogue'
import { restoreDeep } from '../redact/restore'
import { deleteLetter, getLetter, saveLetter } from '../store/letters'
import type { Letter } from '../types'
import { packFor } from '../jurisdiction'
import { DeadlineCard } from './DeadlineCard'
import { go } from './nav'
import { OriginalText } from './OriginalText'
import { RouteBadge } from './RouteBadge'

const URGENCY = { act_now: 'Act now', soon: 'Act soon', info_only: 'For your information' } as const
const money = (v: number, currency: string) => new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(v)

export function LetterView({ id }: { id: string }) {
  const [letter, setLetter] = useState<Letter | null>()
  const [catalogue, setCatalogue] = useState<CatalogueEntry | null>(null)

  useEffect(() => { void getLetter(id).then((l) => setLetter(l ?? null)) }, [id])
  useEffect(() => {
    if (letter) void getCatalogueEntry(letter.caseFile.agency, letter.caseFile.letterType).then(setCatalogue)
  }, [letter?.caseFile.agency, letter?.caseFile.letterType]) // eslint-disable-line react-hooks/exhaustive-deps

  if (letter === undefined) return <p className="status" role="status">Opening the letter…</p>
  if (letter === null) return <p className="error" role="alert">This letter isn't on this device. <a href="#/">Go to your letters</a></p>

  const update = (l: Letter) => { setLetter(l); void saveLetter(l) }
  const cf = restoreDeep(letter.caseFile, letter.redaction.map)
  const documents = [...new Set([...cf.documents, ...(catalogue?.typicalDocuments ?? [])])]

  return (
    <article className="letter">
      <div className="letter-main stack">
        <p className={`urgency urgency-tag-${cf.urgency}`}>{URGENCY[cf.urgency]}</p>
        <h2 className="letter-heading">{cf.summary}</h2>
        {cf.agency === 'other' && <p className="notice">This doesn't look like an official letter from {packFor(letter.country).agenciesLabel}.</p>}
        <p className="meta-row">
          <RouteBadge source={letter.caseSource} />
          {catalogue && <a href={catalogue.officialUrl} target="_blank" rel="noreferrer">{catalogue.title}: official site</a>}
        </p>

        <div className="facts">
          <DeadlineCard deadline={cf.deadline} receivedOn={letter.receivedOn} country={letter.country} onReceived={(d) => update({ ...letter, receivedOn: d })} />
          <div className="fact">
            <h3>Amount</h3>
            <p className="fact-value">{cf.amount ? money(cf.amount.value, cf.amount.currency) : 'Not found in the letter'}</p>
            {cf.amount && <p className="quote">“{cf.amount.sourceQuote}”</p>}
          </div>
        </div>

        <section>
          <h3>What it means</h3>
          <p>{cf.explanation}</p>
        </section>

        {cf.nextSteps.length > 0 && (
          <section>
            <h3>What to do</h3>
            <ol className="todo">
              {cf.nextSteps.map((s, i) => (
                <li key={i}>
                  <label>
                    <input type="checkbox" checked={letter.doneSteps.includes(i)}
                      onChange={(e) => update({ ...letter, doneSteps: e.target.checked ? [...letter.doneSteps, i] : letter.doneSteps.filter((x) => x !== i) })} />
                    <span>{s}</span>
                  </label>
                </li>
              ))}
            </ol>
          </section>
        )}

        {documents.length > 0 && (
          <section>
            <h3>What to bring or send</h3>
            <ul className="docs">{documents.map((d) => <li key={d}>{d}</li>)}</ul>
          </section>
        )}

        {cf.consequencesIfIgnored && (
          <section>
            <h3>If you don't act</h3>
            <p>{cf.consequencesIfIgnored}</p>
          </section>
        )}

        <nav className="actions" aria-label="Letter actions">
          <a className="btn btn-primary" href={`#/letter/${letter.id}/ask`}>Ask about this letter</a>
          <a className="btn" href={`#/letter/${letter.id}/reply`}>Draft a reply</a>
          <a className="btn btn-quiet" href={`#/letter/${letter.id}/receipts`}>What left your device</a>
        </nav>

        <p className="disclaimer">This is an explanation, not legal advice. Check with the agency.</p>
        <button type="button" className="btn btn-quiet btn-danger-text"
          onClick={() => { if (confirm('Delete this letter from this device? This can\'t be undone.')) void deleteLetter(letter.id).then(() => go('/')) }}>
          Delete this letter
        </button>
      </div>
      <OriginalText text={letter.originalText} glossary={cf.glossary} />
    </article>
  )
}
