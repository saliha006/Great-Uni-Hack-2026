// "Ask your notes": a tutor that answers only with quotes from the student's own notes. Needs the backend.
import { Dialog } from '@base-ui/react/dialog'
import { ChatCircleText, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api/client'
import type { AskResult } from '../api/types'
import { plain } from '../lib/method'
import { QuizCard } from './QuizCard'

type Turn = { q: string; a: AskResult }
const TRY = ['What is the main idea?', 'Quiz me']

export function AskNotes({ subjectId, sessionId }: { subjectId: number; sessionId?: number }) {
  const [text, setText] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ block: 'nearest' })
  }, [turns.length])

  const ask = async (q: string) => {
    if (!q.trim() || busy) return
    setBusy(true)
    try {
      const a = await api.ask(subjectId, q, sessionId)
      setTurns((t) => [...t, { q, a }])
      setText('')
    } catch (e) {
      setTurns((t) => [...t, { q, a: { intent: 'NOT_IN_NOTES', message: (e as Error).message, answer: [] } }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog.Root>
      <Dialog.Trigger className="tool" aria-label="Ask your notes">
        <ChatCircleText size={26} aria-hidden="true" />
        <span>Ask your notes</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="sheet side">
          <header>
            <Dialog.Title className="h2">Ask your notes</Dialog.Title>
            <Dialog.Close className="close" aria-label="Close">
              <X size={26} weight="bold" />
            </Dialog.Close>
          </header>
          <div className="side-body" aria-live="polite">
            <Dialog.Description className="note">
              Every answer quotes your notes.{sessionId ? " It won't give away the question you're on." : ''}
            </Dialog.Description>
            {turns.length === 0 && (
              <div className="acts start">
                {TRY.map((s) => (
                  <button key={s} type="button" className="soft" disabled={busy} onClick={() => void ask(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className="msgs">
                <div className="you">
                  <p>{t.q}</p>
                </div>
                <div className="sam">
                  {t.a.message && <p>{t.a.message}</p>}
                  {t.a.answer.map((s, j) => (
                    <div key={j}>
                      <p>{s.text}</p>
                      <blockquote>
                        {s.quote}
                        <cite>From {plain(s.label)}</cite>
                      </blockquote>
                    </div>
                  ))}
                  {t.a.hint && (
                    <div>
                      <p>
                        <b>A hint instead: </b>
                        {plain(t.a.hint.text)}
                      </p>
                      {t.a.hint.quote && <blockquote>{t.a.hint.quote}</blockquote>}
                    </div>
                  )}
                </div>
                {t.a.quiz?.map((q) => (
                  <QuizCard key={q.qid} subjectId={subjectId} {...q} />
                ))}
              </div>
            ))}
            <span ref={end} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void ask(text)
            }}
          >
            <label>
              <span className="sr-only">Your question</span>
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Your question" />
            </label>
            <button className="big" disabled={busy || !text.trim()}>
              {busy ? 'Looking' : 'Ask'}
            </button>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
