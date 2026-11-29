import { officialLinks, packFor } from '../jurisdiction'
import { Icon } from './Icons'

/** Official pages for the forms and services these texts mention. Curated per country; the AI never supplies links. */
export function OfficialLinks({ texts, country, title = 'Official pages' }: { texts: string[]; country?: string; title?: string }) {
  const links = officialLinks(texts, packFor(country))
  if (!links.length) return null
  return (
    <section className="official-links" aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {links.map((l) => (
          <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{l.title}<Icon name="external" size={14} /></a></li>
        ))}
      </ul>
    </section>
  )
}
