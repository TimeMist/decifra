import { useEffect, useState } from 'react'
import { startDeviceDownload } from '../ai/models'
import { deviceStatus, type DeviceStatus } from '../route/route'

export function ModelStatus() {
  const [status, setStatus] = useState<DeviceStatus | 'checking'>('checking')
  const [progress, setProgress] = useState<number>()

  useEffect(() => { void deviceStatus().then(setStatus) }, [])

  function download() {
    setStatus('downloading')
    void Promise.resolve(startDeviceDownload((p) => { setProgress(p); if (p >= 1) void deviceStatus().then(setStatus) }))
      .catch(() => setStatus('unavailable'))
  }

  if (status === 'checking') return null
  return (
    <p className={`device device-${status}`} role="status">
      {status === 'ready' && 'On-device AI is ready. Follow-up questions are answered on this computer.'}
      {status === 'downloadable' && (
        <>
          This computer can run AI on-device. Turn it on to answer follow-up questions without the cloud.{' '}
          <button type="button" className="btn btn-small" onClick={download}>Turn on on-device AI</button>
        </>
      )}
      {status === 'downloading' && `Downloading the on-device model${progress !== undefined ? `: ${Math.round(progress * 100)}%` : '…'} Letters still work meanwhile.`}
      {status === 'unavailable' && "This browser can't run on-device AI, so letters are explained in the cloud after your details are removed."}
    </p>
  )
}
