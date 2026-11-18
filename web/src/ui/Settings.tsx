import { useState } from 'react'
import { deleteEverything } from '../store/letters'

export function Settings() {
  const [done, setDone] = useState(false)
  return (
    <section className="stack">
      <h2>Your data</h2>
      <p className="lede">Your letters, the explanations and the list of what was sent are stored only in this browser. Decifra has no account and keeps nothing about you on a server.</p>
      <p>When a letter is explained in the cloud, the redacted text goes to Google's Gemini model through Firebase. Your personal details are replaced by seals before it leaves, and you see it first.</p>
      {done
        ? <p className="device device-ready" role="status">Everything is deleted from this device.</p>
        : (
          <button type="button" className="btn btn-danger"
            onClick={() => { if (confirm("Delete every letter and receipt from this device? This can't be undone.")) void deleteEverything().then(() => setDone(true)) }}>
            Delete everything
          </button>
        )}
    </section>
  )
}
