// The bottom of every step in a session: what just happened, a quiet way out, and one big button.
import { Check, Lightbulb } from '@phosphor-icons/react'
import { useEffect, useRef, type ReactNode } from 'react'

export interface Feedback {
  tone: 'right' | 'wrong'
  title: string
  text?: ReactNode
}
export interface Press {
  text: string
  press: () => void
  off?: boolean
}

export const dialogOpen = () => document.querySelector('[role=dialog][data-open]') !== null

// Enter presses the big button. The number keys choose an answer.
export function SessionBar({
  button,
  quiet = [],
  feedback,
  compose,
  choices,
  onChoose,
}: {
  button: Press
  quiet?: (Press | false | null | undefined)[]
  feedback?: Feedback | null
  compose?: ReactNode
  choices?: string[] | null
  onChoose?: (choice: string) => void
}) {
  const live = useRef({ button, choices, onChoose })
  live.current = { button, choices, onChoose }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || dialogOpen()) return
      const t = e.target as Element,
        now = live.current
      if (e.key === 'Enter' && !e.shiftKey && !t.closest?.('button, a, summary, select')) {
        e.preventDefault()
        if (!e.repeat && !now.button.off) now.button.press()
        return
      }
      const choice = now.choices?.[Number(e.key) - 1]
      if (choice && !t.matches?.('textarea, input:not([type=radio])')) {
        e.preventDefault()
        now.onChoose?.(choice)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const rest = quiet.filter((q): q is Press => !!q)
  const Icon = feedback?.tone === 'right' ? Check : Lightbulb
  return (
    <footer className="bar" data-tone={feedback?.tone}>
      <div className="bar-in">
        {compose}
        <div className="say" role="status">
          {feedback && (
            <>
              <i data-tone={feedback.tone}>
                <Icon size={28} weight="bold" aria-hidden="true" />
              </i>
              <div>
                <h2>{feedback.title}</h2>
                {feedback.text && <div className="say-text">{feedback.text}</div>}
              </div>
            </>
          )}
        </div>
        {rest.length > 0 && (
          <div className="quiets">
            {rest.map((q) => (
              <button key={q.text} type="button" className="quiet" disabled={q.off} onClick={q.press}>
                {q.text}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="big" disabled={button.off} onClick={button.press}>
          {button.text}
        </button>
      </div>
    </footer>
  )
}
