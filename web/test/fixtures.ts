import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

// Tests run from web/; jsdom makes import.meta.url non-file, so resolve from cwd.
const dir = resolve(process.cwd(), '../samples/letters')
const raw = (name: string) => readFileSync(resolve(dir, `${name}.txt`), 'utf8')

export const SAMPLE_NAMES = readdirSync(dir).filter((f) => f.endsWith('.txt')).map((f) => f.replace(/\.txt$/, ''))

/** The letter text, without its `--- PII ---` footer. */
export const letter = (name: string) => raw(name).split('--- PII ---')[0].trimEnd() + '\n'

/** The real personal values the letter contains, from its footer. */
export const piiOf = (name: string) => raw(name).split('--- PII ---')[1].split('\n').map((l) => l.trim()).filter(Boolean)

export const squash = (s: string) => s.replace(/\s+/g, ' ')
