import { AddLetter } from './ui/AddLetter'
import { Home } from './ui/Home'
import { LetterView } from './ui/LetterView'
import { useRoute } from './ui/nav'

function Page({ route }: { route: string }) {
  const [, a, b] = route.split('/')
  if (a === 'add') return <AddLetter key={route} sample={b === 'sample' ? route.split('/')[3] : undefined} />
  if (a === 'letter' && b) return <LetterView key={b} id={b} />
  return <Home />
}

export default function App() {
  const route = useRoute()
  return (
    <div className="app">
      <header className="top">
        <a href="#/" className="wordmark"><h1>Decifra</h1></a>
        <a href="#/settings" className="top-link">Your data</a>
      </header>
      <main id="main">
        <Page route={route} />
      </main>
      <footer className="foot">
        <p>Decifra explains letters; it is not legal advice. Sample letters are fictional.</p>
      </footer>
    </div>
  )
}
