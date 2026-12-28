// The quick check: the same five questions after every method, then "How did it feel?" (PRD §6 F4).
// It is marked as a whole, so nothing is right or wrong until the end.
import { useEffect, useRef } from 'react'
import type { ProbeBody } from '../../api/types'
import type { QuickCheckDraft } from '../../lib/local'
import { SessionBar } from '../SessionBar'
import { ErrorBox } from '../ui'
import { ChooseOne, Write } from './Answers'

const FELT = ['Rough', 'Hard going', 'Okay', 'Good', 'Great'] // felt_rating 1 to 5
type Felt = ProbeBody['felt_rating']

// The question to show: where you were, or the first one without an answer.
export function placeIn({ at, items, answers }: QuickCheckDraft): number {
  const first = items.findIndex((i) => answers[i.id] === undefined)
  return at ?? (first < 0 ? items.length : first)
}

export function ProbeStep({
  draft,
  onChange,
  onSubmit,
  busy,
  error,
}: {
  draft: QuickCheckDraft
  onChange: (draft: QuickCheckDraft) => void
  onSubmit: (body: ProbeBody) => void
  busy: boolean
  error: unknown
}) {
  const { items, answers, felt } = draft
  const at = placeIn(draft),
    item = items[at]
  const shown = useRef({ at: performance.now(), before: 0 })
  useEffect(() => {
    shown.current = { at: performance.now(), before: item ? (answers[item.id]?.latency_ms ?? 0) : 0 }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [at]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (to: number, patch: Partial<QuickCheckDraft> = {}) => onChange({ ...draft, ...patch, at: to })
  const back = at > 0 && { text: 'Back', press: () => go(at - 1), off: busy }

  if (!item) {
    const submit = () => {
      if (!felt || busy) return
      onSubmit({
        answers: items.map((i) => ({ item_id: i.id, answer: answers[i.id]?.answer ?? '', latency_ms: answers[i.id]?.latency_ms ?? 0 })),
        felt_rating: felt,
      })
    }
    const choose = (text: string) => onChange({ ...draft, at, felt: (FELT.indexOf(text) + 1) as Felt })
    return (
      <>
        <div className="middle">
          <ChooseOne title="How did it feel?" options={FELT} pick={felt ? FELT[felt - 1] : ''} onPick={choose} busy={busy} />
          {error !== null && <ErrorBox error={error} onRetry={submit} />}
        </div>
        <SessionBar
          button={{ text: busy ? 'Scoring' : 'See my score', press: submit, off: !felt || busy }}
          quiet={[back]}
          choices={FELT}
          onChoose={choose}
        />
      </>
    )
  }

  const value = answers[item.id]?.answer ?? ''
  const set = (answer: string) => {
    const latency_ms = Math.min(3_600_000, Math.round(shown.current.before + performance.now() - shown.current.at))
    return { ...answers, [item.id]: { answer, latency_ms } }
  }
  const write = (answer: string) => go(at, { answers: set(answer) })
  return (
    <>
      <div className="middle" key={item.id}>
        {item.options?.length ? (
          <ChooseOne title={item.prompt} options={item.options} pick={value} onPick={write} />
        ) : (
          <Write title={item.prompt} value={value} onChange={write} />
        )}
      </div>
      <SessionBar
        button={{ text: 'Continue', press: () => go(at + 1), off: !value.trim() }}
        quiet={[back, !value.trim() && { text: 'Skip', press: () => go(at + 1, { answers: set('') }) }]}
        choices={item.options}
        onChoose={write}
      />
    </>
  )
}
