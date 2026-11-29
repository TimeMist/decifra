import { useEffect, useState } from 'react'
import { getLetter, saveLetter } from '../store/letters'
import type { Letter } from '../types'
import { Icon } from './Icons'

/** undefined while loading, null when the letter isn't on this device. */
export function useLetter(id: string) {
  const [letter, setLetter] = useState<Letter | null>()
  useEffect(() => { void getLetter(id).then((l) => setLetter(l ?? null)) }, [id])
  const update = (l: Letter) => { setLetter(l); void saveLetter(l) }
  return [letter, update] as const
}

export function Missing() {
  return <p className="error" role="alert">This letter isn't saved on this phone or computer. <a href="#/">Go to your letters</a></p>
}

export function BackToLetter({ id }: { id: string }) {
  return <a className="back" href={`#/letter/${id}`}><Icon name="arrowLeft" size={18} />Back to the letter</a>
}
