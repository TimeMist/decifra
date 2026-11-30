import { AddLetter } from './ui/AddLetter'
import { Home } from './ui/Home'
import { LetterView } from './ui/LetterView'
import { Ask } from './ui/Ask'
import { Reply } from './ui/Reply'
import { Receipts } from './ui/Receipts'
import { SamplePreview } from './ui/SamplePreview'
import { Settings } from './ui/Settings'
import { useRoute } from './ui/nav'

function Page({ route }: { route: string }) {
  const [, a, b, c, d] = route.split('/')
  if (a === 'add') return <AddLetter key={route} sample={b === 'sample' ? c : undefined} format={d === 'scan' || d === 'pdf' ? d : 'photo'} />
  if (a === 'letter' && b && c === 'ask') return <Ask key={b} id={b} />
  if (a === 'letter' && b && c === 'reply') return <Reply key={b} id={b} />
  if (a === 'letter' && b && c === 'receipts') return <Receipts key={b} id={b} />
  if (a === 'letter' && b) return <LetterView key={b} id={b} />
  if (a === 'sample' && b) return <SamplePreview key={b} id={b} />
  if (a === 'settings') return <Settings />
  return <Home />
}

export default function App() {
  const route = useRoute()
  return (
    <div className="app">
      <header className="top">
        <a href="#/" className="wordmark"><img src="favicon.svg" alt="" width={32} height={32} /><h1>Decifra</h1></a>
        <a href="#/settings" className="top-link">Your data</a>
      </header>
      <main id="main">
        <Page route={route} />
      </main>
      <footer className="foot">
        <p>Sample letters use made-up people and are not real.</p>
      </footer>
    </div>
  )
}
