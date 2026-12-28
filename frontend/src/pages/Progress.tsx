// What works for you, how it has gone, and what Attune changed because of it (PRD F8).
import { useQueries, useQuery } from '@tanstack/react-query'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, clockNow } from '../api/client'
import {
  METHOD_LABEL,
  type Insights,
  type Method,
  type MethodStatView,
  type Reflection,
  type SubjectState,
  type SubjectSummary,
} from '../api/types'
import { MonthGrid } from '../components/MonthGrid'
import { PageShell } from '../components/PageShell'
import { Piece } from '../components/Piece'
import { decisionText, DIAGNOSIS } from '../components/ReflectionNote'
import { dateOf, SessionsChart, SHOWN, valueOf, type Metric, type SessionPoint } from '../components/SessionsChart'
import { Radios } from '../components/Settings'
import { SubjectPicker } from '../components/SubjectPicker'
import { ButtonLink, ErrorBox, Meter, Spinner } from '../components/ui'
import { dayKey, type DaySummary } from '../lib/activity'
import { getLocal, todayKey, useLocal } from '../lib/local'
import { DEMO_LABEL, DO, LIVE_METHODS, outOf5, pct, plural, plain } from '../lib/method'

const BEST: Record<Method, string> = {
  FEYNMAN: 'Teaching works best for you so far',
  PRACTICE_TEST: 'Answering questions works best for you so far',
  ACTIVE_RECALL: 'Writing from memory works best for you so far',
  SPACED_FLASHCARDS: 'Flashcards work best for you so far',
  BLURTING: 'Writing it all down works best for you so far',
}

// The API gives scores per method and focus per session; a session is the two joined on its time and method.
export function sessionsOf(ins: Insights): SessionPoint[] {
  const focus = new Map(ins.attention_by_session.map((a) => [`${a.ts} ${a.method}`, a]))
  return Object.entries(ins.method_series)
    .flatMap(([method, series]) =>
      series.map((p): SessionPoint => {
        const a = focus.get(`${p.ts} ${method}`)
        return {
          ts: p.ts,
          method: method as Method,
          score: p.probe_score,
          focus: a ? Math.max(0, 1 - a.drift_share - a.lapse_share) : null,
          minutes: a?.active_minutes ?? null,
        }
      }),
    )
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
}

export function Progress() {
  const { subjectId } = useParams()
  const navigate = useNavigate()
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: api.listSubjects })
  const list = subjects.data ?? []
  const [firstId] = useState(() => getLocal().frogSubjectId)
  const current = list.find((s) => s.subject.id === Number(subjectId)) ?? list.find((s) => s.subject.id === firstId) ?? list[0]
  return (
    <PageShell title="Progress">
      <div className="page insights">
        {subjects.isPending ? (
          <Spinner label="Getting your progress" />
        ) : subjects.isError ? (
          <ErrorBox error={subjects.error} onRetry={() => void subjects.refetch()} />
        ) : !current ? (
          <>
            <h1>Nothing to show yet</h1>
            <p className="lead">Add a subject and finish a session. Your scores and what Attune learns from them will be here.</p>
            <div>
              <ButtonLink to="/onboarding">Add a subject</ButtonLink>
            </div>
          </>
        ) : (
          <>
            <OneSubject key={current.subject.id} id={current.subject.id} list={list} onPick={(id) => navigate(`/insights/${id}`)} />
            <Month list={list} />
          </>
        )}
      </div>
    </PageShell>
  )
}

function OneSubject({ id, list, onPick }: { id: number; list: SubjectSummary[]; onPick: (id: number) => void }) {
  const state = useQuery({ queryKey: ['state', id], queryFn: () => api.subjectState(id) })
  const insights = useQuery({ queryKey: ['insights', id], queryFn: () => api.insights(id) })
  const reflections = useQuery({ queryKey: ['reflections', id], queryFn: () => api.reflections(id) })
  const error = state.error ?? insights.error ?? reflections.error
  const retry = () => {
    void state.refetch()
    void insights.refetch()
    void reflections.refetch()
  }
  const picker = list.length > 1 && (
    <p className="exam">
      <SubjectPicker subjects={list} value={id} onChange={onPick} />
    </p>
  )
  if (error)
    return (
      <>
        {picker}
        <ErrorBox error={error} onRetry={retry} />
      </>
    )
  if (!state.data || !insights.data || !reflections.data)
    return (
      <>
        {picker}
        <Spinner label="Getting your progress" />
      </>
    )
  return <Report st={state.data} ins={insights.data} notes={reflections.data} picker={picker} />
}

function Report({ st, ins, notes, picker }: { st: SubjectState; ins: Insights; notes: Reflection[]; picker: ReactNode }) {
  const all = useMemo(() => sessionsOf(ins), [ins])
  const points = useMemo(() => all.slice(-SHOWN), [all])
  const tried = st.method_stats.filter((s) => s.n > 0)
  const best = [...tried].sort((a, b) => b.mean_reward - a.mean_reward)[0]
  const demo = ins.timeline.some((e) => e.label.startsWith(DEMO_LABEL)) || notes.some((r) => r.explanation.startsWith(DEMO_LABEL))
  const title = !tried.length
    ? `Your progress in ${st.subject.name}`
    : st.subject.phase === 'SAMPLING'
      ? 'Still finding what works for you'
      : BEST[best.method]
  return (
    <>
      <div className="intro">
        <h1>{title}</h1>
        {picker}
        {demo && <p className="note">Demo data. This history was made up to show several weeks of studying.</p>}
      </div>
      {points.length > 0 ? (
        <Sessions key={points.at(-1)!.ts} points={points} notes={notes} st={st} />
      ) : (
        <div className="acts start">
          <p className="lead">Finish a session to see your first score.</p>
          <ButtonLink to="/">Go to Today</ButtonLink>
        </div>
      )}
      {tried.length > 0 && <Sure st={st} all={all} ins={ins} />}
      {st.readiness && (
        <section className="ready">
          <h2>How ready are you?</h2>
          <div className="meters">
            <Meter label="Solving problems" value={st.readiness.performance} />
            <Meter label="Understanding" value={st.readiness.understanding} />
          </div>
          <p className="note">This is a rough estimate from your sessions. It hasn't been checked against real exam results.</p>
        </section>
      )}
    </>
  )
}

interface Story {
  id: number
  date: string
  title: string
  text: string
  from: number
  to: number
}

function Sessions({ points, notes, st }: { points: SessionPoint[]; notes: Reflection[]; st: SubjectState }) {
  const [at, setAt] = useState(points.length - 1)
  const [metric, setMetric] = useState<Metric>('score')
  const look = useRef<HTMLElement>(null)

  // Each change is shown with the sessions it was based on: the ones since the change before it.
  const stories = useMemo(() => {
    let from = 0
    return [...notes]
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
      .flatMap((r): Story[] => {
        const to = points.filter((p) => Date.parse(p.ts) <= Date.parse(r.ts)).length - 1
        const mine = { id: r.id, date: r.ts, title: decisionText(r), text: `${DIAGNOSIS[r.diagnosis]}. ${plain(r.explanation)}`, from, to }
        if (to < from) return []
        from = to + 1
        return [mine]
      })
  }, [notes, points])
  const now: Story = {
    id: 0,
    date: '',
    title: 'Now',
    text: plain(st.plan.reason),
    from: (stories.at(-1)?.to ?? -1) + 1,
    to: points.length - 1,
  }
  const notesToShow = now.from <= now.to || !stories.length ? [...stories, now] : stories
  const story = notesToShow.find((s) => at >= s.from && at <= s.to) ?? now
  const p = points[at]
  const methods = [...new Set([...LIVE_METHODS, ...points.map((x) => x.method)])]
  return (
    <>
      <section ref={look} className="look" aria-label="Your sessions">
        <div className="read">
          <p className="now">
            <b>{valueOf(p, metric)}</b>
            <span>
              {dateOf(p.ts)}
              <br />
              <span className="kind">
                <Piece method={p.method} />
                {DO[p.method]}, {METHOD_LABEL[p.method]}
              </span>
            </span>
          </p>
          {/* All the notes share one cell, so the chart below never jumps while you slide. */}
          <div className="tell">
            {notesToShow.map((s) => (
              <div key={s.id} data-on={s === story || undefined}>
                <h2>{s.title}</h2>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
        <SessionsChart points={points} at={at} onAt={setAt} metric={metric} period={[story.from, story.to]} />
        <div className="under">
          <ul className="key">
            {methods.map((m) => (
              <li key={m}>
                <Piece method={m} />
                {DO[m]}, {METHOD_LABEL[m]}
              </li>
            ))}
          </ul>
          <Radios<Metric>
            hideLabel
            label="Show"
            value={metric}
            onChange={setMetric}
            options={[
              ['score', 'Check score'],
              ['focus', 'Focus'],
            ]}
          />
        </div>
        <p className="note">
          {metric === 'focus'
            ? `Focus is the share of a session you spent focused, worked out from how long your answers take. You usually stay focused for ${Math.round(st.focus_window_min)} minutes.`
            : 'Check score is your share of the 5 questions after each session.'}
        </p>
      </section>
      {stories.length > 0 && (
        <section>
          <h2>What Attune changed</h2>
          <ol className="steps">
            {stories.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-pressed={s === story}
                  onClick={() => {
                    setAt(s.to)
                    look.current?.scrollIntoView({ block: 'nearest' })
                  }}
                >
                  <span>{dateOf(s.date, 'short')}</span>
                  <b>{s.title}</b>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  )
}

const SURE = {
  EARLY: 'It is early, so this can still change a lot.',
  MODERATE: 'Fairly sure, but this can still change.',
  HIGH: 'Quite sure.',
} as const

function Sure({ st, all, ins }: { st: SubjectState; all: SessionPoint[]; ins: Insights }) {
  const stats = [
    ...LIVE_METHODS.map(
      (m): MethodStatView => st.method_stats.find((s) => s.method === m) ?? { method: m, n: 0, mean_reward: 0, ci_low: 0, ci_high: 0 },
    ),
    ...st.method_stats.filter((s) => !LIVE_METHODS.includes(s.method) && s.n > 0),
  ]
  const events = [...ins.timeline].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts))
  return (
    <section className="sure">
      <h2>How sure is Attune?</h2>
      <p className="lead">
        {SURE[st.confidence]} The line marks how well each method seems to fit you, out of 100. The bar shows how far off that could be.
      </p>
      <ul>
        {stats.map((s) => (
          <li key={s.method}>
            <div>
              <h3>
                <Piece method={s.method} />
                {DO[s.method]}
              </h3>
              <p>
                {METHOD_LABEL[s.method]}, {s.n ? plural(s.n, 'session') : 'not tried yet'}
              </p>
            </div>
            {s.n > 0 && <Range stat={s} />}
          </li>
        ))}
      </ul>
      <details>
        <summary>See all sessions as a table</summary>
        <div className="scroll" tabIndex={0} role="region" aria-label="All sessions">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Method</th>
                <th>Check score</th>
                <th>Focus</th>
              </tr>
            </thead>
            <tbody>
              {all.map((p) => (
                <tr key={`${p.ts} ${p.method}`}>
                  <td>{dateOf(p.ts)}</td>
                  <td>{DO[p.method]}</td>
                  <td>{outOf5(p.score)} out of 5</td>
                  <td>{p.focus === null ? 'Not measured' : pct(p.focus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {events.length > 0 && (
        <details>
          <summary>See everything Attune noted</summary>
          <ul className="log">
            {events.map((e, i) => (
              <li key={i}>
                <span>{dateOf(e.ts, 'short')}</span>
                {plain(e.label)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function Range({ stat }: { stat: MethodStatView }) {
  const to100 = (share: number) => Math.max(0, Math.min(100, Math.round(share * 100)))
  const fit = to100(stat.mean_reward),
    low = to100(stat.ci_low),
    high = to100(stat.ci_high)
  return (
    <div className="range" data-kind={stat.method} role="img" aria-label={`About ${fit} out of 100, between ${low} and ${high}`}>
      <span style={{ left: `${low}%`, width: `${high - low}%` }} />
      <i style={{ left: `${fit}%` }} />
      <b style={{ left: `${fit}%` }}>{fit}</b>
      <small style={{ left: `${low}%` }}>{low}</small>
      <small style={{ left: `${high}%` }}>{high}</small>
    </div>
  )
}

// All subjects together: the month, and one sentence about the last seven days.
function Month({ list }: { list: SubjectSummary[] }) {
  const insights = useQueries({
    queries: list.map((s) => ({ queryKey: ['insights', s.subject.id], queryFn: () => api.insights(s.subject.id) })),
  })
  const activity = useLocal((s) => s.activity)
  if (insights.some((q) => q.isPending)) return null
  const now = new Date(clockNow())
  const week = now.getTime() - 7 * 86_400_000
  const days = new Map<string, DaySummary>()
  const on = (key: string) => days.get(key) ?? days.set(key, { sessions: 0, tasks: 0 }).get(key)!
  let sessions = 0,
    minutes = 0
  for (const p of insights.flatMap((q) => (q.data ? sessionsOf(q.data) : []))) {
    on(dayKey(new Date(p.ts))).sessions++
    if (Date.parse(p.ts) < week) continue
    sessions++
    minutes += (p.minutes ?? 0) * (p.focus ?? 1)
  }
  for (const a of activity) if (a.kind !== 'SESSION') on(a.date).tasks++
  const wins = days.get(todayKey())?.tasks ?? 0
  return (
    <section>
      <h2>{now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
      <p className="lead">
        {sessions
          ? `${plural(sessions, 'session')} in the last 7 days${minutes >= 1 ? `, about ${plural(Math.round(minutes), 'minute')} of focused time` : ''}.`
          : 'No sessions in the last 7 days. A short one is a good way back.'}
        {wins > 0 && ` ${plural(wins, 'small win')} today.`}
      </p>
      <MonthGrid days={days} now={now} />
    </section>
  )
}
