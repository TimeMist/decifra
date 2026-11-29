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
      {status === 'ready' && 'Private answers are on: your questions are answered on this computer, without sending them anywhere.'}
      {status === 'downloadable' && (
        <>
          This computer can answer your questions privately, without sending them anywhere.{' '}
          <button type="button" className="btn btn-small" onClick={download}>Turn on private answers</button>
        </>
      )}
      {status === 'downloading' && `Setting up private answers${progress !== undefined ? `: ${Math.round(progress * 100)}%` : '…'} You can keep using Decifra meanwhile.`}
      {status === 'unavailable' && "This browser can't explain letters by itself, so they are explained online, with your personal details hidden first."}
    </p>
  )
}
