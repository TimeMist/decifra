// Seeds the public letter-type catalogue into Firestore with the caller's gcloud credentials (no service-account key).
// Run: node scripts/seed-catalogue.mjs
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const project = 'decifra-app'
const token = execSync('gcloud auth print-access-token').toString().trim()
const catalogue = JSON.parse(readFileSync(new URL('../samples/catalogue.json', import.meta.url), 'utf8'))
const str = (s) => ({ stringValue: s })

for (const [id, e] of Object.entries(catalogue)) {
  const body = { fields: { title: str(e.title), officialUrl: str(e.officialUrl), typicalDocuments: { arrayValue: { values: e.typicalDocuments.map(str) } } } }
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/catalogue/${id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  console.log(id, res.status)
}
