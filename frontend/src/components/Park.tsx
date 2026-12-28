// Save a question without leaving the session. The button, or Q when not typing.
import { Dialog } from '@base-ui/react/dialog'
import { NotePencil } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addQuestion } from '../lib/local'
import { dialogOpen } from './SessionBar'

export function Park({ subjectId, subjectName, context }: { subjectId: number; subjectName: string; context?: string }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const back = useRef<HTMLElement | 'mouse' | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as Element).closest?.('textarea, select, input:not([type=radio])')
      if (e.key.toLowerCase() !== 'q' || e.metaKey || e.ctrlKey || e.altKey || typing || dialogOpen()) return
      e.preventDefault()
      back.current =
        document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : 'mouse'
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (!saved) return
    const t = setTimeout(() => setSaved(false), 4000)
    return () => clearTimeout(t)
  }, [saved])

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    addQuestion(context ? `${text.trim()}\n(while on: ${context})` : text.trim(), subjectId, subjectName)
    setText('')
    setOpen(false)
    setSaved(true)
  }
  const focusBack = () => {
    if (back.current === 'mouse') return false
    return back.current?.isConnected ? back.current : true
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="tool"
        onClick={(e) => {
          back.current = e.detail ? 'mouse' : null
        }}
      >
        <NotePencil size={26} aria-hidden="true" />
        <span>Park a question</span>
        <kbd aria-hidden="true">Q</kbd>
      </Dialog.Trigger>
      <p role="status" className="said" data-on={saved || undefined}>
        {saved ? 'Saved in Questions.' : ''}
      </p>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="sheet" finalFocus={focusBack}>
          <form onSubmit={save}>
            <Dialog.Title className="h2">Park a question</Dialog.Title>
            <Dialog.Description>Write it down and carry on. It will wait in Questions.</Dialog.Description>
            <label>
              <span className="sr-only">Your question</span>
              <textarea
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) save(e)
                }}
              />
            </label>
            <div className="acts">
              <Dialog.Close className="quiet">Cancel</Dialog.Close>
              <button className="big" disabled={!text.trim()}>
                Save question
              </button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
