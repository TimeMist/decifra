// Fails the build if the App Check debug token from .env.local ever ends up in the public bundle.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const env = existsSync(join(root, '.env.local')) ? readFileSync(join(root, '.env.local'), 'utf8') : ''
const token = /^VITE_APPCHECK_DEBUG_TOKEN=(.+)$/m.exec(env)?.[1]?.trim()
if (!token) process.exit(0)

const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]))
const leaks = files(join(root, 'dist')).filter((f) => /\.(js|html|map)$/.test(f) && readFileSync(f, 'utf8').includes(token))
if (leaks.length) {
  console.error(`App Check debug token found in: ${leaks.join(', ')}`)
  process.exit(1)
}
console.log('check-dist: no debug token in dist')
