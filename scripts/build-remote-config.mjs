// Compiles shared/brain/*.json into remoteconfig.template.json for `firebase deploy --only remoteconfig`.
import { readFileSync, writeFileSync } from 'node:fs'

const read = (f) => JSON.stringify(JSON.parse(readFileSync(new URL(`../shared/brain/${f}`, import.meta.url), 'utf8')))
const param = (value, description) => ({ defaultValue: { value }, valueType: 'JSON', description })

const template = {
  parameters: {
    prompts: param(read('prompts.json'), 'Prompts for readLetter, followUp and reply'),
    case_file_schema: param(read('case-file.schema.json'), 'JSON Schema of the case file'),
    redaction_rules: param(read('redaction-rules.json'), 'On-device redaction rules'),
    routing: param(read('routing.json'), 'On-device routing thresholds'),
    cloud_model: { defaultValue: { value: 'gemini-3.5-flash-lite' }, valueType: 'STRING', description: 'Cloud Gemini model' },
  },
}

writeFileSync(new URL('../remoteconfig.template.json', import.meta.url), JSON.stringify(template, null, 2) + '\n')
console.log('wrote remoteconfig.template.json')
