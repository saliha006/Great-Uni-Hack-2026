// Session runner: LOADING → ITEM → (feedback) → ITEM … → BREAK? → PROBE → FELT_RATING → RESULT (brief M2).
// The frame never moves: close, progress and time at the top, one thing to do in the middle, one big button at the bottom.
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, usingMock } from '../api/client'
import { isDone, type AttentionStateName, type Intervention, type Item, type ProbeBody, type SessionResult } from '../api/types'
import { AskNotes } from '../components/AskNotes'
import { Clock } from '../components/Dial'
import { PageShell } from '../components/PageShell'
import { Park } from '../components/Park'
import { BreakDialog } from '../components/session/BreakDialog'
import { ItemStep } from '../components/session/ItemStep'
import { placeIn, ProbeStep } from '../components/session/ProbeStep'
import { Result } from '../components/session/Result'
import { TeachStep } from '../components/session/TeachStep'
import { SessionTop } from '../components/SessionTop'
import { Settings } from '../components/Settings'
import { ButtonLink, ErrorBox, Spinner } from '../components/ui'
import { useTelemetry } from '../hooks/useTelemetry'
import { getLocal, logActivity, setLocal, todayKey, useLocal, type Resume } from '../lib/local'
import { DO } from '../lib/method'
import { useSessionTimer } from '../lib/useSessionTimer'
import { useStartSession } from '../lib/useStartSession'

type Phase = 'loading' | 'item' | 'finishing' | 'probe' | 'result'
const FOCUS: Record<AttentionStateName, string> = { FOCUSED: 'Focused', DRIFTING: 'Drifting', LAPSED: 'Away' }

export function SessionPage() {
  const { id } = useParams()
  const sessionId = Number(id)
  const resume = useLocal((s) => s.resume)
  // Decide once per session id: finishing clears `resume`, and the Result must stay on screen.
  const [openedHere, setOpenedHere] = useState<{ id: number; ok: boolean }>(() => ({ id: sessionId, ok: resume?.session.id === sessionId }))
  if (openedHere.id !== sessionId) setOpenedHere({ id: sessionId, ok: resume?.session.id === sessionId })
  const ok = openedHere.id === sessionId ? openedHere.ok : resume?.session.id === sessionId

  if (!ok) {
    return (
      <PageShell title="Session">
        <div className="page">
          <h1>This session isn't open here</h1>
          <p className="lead">It may have finished already, or been started on another device.</p>
          <div>
            <ButtonLink to="/">Go to Today</ButtonLink>
          </div>
        </div>
      </PageShell>
    )
  }
  return <Runner key={sessionId} />
}

function Runner() {
  const [resume] = useState(() => getLocal().resume!)
  const { session, subjectName } = resume
  const qc = useQueryClient()
  const navigate = useNavigate()
  const again = useStartSession()

  const showAttention = useLocal((s) => s.showAttention)
  const quickCheck = useLocal((s) => (s.resume?.session.id === session.id ? s.resume.quickCheck : undefined))
  const [phase, setPhase] = useState<Phase>(() =>
    resume.quickCheck?.phase === 'draft' ? 'probe' : resume.quickCheck ? 'finishing' : 'loading',
  )
  const [item, setItem] = useState<Item | null>(resume.currentItem ?? null)
  const [done, setDone] = useState(resume.itemsDone)
  const [result, setResult] = useState<SessionResult | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; stay?: boolean } | null>(null)
  const [brk, setBrk] = useState<{ seconds: number; message: string } | null>(null)
  const [paused, setPaused] = useState(false)
  const [cheer, setCheer] = useState(0)
  const [focusedMin, setFocusedMin] = useState(0)

  const onIntervention = useCallback((i: Intervention) => {
    if (i.type === 'BREAK') setBrk({ seconds: i.break_seconds ?? 180, message: i.message })
    else setNote({ text: i.message, stay: i.type === 'WRAP_UP' })
  }, [])
  const studying = phase === 'loading' || phase === 'item'
  const stopped = brk !== null || paused || !studying
  const tel = useTelemetry(session.id, onIntervention, stopped)
  const { flush } = tel
  const save = useCallback(
    (patch: Partial<Pick<Resume, 'itemsDone' | 'currentItem' | 'elapsedSec' | 'quickCheck'>>) => {
      setLocal((s) => (s.resume?.session.id === session.id ? { resume: { ...s.resume, ...patch, savedAt: new Date().toISOString() } } : {}))
    },
    [session.id],
  )

  const timer = useSessionTimer(
    session.planned_minutes,
    stopped,
    useCallback(() => {
      const mins = getLocal().pomodoroBreak
      setBrk({ seconds: mins * 60, message: `That was one Pomodoro. Take ${mins} minutes off.` })
    }, []),
    useCallback(() => setNote({ text: 'Your time is up. Finish this one, then do the quick check.', stay: true }), []),
    resume.elapsedSec ?? 0,
  )

  useEffect(() => {
    if (timer.elapsedSec % 5 === 0) save({ elapsedSec: timer.elapsedSec })
  }, [save, timer.elapsedSec])

  useEffect(() => {
    if (!note || note.stay) return
    const t = setTimeout(() => setNote(null), 6000)
    return () => clearTimeout(t)
  }, [note])

  // Break events go to the attention engine; the timer pauses while it's open.
  const prevBrk = useRef(false)
  useEffect(() => {
    if (brk && !prevBrk.current) tel.emit('BREAK_START', { payload: { seconds: brk.seconds } })
    if (!brk && prevBrk.current) {
      tel.emit('BREAK_END')
      void tel.flush()
    }
    prevBrk.current = brk !== null
  }, [brk, tel])

  const preparing = useRef(false)
  const toProbe = useCallback(async () => {
    if (preparing.current) return
    preparing.current = true
    save({ quickCheck: { phase: 'preparing' }, currentItem: undefined })
    setPhase('finishing')
    setNote(null)
    setError(null)
    try {
      await flush()
      const { probe_items: items } = await api.finish(session.id)
      save({ quickCheck: { phase: 'draft', items, answers: {}, felt: null } })
      setPhase('probe')
    } catch (e) {
      setError(e)
    } finally {
      preparing.current = false
    }
  }, [flush, save, session.id])

  const next = useCallback(async () => {
    setError(null)
    try {
      const n = await api.nextItem(session.id)
      if (getLocal().resume?.quickCheck) return
      if (isDone(n)) {
        save({ currentItem: undefined })
        await toProbe()
        return
      }
      setItem(n)
      save({ currentItem: n })
      setPhase('item')
      window.scrollTo({ top: 0, behavior: 'instant' })
    } catch (e) {
      setError(e)
    }
  }, [save, session.id, toProbe])

  // next-item advances the server's queue, so it must run once even under StrictMode's double mount.
  const fetchedFirst = useRef(false)
  useEffect(() => {
    if (fetchedFirst.current) return
    fetchedFirst.current = true
    if (resume.quickCheck?.phase === 'draft') return
    if (resume.quickCheck?.phase === 'preparing') void toProbe()
    else if (item) setPhase('item')
    else void next()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const moving = useRef(false)
  const afterItem = () => {
    if (moving.current) return
    moving.current = true
    const n = done + 1
    setDone(n)
    save({ itemsDone: n, currentItem: undefined })
    void next().finally(() => {
      moving.current = false
    }) // the answered question stays on screen until the next one is here, so nothing flashes
  }
  const afterTeaching = () => {
    save({ currentItem: undefined, itemsDone: done + 1 })
    void toProbe()
  }
  const onRight = useCallback(() => setCheer((n) => n + 1), [])

  const submitProbe = async (body: ProbeBody) => {
    setBusy(true)
    setError(null)
    try {
      const r = await api.probe(session.id, body)
      const offMin = tel.offTaskTotal() / 60_000
      setFocusedMin(Math.max(0, r.active_minutes - offMin))
      setResult(r)
      setPhase('result')
      logActivity('SESSION', `${subjectName}: ${DO[session.method]}, ${Math.round(r.probe_score * 5)} out of 5`, {
        subjectId: session.subject_id,
        method: session.method,
        score: r.probe_score,
      })
      const s = getLocal()
      const isFrog = s.frogDate === todayKey() && s.frogSubjectId === session.subject_id
      if (isFrog && !s.activity.some((a) => a.date === todayKey() && a.kind === 'FROG')) {
        logActivity('FROG', `Did the hardest one first: ${subjectName}`)
      }
      setLocal((current) => (current.resume?.session.id === session.id ? { resume: null } : {}))
      void qc.invalidateQueries()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  if (phase === 'result' && result) {
    return (
      <PageShell title="Result" bare>
        <Result
          result={result}
          method={session.method}
          focusedMin={focusedMin}
          starting={again.isPending}
          onAgain={() => again.mutate({ subjectId: session.subject_id, subjectName })}
        />
      </PageShell>
    )
  }

  const draft = quickCheck?.phase === 'draft' ? quickCheck : null
  const at = draft ? placeIn(draft) : 0
  const teaching = item?.kind === 'FEYNMAN_BRIEF'
  const label = draft
    ? at < draft.items.length
      ? `Quick check: ${at + 1} of ${draft.items.length}`
      : 'Last question'
    : phase === 'finishing'
      ? 'Quick check'
      : teaching
        ? 'Teaching Sam'
        : `Question ${done + 1}`
  // The number of questions isn't known (Attune adds easier ones when you need them), so this half fills by time too.
  const part = draft
    ? 0.5 + (0.5 * at) / (draft.items.length + 1)
    : phase === 'finishing'
      ? 0.5
      : 0.5 * Math.min(0.95, Math.max(done / 7, timer.elapsedSec / (session.planned_minutes * 60)))
  const retry = phase === 'finishing' ? toProbe : next

  return (
    <PageShell title={`${subjectName}, ${DO[session.method].toLowerCase()}`} bare>
      <div className="session">
        <SessionTop
          label={label}
          part={part}
          onClose={() => navigate('/')}
          focus={showAttention && studying && tel.attention ? FOCUS[tel.attention.state] : null}
          clock={
            studying && <Clock timer={timer} method={session.method} paused={paused} onToggle={() => setPaused((p) => !p)} cheer={cheer} />
          }
          tools={
            <>
              <Park subjectId={session.subject_id} subjectName={subjectName} context={phase === 'item' ? item?.prompt : undefined} />
              {!usingMock && phase === 'item' && !teaching && <AskNotes subjectId={session.subject_id} sessionId={session.id} />}
              <Settings session />
            </>
          }
        />
        {note && phase === 'item' && (
          <p className="notice float" role="status">
            <span>{note.text}</span>
            {note.stay && (
              <button type="button" className="quiet" onClick={toProbe}>
                Go to quick check
              </button>
            )}
          </p>
        )}
        {error !== null && phase !== 'probe' ? (
          <div className="middle">
            <ErrorBox error={error} onRetry={() => void retry()} />
          </div>
        ) : phase === 'loading' || phase === 'finishing' ? (
          <div className="middle">
            <Spinner label={phase === 'loading' ? 'Getting your first question' : 'Getting the quick check ready'} />
          </div>
        ) : phase === 'item' && item ? (
          teaching ? (
            <TeachStep
              sessionId={session.id}
              subjectName={subjectName}
              item={item}
              emit={tel.emit}
              onDone={afterTeaching}
              onRight={onRight}
            />
          ) : (
            <ItemStep
              key={item.id}
              sessionId={session.id}
              item={item}
              itemShown={tel.itemShown}
              itemAnswered={tel.itemAnswered}
              onNext={afterItem}
              onCheck={() => void toProbe()}
              onRight={onRight}
            />
          )
        ) : (
          draft && <ProbeStep draft={draft} onChange={(d) => save({ quickCheck: d })} onSubmit={submitProbe} busy={busy} error={error} />
        )}
      </div>
      {brk && <BreakDialog seconds={brk.seconds} message={brk.message} method={session.method} onEnd={() => setBrk(null)} />}
    </PageShell>
  )
}
