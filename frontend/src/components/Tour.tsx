// Guided demo: Next / Back walks through the pitch, moving to the right screen with a short note at each step.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { Method } from '../api/types'
import { setLocal } from '../lib/local'
import { leaveTour, openTour, TOUR_STORAGE_KEY } from '../lib/workspace'
import { Button } from './ui'

type Ctx = { subjectId: number }
interface Step {
  title: string
  note: string
  // Runs when the step opens; returns where to go.
  enter?: (ctx: Ctx) => Promise<string | void>
  cta?: { label: string; run: (ctx: Ctx) => Promise<string | void>; done: string }
}

async function openSession(subjectId: number, method: Method): Promise<string> {
  const session = await api.createSession({ subject_id: subjectId, method })
  setLocal({ resume: { session, subjectName: 'Data Structures', itemsDone: 0, savedAt: new Date().toISOString() } })
  return `/session/${session.id}`
}

const ADA_INSIGHTS = ({ subjectId }: Ctx) => `/insights/${subjectId}`

const STEPS: Step[] = [
  {
    title: 'Meet Ada',
    note: 'Ada is studying Data Structures. Load a few weeks of made-up sessions to see what Attune learns from them.',
    cta: {
      label: 'Load Ada',
      done: "These are Ada's sessions so far. Slide along the chart to read each one.",
      run: async () => {
        const r = await api.devSeed('ada')
        setLocal({ seededFlag: true, resume: null })
        return ADA_INSIGHTS({ subjectId: r.subject_ids[0] })
      },
    },
  },
  {
    title: 'Three ways to study, one check',
    note: 'Ada tried three methods and took the same 5-question check after each. "How sure is Attune?" shows how well each one seems to fit. When Ada got tired, Attune made the sessions shorter.',
    enter: async (ctx) => ADA_INSIGHTS(ctx),
  },
  {
    title: 'See Attune change the plan',
    note: "Move on one week. Ada's focus is back, but the scores have stopped rising.",
    cta: {
      label: 'Move on 7 days',
      done: 'Attune now tries a different method for 7 days. "What Attune changed" says why.',
      run: async (ctx) => {
        await api.devAdvanceDays(7)
        return ADA_INSIGHTS(ctx)
      },
    },
  },
  {
    title: 'Did the change work?',
    note: 'Attune keeps the new method only if the scores go up by at least 5 points out of 100.',
    cta: {
      label: 'Move on 7 more days',
      done: 'The newest change on this page says how it went. You can also try a session yourself.',
      run: async (ctx) => {
        await api.devAdvanceDays(7)
        return ADA_INSIGHTS(ctx)
      },
    },
  },
]

type TourProgress = { step: number; completed: number[] }

function readProgress(): TourProgress {
  try {
    const raw = sessionStorage.getItem(TOUR_STORAGE_KEY)
    if (raw) {
      const { step, completed } = JSON.parse(raw) as TourProgress
      if (Number.isInteger(step) && step >= 0 && step < STEPS.length && Array.isArray(completed)) {
        return { step, completed }
      }
    }
  } catch {
    /* start at the first step when progress is unavailable */
  }
  return { step: 0, completed: [] }
}

export function Tour() {
  const navigate = useNavigate()
  const studying = useLocation().pathname.startsWith('/session/') // nothing else belongs on screen in a session
  const qc = useQueryClient()
  const [progress, setProgress] = useState(readProgress)
  const i = progress.step
  const [ctx, setCtx] = useState<Ctx>({ subjectId: 1 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    try {
      sessionStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(progress))
    } catch {
      /* keep progress in memory */
    }
  }, [progress])

  // The page below fits itself into the height that is left.
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) =>
      document.documentElement.style.setProperty('--tour', `${(e.target as HTMLElement).offsetHeight}px`),
    )
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])

  const run = async (fn: (c: Ctx) => Promise<string | void>, completeStep?: number) => {
    setBusy(true)
    setError(null)
    try {
      const to = await fn(ctx)
      const seeded = to?.match(/^\/insights\/(\d+)/)
      if (seeded) setCtx({ subjectId: Number(seeded[1]) })
      await qc.invalidateQueries()
      if (to) navigate(to)
      if (completeStep !== undefined) {
        setProgress((p) => ({ ...p, completed: [...p.completed, completeStep] }))
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const go = (n: number) => {
    setError(null)
    setProgress((p) => ({ ...p, step: n }))
    const enter = STEPS[n].enter
    if (enter) void run(enter)
  }

  const step = STEPS[i]
  const cta = step.cta
  const done = progress.completed.includes(i)
  const last = i === STEPS.length - 1
  const sample = (method: Method) => run(({ subjectId }) => openSession(subjectId, method))
  return (
    <aside aria-labelledby="demo-step" className="tour" ref={box} hidden={studying}>
      <div className="tour-text">
        <p className="note">
          Guided demo, {i + 1} of {STEPS.length}
        </p>
        <h2 id="demo-step" aria-live="polite">
          {step.title}
        </h2>
        <p>{cta && done ? cta.done : step.note}</p>
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="tour-acts">
        {last && done && (
          <>
            <Button disabled={busy} onClick={() => sample('PRACTICE_TEST')}>
              Try answering questions
            </Button>
            <Button disabled={busy} onClick={() => sample('FEYNMAN')}>
              Try teaching Sam
            </Button>
          </>
        )}
        {cta && !done ? (
          <Button variant="big" disabled={busy} onClick={() => run(cta.run, i)}>
            {cta.label}
          </Button>
        ) : last ? (
          <Button variant="big" disabled={busy} onClick={leaveTour}>
            Finish
          </Button>
        ) : (
          <Button variant="big" disabled={busy} onClick={() => go(i + 1)}>
            Next
          </Button>
        )}
        <div className="quiets">
          {i > 0 && (
            <Button variant="quiet" disabled={busy} onClick={() => go(i - 1)}>
              Back
            </Button>
          )}
          {i > 0 && (
            <Button variant="quiet" onClick={openTour}>
              Start again
            </Button>
          )}
          <Button variant="quiet" onClick={leaveTour}>
            Leave demo
          </Button>
        </div>
      </div>
    </aside>
  )
}
