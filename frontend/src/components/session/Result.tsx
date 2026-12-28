import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Method, SessionResult } from '../../api/types'
import { METHOD_LABEL } from '../../api/types'
import { useLocal } from '../../lib/local'
import { LIVE_METHODS, outOf5, plain, plural } from '../../lib/method'
import { ReflectionNote } from '../ReflectionNote'
import { SessionBar } from '../SessionBar'
import { Settings } from '../Settings'

export function Result({
  result,
  method,
  focusedMin,
  onAgain,
  starting,
}: {
  result: SessionResult
  method: Method
  focusedMin: number
  onAgain: () => void
  starting: boolean
}) {
  const navigate = useNavigate()
  const h = useRef<HTMLHeadingElement>(null)
  const [shownAt] = useState(() => performance.now())
  const open = useLocal((s) => s.questions.filter((q) => !q.resolved).length)
  useEffect(() => {
    h.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [])
  const st = result.subject_state
  const total = Math.round(result.active_minutes)
  const focused = Math.min(total, Math.max(0, Math.round(focusedMin)))
  const tried = LIVE_METHODS.filter((m) => st.sampler[m]?.done).length
  return (
    <div className="session">
      <header className="top">
        <button type="button" className="close" aria-label="Close" onClick={() => navigate('/')}>
          <X size={28} weight="bold" />
        </button>
        <div className="progress">
          <div className="track">
            <span style={{ width: '100%' }} />
          </div>
          <p>
            <span>Finished</span>
          </p>
        </div>
        <div className="tools">
          <Settings />
        </div>
      </header>
      <div className="middle result">
        <h1 ref={h} tabIndex={-1}>
          {outOf5(result.probe_score)} out of 5
        </h1>
        <p className="lead">
          {st.subject.name}, {METHOD_LABEL[method]}.{' '}
          {total < 2 ? 'That was a very short one.' : `You were focused for about ${focused} of ${total} minutes.`}
        </p>
        <p className="lead">
          <b>Next time:</b> {METHOD_LABEL[st.plan.method]}, {plural(st.plan.session_minutes, 'minute')}. {plain(st.plan.reason)}
        </p>
        {st.subject.phase === 'SAMPLING' && (
          <p className="note">You have tried {tried} of 3 methods. Attune picks for you once you have tried all three.</p>
        )}
        {result.reflection && <ReflectionNote reflection={result.reflection} />}
      </div>
      <SessionBar
        button={{
          text: 'Done',
          press: () => {
            if (performance.now() - shownAt > 300) navigate('/')
          },
        }}
        quiet={[
          { text: 'Do another session', press: onAgain, off: starting },
          { text: 'See my progress', press: () => navigate(`/insights/${st.subject.id}`) },
          open > 0 && { text: `Open ${plural(open, 'parked question')}`, press: () => navigate('/questions') },
        ]}
      />
    </div>
  )
}
