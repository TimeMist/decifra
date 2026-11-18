import { fetchAndActivate, getAll, getRemoteConfig } from 'firebase/remote-config'
import prompts from '../../shared/brain/prompts.json'
import caseFileSchema from '../../shared/brain/case-file.schema.json'
import redaction from '../../shared/brain/redaction-rules.json'
import routing from '../../shared/brain/routing.json'
import { initFirebase } from './firebase'
import type { Brain, RedactionRules } from './types'

export const defaultBrain: Brain = {
  prompts,
  caseFileSchema,
  redaction: redaction as RedactionRules,
  routing,
  cloudModel: 'gemini-3.5-flash-lite',
}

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

/** Each Remote Config param falls back to the bundled default on its own. */
export function parseBrain(values: Record<string, string>): Brain {
  return {
    prompts: json(values.prompts, defaultBrain.prompts),
    caseFileSchema: json(values.case_file_schema, defaultBrain.caseFileSchema),
    redaction: json(values.redaction_rules, defaultBrain.redaction),
    routing: json(values.routing, defaultBrain.routing),
    cloudModel: values.cloud_model || defaultBrain.cloudModel,
  }
}

export async function loadBrain(): Promise<Brain> {
  try {
    const rc = getRemoteConfig(initFirebase().app)
    rc.settings.minimumFetchIntervalMillis = 3_600_000
    await fetchAndActivate(rc)
    const values = Object.fromEntries(Object.entries(getAll(rc)).map(([k, v]) => [k, v.asString()]))
    return parseBrain(values)
  } catch (e) {
    console.warn('Remote Config unavailable, using bundled brain', e)
    return defaultBrain
  }
}
