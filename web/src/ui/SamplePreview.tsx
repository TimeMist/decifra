import { useEffect, useState } from 'react'
import { SAMPLES, split } from './Home'
import { Icon } from './Icons'

type View = 'photo' | 'scan'

/** A sample letter shown large, as a phone photo or a scan, before Decifra reads it. */
export function SamplePreview({ id }: { id: string }) {
  const sample = SAMPLES.find((s) => s.id === id)
  const [view, setView] = useState<View>('photo')
  const [pages, setPages] = useState<string[]>([])

  // Every page of the chosen version; a missing second page is answered with the app's own HTML, so check the type.
  useEffect(() => {
    let live = true
    const names = [`${id}.${view}.jpg`, `${id}.${view}-2.jpg`]
    void Promise.all(names.map(async (n) => {
      const r = await fetch(`samples/${n}`, { method: 'HEAD' }).catch(() => undefined)
      return r?.ok && r.headers.get('content-type')?.startsWith('image/') ? `samples/${n}` : undefined
    })).then((found) => { if (live) setPages(found.filter((p): p is string => !!p)) })
    return () => { live = false }
  }, [id, view])

  if (!sample) return <p className="error" role="alert">That sample letter doesn't exist. <a href="#/">Go back</a></p>
  const { what, who } = split(sample.label)

  return (
    <section className="preview stack">
      <a className="back" href="#/"><Icon name="arrowLeft" size={18} />All samples</a>
      <h2 className="page-title">{what}</h2>
      <p className="hint">A made-up letter from {who}. Decifra reads it on your device, hides your personal details, and shows you exactly what it will send before anything leaves your device.</p>
      <div className="view-tabs" role="tablist" aria-label="How the letter was captured">
        {(['photo', 'scan'] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} aria-controls="preview-pages"
            className={`country-tab${view === v ? ' country-tab-on' : ''}`} onClick={() => setView(v)}>
            {v === 'photo' ? 'Phone photo' : 'Scan'}
          </button>
        ))}
      </div>
      <a className="btn btn-primary btn-large preview-go" href={`#/add/sample/${id}${view === 'scan' ? '/scan' : ''}`}>Explain this letter</a>
      <div className="preview-pages" id="preview-pages" role="tabpanel">
        {pages.map((src, i) => (
          <img key={src} src={src} alt={`${view === 'photo' ? 'Phone photo' : 'Scan'} of the letter, page ${i + 1} of ${pages.length}`} />
        ))}
      </div>
    </section>
  )
}
