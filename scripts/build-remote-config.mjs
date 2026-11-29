// Compiles shared/brain into remoteconfig.template.json for `firebase deploy --only remoteconfig`.
// `prompts` and `redaction_rules` are kept, resolved for Portugal, for builds shipped before jurisdiction packs.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const load = (f) => JSON.parse(readFileSync(new URL(`../shared/brain/${f}`, import.meta.url), 'utf8'))
const param = (value, description) => ({ defaultValue: { value: JSON.stringify(value) }, valueType: 'JSON', description })

const prompts = load('prompts.json')
const packs = Object.fromEntries(readdirSync(new URL('../shared/brain/jurisdictions/', import.meta.url))
  .filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), load(`jurisdictions/${f}`)]))
const pt = packs.pt
// Builds before packs only know Finanças and AIMA (their schema enum and validator), so their prompts stay frozen.
const LEGACY_PT_VARS = {
  intro: 'You help immigrants in Portugal understand official letters from Finanças (the tax authority) and AIMA (the immigration agency).',
  agencyRule: 'agency is "financas", "aima" or "other". If this is not an official letter from either, use "other" and say so in summary.',
}
const legacyVars = { ...pt.promptVars, ...LEGACY_PT_VARS }
const ptPrompts = Object.fromEntries(Object.entries(prompts).map(([k, t]) => [k, t.replace(/\{\{(\w+)\}\}/g, (m, v) => legacyVars[v] ?? m)]))

const template = {
  parameters: {
    prompts_v2: param(prompts, 'Country-neutral prompt templates; {{vars}} come from each jurisdiction pack'),
    jurisdictions: param(packs, 'Jurisdiction packs by id: agencies, prompt vars, holidays, OCR language, redaction rules'),
    case_file_schema: param(load('case-file.schema.json'), 'JSON Schema of the case file (agency enum and letterType set per pack)'),
    routing: param(load('routing.json'), 'On-device routing thresholds'),
    cloud_model: { defaultValue: { value: 'gemini-3.5-flash-lite' }, valueType: 'STRING', description: 'Cloud Gemini model' },
    prompts: param(ptPrompts, 'Legacy (builds before packs): prompts resolved for Portugal'),
    redaction_rules: param(pt.redaction, 'Legacy (builds before packs): Portuguese redaction rules'),
  },
}

writeFileSync(new URL('../remoteconfig.template.json', import.meta.url), JSON.stringify(template, null, 2) + '\n')
console.log('wrote remoteconfig.template.json')
