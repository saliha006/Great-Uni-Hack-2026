// /dev panel (PRD F9): seed the demo persona, advance days, force a reflection, reset.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { api, clockNow, usingMock } from '../api/client'
import type { Reflection } from '../api/types'
import { PageShell } from '../components/PageShell'
import { ReflectionNote } from '../components/ReflectionNote'
import { Toggle } from '../components/Settings'
import { Button, ErrorBox, Panel } from '../components/ui'
import { setLocal, useLocal } from '../lib/local'

export function Dev() {
  const qc = useQueryClient()
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: api.listSubjects })
  const simulateDrift = useLocal((s) => s.simulateDrift)
  const [days, setDays] = useState(14)
  const [log, setLog] = useState<string[]>([])
  const [reflections, setReflections] = useState<Reflection[]>([])
  const note = (m: string) => setLog((l) => [`${new Date().toLocaleTimeString()}: ${m}`, ...l].slice(0, 8))
  const refresh = () => qc.invalidateQueries()

  const personas = useQuery({ queryKey: ['personas'], queryFn: api.devPersonas })
  const [persona, setPersona] = useState('ada')
  const seed = useMutation({
    mutationFn: () => api.devSeed(persona),
    onSuccess: (r) => {
      setLocal({ seededFlag: true, resume: null })
      note(`Loaded ${r.name ?? 'demo student'}${r.label ? ` (${r.label})` : ''}: subject ${r.subject_ids.join(', ')}`)
      refresh()
    },
  })
  const advance = useMutation({
    mutationFn: () => api.devAdvanceDays(days),
    onSuccess: (r) => {
      setReflections(r.reflections)
      note(`Moved to ${new Date(r.advanced_to).toLocaleDateString('en-GB')}, ${r.reflections.length} reflection(s)`)
      refresh()
    },
  })
  const reflect = useMutation({
    mutationFn: (subject_id: number) => api.reflect({ subject_id, trigger: 'MANUAL' }),
    onSuccess: (r) => {
      setReflections([r])
      note(`Reflection: ${r.diagnosis}`)
      refresh()
    },
  })
  const reset = useMutation({
    mutationFn: api.devReset,
    onSuccess: () => {
      setLocal({ seededFlag: false, resume: null, questions: [], activity: [], frogSubjectId: null, frogDate: null })
      setReflections([])
      note('Reset everything')
      refresh()
    },
  })
  const usage = useQuery({ queryKey: ['usage'], queryFn: api.devUsage })
  const err = seed.error ?? advance.error ?? reflect.error ?? reset.error

  return (
    <PageShell title="Demo tools">
      <div className="page">
        <h1>Demo tools</h1>
        <p className="lead">
          {usingMock ? 'Running in the browser only.' : 'Running on the backend.'} The app's date is{' '}
          {new Date(clockNow()).toLocaleDateString('en-GB')}.
        </p>
        {err && <ErrorBox error={err} />}

        <div className="panels">
          <Panel title="Sample student">
            <div className="options">
              {(personas.data ?? []).map((p) => (
                <label key={p.key} className="option">
                  <input type="radio" name="persona" checked={persona === p.key} onChange={() => setPersona(p.key)} />
                  <span className="face">
                    <span>
                      <b>
                        {p.name}, {p.label}
                      </b>
                      <small>{p.blurb}</small>
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <div className="acts start">
              <Button variant="big" onClick={() => seed.mutate()} disabled={seed.isPending}>
                Load student
              </Button>
              <Button onClick={() => reset.mutate()} disabled={reset.isPending}>
                Reset everything
              </Button>
            </div>
          </Panel>

          <Panel title="Time and reflections">
            <div className="acts start">
              <label className="minutes">
                Days <input type="number" min={1} max={60} value={days} onChange={(e) => setDays(Number(e.target.value) || 1)} />
              </label>
              <Button onClick={() => advance.mutate()} disabled={advance.isPending}>
                Move on {days} days
              </Button>
            </div>
            <p className="note">Reflect now on</p>
            <div className="acts start">
              {(subjects.data ?? []).map((s) => (
                <Button key={s.subject.id} onClick={() => reflect.mutate(s.subject.id)} disabled={reflect.isPending}>
                  {s.subject.name}
                </Button>
              ))}
              {!subjects.data?.length && <p>Load a student or add a subject first.</p>}
            </div>
            <Toggle on={simulateDrift} onChange={(on) => setLocal({ simulateDrift: on })}>
              Pretend I'm drifting, so a break starts
            </Toggle>
          </Panel>

          <Panel title="LLM usage">
            <p className="note">{usingMock ? 'The browser copy makes no LLM calls.' : 'From GET /dev/usage.'}</p>
            <dl>
              {Object.entries(usage.data ?? {}).map(([k, v]) => (
                <Fragment key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </Fragment>
              ))}
            </dl>
          </Panel>

          {log.length > 0 && (
            <Panel title="Log">
              <ul>
                {log.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        {reflections.length > 0 && (
          <>
            <h2>Latest reflections</h2>
            {reflections.map((r) => (
              <ReflectionNote key={r.id} reflection={r} />
            ))}
          </>
        )}
      </div>
    </PageShell>
  )
}
