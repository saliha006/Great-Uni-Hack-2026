// One tutor or study-set question, answered through the same hint ladder as a session.
import { Check, Lightbulb } from '@phosphor-icons/react'
import { useState } from 'react'
import { api } from '../api/client'
import type { AnswerResult } from '../api/types'
import { plain } from '../lib/method'
import { feedbackFor, ladderOpen, WorkedAnswer } from './HintLadder'
import { Choices } from './session/Answers'
import { Button, ErrorBox } from './ui'

export function QuizCard({
  subjectId,
  qid,
  kind,
  prompt,
  options,
  quote,
  source,
  marks,
}: {
  subjectId: number
  qid: string
  kind: string
  prompt: string
  options?: string[] | null
  quote?: string | null
  source?: string
  marks?: number | null
}) {
  const [answer, setAnswer] = useState('')
  const [previous, setPrevious] = useState<string[]>([])
  const [result, setResult] = useState<AnswerResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [started] = useState(() => Date.now())
  const open = ladderOpen(result),
    over = result !== null && !open
  const pickOne = kind === 'MCQ' && options?.length ? options : null

  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api.quizAnswer(subjectId, { qid, answer, latency_ms: Date.now() - started, previous })
      if (r.signal === 'ATTEMPT') setPrevious((p) => [...p, answer])
      setResult(r)
      if (ladderOpen(r)) setAnswer('')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const f = result && feedbackFor(result, !!pickOne)
  const Icon = f?.tone === 'right' ? Check : Lightbulb
  return (
    <form
      className="quiz ask"
      onSubmit={(e) => {
        e.preventDefault()
        if (answer.trim() && !over && !busy) void send()
      }}
    >
      <fieldset disabled={over || busy}>
        <legend>
          <h2>{prompt}</h2>
          {marks != null && (
            <p className="note">
              {marks} {marks === 1 ? 'mark' : 'marks'}
            </p>
          )}
        </legend>
        {pickOne ? (
          <Choices
            options={pickOne}
            pick={answer}
            onPick={setAnswer}
            done={over}
            answer={result?.reveal}
            out={open ? result?.eliminated : null}
          />
        ) : (
          <label>
            <span className="sr-only">Your answer</span>
            <textarea
              rows={3}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder={open ? 'Try again with the hint' : 'Your answer'}
            />
          </label>
        )}
      </fieldset>
      <div className="say panel-say" data-tone={f?.tone} role="status">
        {f && (
          <>
            <i data-tone={f.tone}>
              <Icon size={24} weight="bold" aria-hidden="true" />
            </i>
            <div>
              <h3>{f.title}</h3>
              {f.text && <div className="say-text">{f.text}</div>}
            </div>
          </>
        )}
      </div>
      {over && <WorkedAnswer result={result} />}
      {over && quote && !result.explanation && (
        <blockquote>
          {quote}
          {source && <cite>From {plain(source)}</cite>}
        </blockquote>
      )}
      {error !== null && <ErrorBox error={error} />}
      {!over && (
        <div>
          <Button variant="big" type="submit" disabled={busy || !answer.trim()}>
            Check
          </Button>
        </div>
      )}
    </form>
  )
}
