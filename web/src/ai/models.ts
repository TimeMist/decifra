import { getGenerativeModel, InferenceMode } from 'firebase/ai'
import { initFirebase } from '../firebase'
import { DEVICE_CREATE_OPTIONS } from '../route/route'
import type { Brain, InferenceSourceValue, Route } from '../types'

// Never PREFER_* modes: their silent fallback could send unredacted text to the cloud.

/** On-device only. Unredacted text may only ever go through this model. */
export function localModel(schema?: object) {
  return getGenerativeModel(initFirebase().ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: DEVICE_CREATE_OPTIONS,
      ...(schema ? { promptOptions: { responseConstraint: schema } } : {}),
    },
  } as Parameters<typeof getGenerativeModel>[1])
}

/** Cloud only. Callers must pass redacted text. */
export function cloudModel(brain: Brain, schema?: object) {
  return getGenerativeModel(initFirebase().ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: brain.cloudModel,
      ...(schema ? { generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema } } : {}),
    },
  } as Parameters<typeof getGenerativeModel>[1])
}

export async function generate(route: Route, prompt: string, brain: Brain, schema?: object) {
  const model = route === 'local' ? localModel(schema) : cloudModel(brain, schema)
  const { response } = await model.generateContent(prompt)
  const source: InferenceSourceValue = (response.inferenceSource as InferenceSourceValue | undefined) ?? (route === 'local' ? 'on_device' : 'in_cloud')
  return { text: response.text(), source }
}

/** Starts Chrome's on-device model download. Must be called from a user gesture. */
export function startDeviceDownload(onProgress: (p: number) => void) {
  return localModel().initializeDeviceModel?.(onProgress)
}

export const fill = (template: string, vars: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (m, k: string) => vars[k] ?? m)

/** Swap real values back to their placeholders (longest first), for anything that leaves the device. */
export function reRedact(s: string, map: Record<string, string>): string {
  return Object.entries(map)
    .sort((a, b) => b[1].length - a[1].length)
    .reduce((acc, [key, value]) => acc.split(value).join(key), s)
}

export function parseJson<T>(text: string): T {
  return JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) as T
}
