import es from '../../shared/brain/jurisdictions/es.json'
import pt from '../../shared/brain/jurisdictions/pt.json'
import type { Brain, Jurisdiction } from './types'

/** Bundled packs by id. Holidays and OCR language are read from here, not Remote Config, so they work offline and synchronously. */
export const bundledPacks: Record<string, Jurisdiction> = { pt: pt as Jurisdiction, es: es as Jurisdiction }
export const DEFAULT_COUNTRY = 'pt'
export const packFor = (id: string | undefined) => bundledPacks[id ?? DEFAULT_COUNTRY] ?? bundledPacks[DEFAULT_COUNTRY]

/** Fills a pack's prompt vars, leaving per-call vars such as {{letter}} in place. */
const fillVars = (t: string, vars: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (m, k: string) => vars[k] ?? m)

/** Prompts, schema and rules for one country, from the country-neutral templates and that country's pack. */
export function resolveBrain(templates: Brain['prompts'], schema: Record<string, unknown>, pack: Jurisdiction,
  rest: Pick<Brain, 'routing' | 'cloudModel'>): Brain {
  const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>
  return {
    prompts: {
      readLetter: fillVars(templates.readLetter, pack.promptVars),
      followUp: fillVars(templates.followUp, pack.promptVars),
      reply: fillVars(templates.reply, pack.promptVars),
    },
    caseFileSchema: {
      ...schema,
      properties: {
        ...props,
        agency: { ...props.agency, enum: [...pack.agencies, 'other'] },
        letterType: { ...props.letterType, description: pack.letterTypes },
      },
    },
    redaction: pack.redaction,
    jurisdiction: pack,
    ...rest,
  }
}

/** The pack's official pages whose names appear in any of `texts`, in the pack's order, each once. */
export function officialLinks(texts: string[], pack: Pick<Jurisdiction, 'documentLinks'>): { title: string; url: string }[] {
  const all = texts.join('\n')
  return (pack.documentLinks ?? []).filter((l) => new RegExp(l.match, 'iu').test(all)).map(({ title, url }) => ({ title, url }))
}
