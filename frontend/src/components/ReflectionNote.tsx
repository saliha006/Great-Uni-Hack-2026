// What Attune decided about the plan, and why, in one short note.
import { METHOD_LABEL, type DiagnosisName, type Reflection } from '../api/types'
import { plain } from '../lib/method'

export const DIAGNOSIS: Record<DiagnosisName, string> = {
  ON_TRACK: 'On track',
  MASTERED: 'Going well',
  LOW_ENGAGEMENT: 'Fewer sessions lately',
  FATIGUE: 'Tired, not stuck',
  PLATEAU: 'Scores stopped rising',
}

export function decisionText(r: Reflection): string {
  const { action, method, trial_days, session_minutes } = r.decision
  const what = method ? METHOD_LABEL[method] : 'another method'
  switch (action) {
    case 'KEEP': {
      const outcome = r.evidence.trial_outcome
      if (outcome === 'adopted' && method) return `The trial worked: keep ${what}`
      if ((outcome === 'reverted' || outcome === 'insufficient_data') && method) return `Trial over: back to ${what}`
      return 'Keep the plan'
    }
    case 'TRIAL_METHOD':
      return `Try ${what} for ${trial_days ?? 7} days`
    case 'SHORTEN_SESSIONS':
      return session_minutes ? `Shorter sessions, ${session_minutes} minutes` : 'Shorter sessions'
    case 'EASE_IN':
      return `Ease back in with ${session_minutes ?? 5} minutes`
    case 'RAISE_DIFFICULTY':
      return 'Move on to harder questions'
  }
}

export function ReflectionNote({ reflection: r }: { reflection: Reflection }) {
  return (
    <section className="panel">
      <p className="note">{DIAGNOSIS[r.diagnosis]}</p>
      <h2>{decisionText(r)}</h2>
      <p>{plain(r.explanation)}</p>
    </section>
  )
}
