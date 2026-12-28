// One question: pick or write, Check, see what came of it, Continue. A wrong answer earns a hint and another go.
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { AnswerResult, Item } from '../../api/types'
import { plain } from '../../lib/method'
import { feedbackFor, ladderOpen, WorkedAnswer } from '../HintLadder'
import { SessionBar } from '../SessionBar'
import { ErrorBox } from '../ui'
import { Choices, ChooseOne, Write } from './Answers'

const HAD = [
  ['I had it', 1],
  ['I had some of it', 0.5],
  ['Not yet', 0],
] as const
const GRADES = HAD.map(([text]) => text as string)

export function ItemStep({
  sessionId,
  item,
  itemShown,
  itemAnswered,
  onNext,
  onCheck,
  onRight,
}: {
  sessionId: number
  item: Item
  itemShown: (id: number) => void
  itemAnswered: (id: number) => number
  onNext: () => void
  onCheck: () => void
  onRight: () => void
}) {
  const [answer, setAnswer] = useState('')
  // A reload mid-ladder restores the last hint from the server.
  const [result, setResult] = useState<AnswerResult | null>(item.progress ?? null)
  const [grade, setGrade] = useState('')
  const [gaveUp, setGaveUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<{ error: unknown; retry: () => void } | null>(null)
  const [latency, setLatency] = useState(0)
  const [shownAt, setShownAt] = useState(() => Date.now())
  useEffect(() => {
    itemShown(item.id)
  }, [item.id, itemShown])

  const open = ladderOpen(result),
    over = result !== null && !open
  const recall = item.kind === 'RECALL_PROMPT'
  const options = item.kind === 'MCQ' && item.options?.length ? item.options : null

  const send = async (value: string, extra: { skip?: boolean } = {}) => {
    if (busy) return
    setBusy(true)
    setFailed(null)
    try {
      // The first attempt's time goes to the attention engine; later attempts are timed for the ladder only.
      const latency_ms = result ? Date.now() - shownAt : itemAnswered(item.id)
      if (!result) setLatency(latency_ms)
      const r = await api.answer(sessionId, { item_id: item.id, answer: value, latency_ms, guided: true, ...extra })
      setGaveUp(!value)
      setResult(r)
      setShownAt(Date.now())
      if (ladderOpen(r)) setAnswer('')
      else if (r.correct ?? r.score === 1) onRight()
    } catch (error) {
      setFailed({ error, retry: () => void send(value, extra) })
    } finally {
      setBusy(false)
    }
  }

  // Active Recall: after comparing with the answer you say how close you were (self_grade in AnswerBody).
  const rate = async () => {
    const g = HAD.find(([text]) => text === grade)
    if (!g || busy) return
    setBusy(true)
    setFailed(null)
    try {
      await api.answer(sessionId, { item_id: item.id, answer, latency_ms: latency, self_grade: g[1] })
      onNext()
    } catch (error) {
      setFailed({ error, retry: () => void rate() })
      setBusy(false)
    }
  }

  const rating = recall && over && !!result.reveal
  const button = rating
    ? { text: 'Continue', press: () => void rate(), off: !grade || busy }
    : over
      ? { text: 'Continue', press: onNext }
      : { text: recall ? 'Compare' : 'Check', press: () => void send(answer.trim()), off: !answer.trim() || busy }

  return (
    <>
      <div className="middle">
        {item.adapt && (
          <p className="notice" role="status">
            <b>{item.adapt.state === 'EASED' ? 'A little easier for now.' : 'Back to the usual level.'}</b> {plain(item.adapt.reason)}
          </p>
        )}
        {options ? (
          <ChooseOne
            title={item.prompt}
            options={options}
            pick={answer}
            onPick={setAnswer}
            busy={busy}
            done={over}
            answer={result?.reveal}
            out={open ? result?.eliminated : null}
          />
        ) : (
          <Write
            title={item.prompt}
            value={answer}
            onChange={setAnswer}
            done={over}
            placeholder={recall ? 'Write what you remember. Rough is fine.' : open ? 'Try again with the hint' : undefined}
          >
            {rating && (
              <>
                <div className="wrote">
                  <b>The answer</b>
                  <p>{result.reveal}</p>
                </div>
                <fieldset className="had" disabled={busy}>
                  <legend>Did you have it?</legend>
                  <Choices options={GRADES} pick={grade} onPick={setGrade} />
                </fieldset>
              </>
            )}
          </Write>
        )}
        {over && !rating && <WorkedAnswer result={result} />}
        {failed && <ErrorBox error={failed.error} onRetry={failed.retry} />}
      </div>
      <SessionBar
        button={button}
        feedback={result && !rating ? feedbackFor(result, !!options, gaveUp) : null}
        choices={rating ? GRADES : over ? null : options}
        onChoose={
          rating
            ? setGrade
            : (o) => {
                if (!result?.eliminated?.includes(o)) setAnswer(o)
              }
        }
        quiet={
          over
            ? []
            : [
                open && result?.can_skip
                  ? { text: 'Skip', press: () => void send('', { skip: true }), off: busy }
                  : { text: "I'm stuck", press: () => void send(''), off: busy },
                { text: 'Go to quick check', press: onCheck, off: busy },
              ]
        }
      />
    </>
  )
}
