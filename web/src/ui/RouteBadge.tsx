import type { InferenceSourceValue } from '../types'

export function RouteBadge({ source, reason }: { source: InferenceSourceValue; reason?: string }) {
  const local = source === 'on_device'
  return (
    <span className={`badge ${local ? 'badge-local' : 'badge-cloud'}`} title={reason}>
      <span aria-hidden="true" className="badge-dot" />
      {local ? 'On this device' : 'Cloud, redacted'}
    </span>
  )
}
