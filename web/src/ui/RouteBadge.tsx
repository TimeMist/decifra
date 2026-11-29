import type { InferenceSourceValue } from '../types'
import { Icon } from './Icons'

export function RouteBadge({ source, reason }: { source: InferenceSourceValue; reason?: string }) {
  const local = source === 'on_device'
  return (
    <span className={`badge ${local ? 'badge-local' : 'badge-cloud'}`} title={reason}>
      <Icon name={local ? 'device' : 'cloud'} size={16} />
      {local ? 'On your device' : 'Online, details hidden'}
    </span>
  )
}
