import { useEffect, useState } from 'react'
import { listReceipts } from '../store/receipts'
import type { Receipt } from '../types'
import { Icon } from './Icons'
import { RedactedText } from './RedactedText'
import { BackToLetter } from './useLetter'

const KIND = { read: 'Explaining the letter', followup: 'A follow-up question', reply: 'Drafting a reply' } as const

export function Receipts({ id }: { id: string }) {
  const [receipts, setReceipts] = useState<Receipt[]>()
  useEffect(() => { void listReceipts(id).then(setReceipts) }, [id])

  return (
    <section className="stack">
      <BackToLetter id={id} />
      <h2 className="page-title">What left your device</h2>
      <p className="lede">Every request sent to the cloud for this letter, exactly as it was sent. Blue seals mark details that stayed on this device.</p>
      {receipts?.length === 0 && <p className="empty-local"><Icon name="device" />Nothing from this letter has left your device.</p>}
      {receipts?.map((r) => (
        <article key={r.id} className="receipt">
          <header className="receipt-head">
            <h3>{KIND[r.kind]}</h3>
            <p className="hint">{new Date(r.at).toLocaleString('en-GB')} · sent to {r.model}</p>
          </header>
          <RedactedText text={r.sentText} />
        </article>
      ))}
    </section>
  )
}
