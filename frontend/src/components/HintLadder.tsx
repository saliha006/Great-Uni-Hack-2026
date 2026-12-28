// What the hint ladder says back, for sessions and the study tools: a hint, then the worked answer.
import type { AnswerResult } from '../api/types'
import { plain } from '../lib/method'
import type { Feedback } from './SessionBar'

// True while the ladder is still going; undefined (the browser demo) means the item is over.
export const ladderOpen = (r: AnswerResult | null) => r?.done_with_item === false

const HAND_OVER = "Here's the answer, worked through."
const isRight = (r: AnswerResult) => r.correct ?? r.score === 1

// `inPlace` means the right answer is already marked among the choices.
export function feedbackFor(r: AnswerResult, inPlace: boolean, gaveUp = false): Feedback {
  if (ladderOpen(r)) {
    const tried = r.signal === 'ATTEMPT'
    return {
      tone: 'wrong',
      title: (tried && r.feedback) || (r.signal === 'REPEAT' ? 'Take a moment' : 'A hint first'),
      text: (
        <>
          {!tried && r.feedback && <p>{r.feedback}</p>}
          {r.hint && (
            <p>
              {plain(r.hint.text)}
              {r.hint.quote && <q>{r.hint.quote}</q>}
            </p>
          )}
        </>
      ),
    }
  }
  if (isRight(r)) return { tone: 'right', title: "That's right", text: (r.attempt ?? 1) > 1 && r.feedback ? <p>{r.feedback}</p> : null }
  if (!r.reveal) return { tone: 'wrong', title: 'Moving on', text: r.feedback && <p>{r.feedback}</p> }
  return {
    tone: 'wrong',
    title: gaveUp ? 'Here is the answer' : r.score > 0 ? 'Nearly' : 'Not quite',
    text: inPlace ? (
      <p>
        <b>{r.reveal}</b>
      </p>
    ) : (
      <p>
        <b>Answer: </b>
        {r.reveal}
      </p>
    ),
  }
}

export function WorkedAnswer({ result: r }: { result: AnswerResult }) {
  if (!r.explanation && !r.why_wrong && !r.example) return null
  return (
    <div className="worked">
      {r.explanation && (
        <div>
          <h2>Why</h2>
          <p>{r.explanation}</p>
        </div>
      )}
      {r.quotes?.map((q) => (
        <blockquote key={q}>
          {q}
          {r.source && <cite>From {plain(r.source)}</cite>}
        </blockquote>
      ))}
      {r.example && (
        <div>
          <h3>A made-up example, not from your notes</h3>
          <p>{r.example}</p>
        </div>
      )}
      {r.why_wrong && (
        <div>
          <h3>What your answers missed</h3>
          <p>{r.why_wrong}</p>
        </div>
      )}
      {!r.explanation && r.feedback && r.feedback !== HAND_OVER && <p>{r.feedback}</p>}
    </div>
  )
}
