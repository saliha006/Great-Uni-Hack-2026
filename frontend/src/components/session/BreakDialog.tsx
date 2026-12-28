// A calm break with a countdown. Ending early is fine; no guilt copy.
import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useState } from 'react'
import type { Method } from '../../api/types'
import { Dial } from '../Dial'

export function BreakDialog({ seconds, message, method, onEnd }: { seconds: number; message: string; method: Method; onEnd: () => void }) {
  const [until] = useState(() => Date.now() + seconds * 1000)
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.round((until - Date.now()) / 1000))), 1000)
    return () => clearInterval(t)
  }, [until])
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onEnd()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="sheet rest">
          <Dialog.Title className="h2">{left ? 'Take a breather' : 'Ready when you are'}</Dialog.Title>
          <Dialog.Description>{message}</Dialog.Description>
          <div className="rest-dial">
            <Dial minutes={left / 60} turn={seconds / 60} method={method} label={`${clock} of the break left`}>
              <b>{clock}</b>
            </Dial>
          </div>
          <p>Stand up, get some water, look away from the screen.</p>
          <button type="button" className="big" onClick={onEnd}>
            {left ? 'End the break' : "I'm back"}
          </button>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
