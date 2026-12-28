// One thing to do: what to study, how, and for how long, then Start.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, hasSeededData } from '../api/client'
import { METHOD_LABEL, type Method, type SubjectSummary } from '../api/types'
import { Dial } from '../components/Dial'
import { PageShell } from '../components/PageShell'
import { SubjectPicker } from '../components/SubjectPicker'
import { Switch } from '../components/Switch'
import { Button, ButtonLink, ErrorBox, Spinner } from '../components/ui'
import { setLocal, todayKey, useLocal, type Resume } from '../lib/local'
import { DO, LIVE_METHODS, outOf5, plain, plural, turnFor } from '../lib/method'
import { daysUntil, suggestSubject } from '../lib/subjects'
import { useStartSession } from '../lib/useStartSession'
import { isDemoWorkspace, openTour } from '../lib/workspace'

const HEAD: Record<Method, (subject: string) => string> = {
  FEYNMAN: (s) => `Teach ${s} to Sam`,
  PRACTICE_TEST: (s) => `Answer ${s} questions`,
  ACTIVE_RECALL: (s) => `Remember ${s}`,
  SPACED_FLASHCARDS: (s) => `Go through ${s} cards`,
  BLURTING: (s) => `Write down all of ${s}`,
}
const WHAT: Record<Method, string> = {
  FEYNMAN: 'Sam is a curious student who asks you questions.',
  PRACTICE_TEST: 'You get exam-style questions, one at a time.',
  ACTIVE_RECALL: 'You write from memory, then compare with the answer.',
  SPACED_FLASHCARDS: 'You go through cards you are about to forget.',
  BLURTING: 'You write down everything you remember, then check it.',
}
const WERE: Partial<Record<Method, string>> = {
  FEYNMAN: 'You were teaching Sam.',
  PRACTICE_TEST: 'You were answering questions.',
  ACTIVE_RECALL: 'You were writing from memory.',
}

export function Today() {
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: api.listSubjects })
  const { resume, chosenId, chosenOn } = useLocal((s) => ({ resume: s.resume, chosenId: s.frogSubjectId, chosenOn: s.frogDate }))
  const list = subjects.data ?? []
  const current = (chosenOn === todayKey() && list.find((s) => s.subject.id === chosenId)) || suggestSubject(list)

  return (
    <PageShell title="Today">
      {resume ? (
        <CarryOn resume={resume} />
      ) : subjects.isPending ? (
        <div className="page">
          <Spinner label="Getting today's plan" />
        </div>
      ) : subjects.isError ? (
        <div className="page">
          <ErrorBox error={subjects.error} onRetry={() => void subjects.refetch()} />
        </div>
      ) : current ? (
        <Plan key={`${current.subject.id} ${current.plan.method} ${current.plan.session_minutes}`} current={current} list={list} />
      ) : (
        <Empty />
      )}
    </PageShell>
  )
}

function Empty() {
  return (
    <div className="page">
      <h1>What are you studying?</h1>
      <p className="lead">Add a subject and your notes. Attune tries three ways to study and finds the one that works for you.</p>
      <div className="acts start">
        <ButtonLink to="/onboarding">Add a subject</ButtonLink>
        {!isDemoWorkspace && (
          <Button variant="quiet" onClick={openTour}>
            See it with sample data
          </Button>
        )}
      </div>
    </div>
  )
}

function Plan({ current, list }: { current: SubjectSummary; list: SubjectSummary[] }) {
  const { subject, plan } = current
  const start = useStartSession()
  const turn = turnFor(plan.session_minutes)
  const [method, setMethod] = useState<Method>(plan.method)
  const [minutes, setMinutes] = useState(Math.max(5, Math.min((turn / 6) * 5, plan.session_minutes)))
  const last = useLocal((s) => s.activity.filter((a) => a.date === todayKey() && a.kind === 'SESSION' && a.subjectId === subject.id).at(-1))
  const done = last?.score != null && last.method ? { score: last.score, method: last.method } : null
  const methods = LIVE_METHODS.includes(plan.method) ? LIVE_METHODS : [plan.method, ...LIVE_METHODS]
  const days = daysUntil(subject.exam_date)

  const begin = () => {
    setLocal({ frogSubjectId: subject.id, frogDate: todayKey() })
    start.mutate({ subjectId: subject.id, subjectName: subject.name, method, minutes })
  }
  return (
    <div className="today">
      {/* The texts share one cell, so the switch below stays where it is when the words change. */}
      <div className="words">
        {done ? (
          <div>
            <h1>Done for today</h1>
            <p>
              You scored {outOf5(done.score)} out of 5 with {METHOD_LABEL[done.method]}. You can stop here, or do one more.
            </p>
          </div>
        ) : (
          methods.map((m) => (
            <div key={m} data-off={m !== method || undefined}>
              <h1>{HEAD[m](subject.name)}</h1>
              <p>{m === plan.method ? plain(plan.reason) : `${WHAT[m]} Attune suggests ${METHOD_LABEL[plan.method]}.`}</p>
            </div>
          ))
        )}
      </div>
      <div className="choose">
        <Switch
          label="Method"
          value={method}
          onChange={setMethod}
          options={methods.map((m) => ({ value: m, text: DO[m], note: METHOD_LABEL[m] }))}
        />
      </div>
      <p className="exam">
        <SubjectPicker subjects={list} value={subject.id} onChange={(id) => setLocal({ frogSubjectId: id, frogDate: todayKey() })} />
        {days !== null && days >= 0 && <span>{days === 0 ? 'exam today' : `exam in ${plural(days, 'day')}`}</span>}
        <Link className="quiet" to="/onboarding">
          Add a subject
        </Link>
      </p>
      <div className="timer">
        <div className="dial-space">
          <Dial minutes={minutes} turn={turn} method={method} onSet={setMinutes} label="Time" />
        </div>
        <button type="button" className="big start" onClick={begin} disabled={start.isPending}>
          Start {done ? 'another ' : ''}
          {minutes} minutes
        </button>
        {start.isError && <ErrorBox error={start.error} />}
      </div>
      {hasSeededData() && <p className="sample">Demo data</p>}
    </div>
  )
}

function CarryOn({ resume }: { resume: Resume }) {
  const navigate = useNavigate()
  const { session, subjectName, quickCheck, elapsedSec = 0 } = resume
  const minutes = Math.max(0, Math.ceil(session.planned_minutes - elapsedSec / 60))
  return (
    <div className="today">
      <div className="words">
        <div>
          <h1>Carry on with {subjectName}</h1>
          <p>{quickCheck ? 'You were on the quick check.' : WERE[session.method]} Your place is saved.</p>
        </div>
      </div>
      <div className="choose">
        <Button variant="quiet" onClick={() => setLocal({ resume: null })}>
          End this session
        </Button>
      </div>
      <div className="timer">
        <div className="dial-space">
          <Dial minutes={minutes} turn={turnFor(session.planned_minutes)} method={session.method} label={`${minutes} minutes left`} />
        </div>
        <button type="button" className="big start" onClick={() => navigate(`/session/${session.id}`)}>
          Carry on
        </button>
      </div>
    </div>
  )
}
