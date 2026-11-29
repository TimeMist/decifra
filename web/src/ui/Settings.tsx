import { useState } from 'react'
import { bundledPacks } from '../jurisdiction'
import { deleteEverything } from '../store/letters'
import { getCountry, setCountry } from './country'
import { Icon } from './Icons'

export function Settings() {
  const [done, setDone] = useState(false)
  const [country, setCountryState] = useState(getCountry)
  return (
    <div className="stack settings">
    <section className="panel stack" aria-labelledby="where-title">
      <h2 id="where-title">Where you live</h2>
      <label>
        <span className="label">Letters you add are read as letters from</span>
        <select value={country} onChange={(e) => { setCountry(e.target.value); setCountryState(e.target.value) }}>
          {Object.values(bundledPacks).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <p className="hint">This sets which identity numbers are hidden and which holidays count. Letters you already added keep their country.</p>
    </section>
    <section className="panel stack" aria-labelledby="data-title">
      <h2 id="data-title">Your data</h2>
      <p className="lede">Your letters, their explanations and the list of what was sent are stored only in this browser. There is no account.</p>
      <p>What does leave this device, and why:</p>
      <ul className="docs">
        <li>The redacted letter, follow-up or reply you approved, when it's explained in the cloud by Google's Gemini through Firebase. You see it first, with your details sealed.</li>
        <li>An anonymous sign-in ID and an App Check token, so the service can't be abused. They carry no name or email.</li>
        <li>The type of letter (for example "AIMA appointment summons" or "Agencia Tributaria request for documents"), to look up its public list of typical documents.</li>
        <li>A request for the typefaces, to Google Fonts.</li>
      </ul>
    </section>
    <section className="panel panel-danger stack" aria-label="Delete your data">
      {done
        ? <p className="empty-local" role="status"><Icon name="check" />Everything is deleted from this device.</p>
        : (
          <>
            <p>Delete every letter, explanation and receipt from this browser. This can't be undone.</p>
            <button type="button" className="btn btn-danger"
              onClick={() => { if (confirm("Delete every letter and receipt from this device? This can't be undone.")) void deleteEverything().then(() => setDone(true)) }}>
              <Icon name="trash" />Delete everything
            </button>
          </>
        )}
    </section>
    </div>
  )
}
