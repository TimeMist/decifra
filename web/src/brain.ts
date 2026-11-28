import { fetchAndActivate, getAll, getRemoteConfig } from 'firebase/remote-config'
import prompts from '../../shared/brain/prompts.json'
import caseFileSchema from '../../shared/brain/case-file.schema.json'
import routing from '../../shared/brain/routing.json'
import { initFirebase } from './firebase'
import { bundledPacks, DEFAULT_COUNTRY, resolveBrain } from './jurisdiction'
import type { Brain, Jurisdiction } from './types'

const CLOUD_MODEL = 'gemini-3.5-flash-lite'

export const defaultBrain: Brain = resolveBrain(prompts, caseFileSchema, bundledPacks[DEFAULT_COUNTRY], { routing, cloudModel: CLOUD_MODEL })

/** A remote object value merged over its bundled default, so a value from an older release can't drop new fields. */
function json<T extends object>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    const v: unknown = JSON.parse(raw)
    return v && typeof v === 'object' && !Array.isArray(v) ? { ...fallback, ...v } : fallback
  } catch {
    return fallback
  }
}

/** A remote pack merged over the bundled one, one level deeper for its redaction rules. */
function packParam(raw: string | undefined, id: string): Jurisdiction {
  const base = bundledPacks[id]
  const remote = json<Record<string, Partial<Jurisdiction>>>(raw, {})[id]
  if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return base
  const redaction = remote.redaction && typeof remote.redaction === 'object' ? { ...base.redaction, ...remote.redaction } : base.redaction
  return { ...base, ...remote, id, redaction }
}

/**
 * Each Remote Config param falls back to the bundled default on its own. `prompts_v2` (templates) and `jurisdictions`
 * replaced `prompts` and `redaction_rules`, which stay in the template, resolved for Portugal, for builds already shipped.
 */
export function parseBrain(values: Record<string, string>, country = DEFAULT_COUNTRY): Brain {
  return resolveBrain(
    json(values.prompts_v2, prompts),
    json(values.case_file_schema, caseFileSchema),
    packParam(values.jurisdictions, bundledPacks[country] ? country : DEFAULT_COUNTRY),
    { routing: json(values.routing, routing), cloudModel: values.cloud_model || CLOUD_MODEL },
  )
}

export async function loadBrain(country = DEFAULT_COUNTRY): Promise<Brain> {
  try {
    const rc = getRemoteConfig(initFirebase().app)
    rc.settings.minimumFetchIntervalMillis = 3_600_000
    await fetchAndActivate(rc)
    const values = Object.fromEntries(Object.entries(getAll(rc)).map(([k, v]) => [k, v.asString()]))
    return parseBrain(values, country)
  } catch (e) {
    console.warn('Remote Config unavailable, using bundled brain', e)
    return parseBrain({}, country)
  }
}
