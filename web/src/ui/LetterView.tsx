import { useEffect, useState } from 'react'
import { getCatalogueEntry, type CatalogueEntry } from '../catalogue'
import { businessDaysLeft, daysLeft } from '../deadline/deadline'
import { restore, restoreDeep } from '../redact/restore'
import { deleteLetter, getLetter, saveLetter } from '../store/letters'
import type { CaseFile, Letter } from '../types'
import { packFor } from '../jurisdiction'
import { AnnotatedLetter, type Note } from './AnnotatedLetter'
import { DeadlineCard, dueDate, formatDate } from './DeadlineCard'
import { Icon } from './Icons'
import { OfficialLinks } from './OfficialLinks'
import { go } from './nav'
import { RouteBadge } from './RouteBadge'
import { Stamp } from './Stamp'

const money = (v: number, currency: string) => new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(v)
const today = () => new Date().toISOString().slice(0, 10)

/** "12 working days left · Due ~1 Dec 2026 (estimate)", in the words the strip and the deadline note share. */
function timeLeft(cf: CaseFile, letter: Letter): string {
  const d = cf.deadline
  if (!d) return 'No deadline in the letter'
  const due = dueDate(d, letter.receivedOn, letter.country)
  if (!due) return d.kind === 'relative' ? `${d.count} ${d.unit === 'business_days' ? 'working days' : 'days'}, counted from ${d.from}` : ''
  const working = d.kind === 'relative' && d.unit === 'business_days'
  const n = working ? businessDaysLeft(due.date, today(), new Set(packFor(letter.country).holidays)) : daysLeft(due.date, today())
  const left = n < 0 ? 'Deadline passed' : n === 0 ? 'Due today' : `${n} ${working ? 'working ' : ''}day${n === 1 ? '' : 's'} left`
  return `${left} · Due ${due.estimate ? '~' : ''}${formatDate(due.date)}${due.estimate ? ' (estimate)' : ''}`
}

export function LetterView({ id }: { id: string }) {
  const [letter, setLetter] = useState<Letter | null>()
  const [catalogue, setCatalogue] = useState<CatalogueEntry | null>(null)

  useEffect(() => { void getLetter(id).then((l) => setLetter(l ?? null)) }, [id])
  useEffect(() => {
    if (letter) void getCatalogueEntry(letter.caseFile.agency, letter.caseFile.letterType).then(setCatalogue)
  }, [letter?.caseFile.agency, letter?.caseFile.letterType]) // eslint-disable-line react-hooks/exhaustive-deps

  if (letter === undefined) return <p className="status" role="status">Opening the letter…</p>
  if (letter === null) return <p className="error" role="alert">This letter isn't saved on this phone or computer. <a href="#/">Go to your letters</a></p>

  const update = (l: Letter) => { setLetter(l); void saveLetter(l) }
  const raw = letter.caseFile
  const cf = restoreDeep(raw, letter.redaction.map)
  const documents = [...new Set([...cf.documents, ...(catalogue?.typicalDocuments ?? [])])]
  const left = timeLeft(cf, letter)
  const nextStep = cf.nextSteps.findIndex((_, i) => !letter.doneSteps.includes(i))

  const notes: Note[] = []
  if (cf.deadline) {
    const d = cf.deadline
    const due = dueDate(d, letter.receivedOn, letter.country)
    const span = d.kind === 'relative' ? `${d.count} ${d.unit === 'business_days' ? 'working days' : 'days'}` : ''
    const text = d.kind === 'absolute' ? `Due ${formatDate(d.date)}` : due ? `${span} → ~${formatDate(due.date)}` : `${span} from ${d.from}`
    notes.push({ id: 'deadline', title: 'Deadline', quote: raw.deadline?.sourceQuote, body: <p>{text}</p> })
  }
  if (cf.amount) notes.push({ id: 'amount', title: 'Amount', quote: raw.amount?.sourceQuote, body: <p className="note-figure">{money(cf.amount.value, cf.amount.currency)}</p> })
  if (cf.nextSteps.length) {
    notes.push({
      id: 'todo', title: 'What to do',
      body: <><p>{nextStep >= 0 ? cf.nextSteps[nextStep] : 'All steps ticked.'}</p><a href="#todo" onClick={(e) => { e.preventDefault(); document.getElementById('todo')?.scrollIntoView({ behavior: 'smooth' }) }}>All {cf.nextSteps.length} steps <Icon name="arrowUp" size={14} /></a></>,
    })
  }

  return (
    <article className="letter">
      <header className={`summary summary-${cf.urgency}`}>
        <Stamp urgency={cf.urgency} />
        <div className="summary-text">
          <h2 className="summary-title">{restore(letter.title, letter.redaction.map)}</h2>
          <p className="summary-meta">{left.replace(/ \(estimate\)$/, '')}{left.endsWith('(estimate)') && <small> (estimate)</small>}</p>
        </div>
      </header>

      {cf.agency === 'other' && <p className="notice">This doesn't look like an official letter from {packFor(letter.country).agenciesLabel}.</p>}

      {cf.nextSteps.length > 0 && (
        <section id="todo" className="todo-card" aria-labelledby="todo-title">
          <h3 id="todo-title">What to do</h3>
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

      <section className="original" aria-labelledby="original-title">
        <div className="original-head">
          <h3 id="original-title">Your letter</h3>
          <p className="hint">We hid your personal details before sending. Tap one to show it; it stays on your device.</p>
        </div>
        <AnnotatedLetter text={letter.redaction.redacted} map={letter.redaction.map} glossary={cf.glossary} notes={notes} />
        <p className="meta-row">
          <RouteBadge source={letter.caseSource} />
          {catalogue && <a href={catalogue.officialUrl} target="_blank" rel="noreferrer">{catalogue.title}: official site</a>}
        </p>
      </section>

      <section className="details stack" aria-labelledby="means-title">
        <h3 id="means-title">What it means</h3>
        <p className="lede">{cf.summary}</p>
        <p>{cf.explanation}</p>

        <div className="facts">
          <DeadlineCard deadline={cf.deadline} receivedOn={letter.receivedOn} country={letter.country} onReceived={(d) => update({ ...letter, receivedOn: d })} />
          <div className="fact">
            <h3>Amount</h3>
            <p className="fact-value">{cf.amount ? money(cf.amount.value, cf.amount.currency) : 'Not found in the letter'}</p>
            {cf.amount && <p className="quote">“{cf.amount.sourceQuote}”</p>}
          </div>
        </div>

        {documents.length > 0 && (
          <section>
            <h3>What to bring or send</h3>
            <ul className="docs">{documents.map((d) => <li key={d}>{d}</li>)}</ul>
          </section>
        )}

        <OfficialLinks country={letter.country} texts={[cf.summary, cf.explanation, ...cf.nextSteps, ...documents, letter.redaction.redacted]} />

        {cf.consequencesIfIgnored && (
          <section>
            <h3>If you don't act</h3>
            <p>{cf.consequencesIfIgnored}</p>
          </section>
        )}

        <p className="disclaimer">This is an explanation, not legal advice. Check with the agency.</p>
        <p className="row">
          <a className="btn btn-quiet" href={`#/letter/${letter.id}/receipts`}>What was sent online</a>
          <button type="button" className="btn btn-quiet btn-danger-text"
            onClick={() => { if (confirm('Delete this letter? It\'s only saved here, so this can\'t be undone.')) void deleteLetter(letter.id).then(() => go('/')) }}>
            Delete this letter
          </button>
        </p>
      </section>

      <nav className="dock" aria-label="Letter actions">
        <a className="btn btn-primary" href={`#/letter/${letter.id}/ask`}><Icon name="chat" />Ask about this letter</a>
        <a className="btn" href={`#/letter/${letter.id}/reply`}><Icon name="pencil" />Draft a reply</a>
      </nav>
    </article>
  )
}
