// Every session as one glass piece, with a glass reader you slide along to read them.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Method } from '../api/types'
import { ChartStage, MAX_POINTS, type ChartLayout } from '../glass/chartStage'
import { DO, pct } from '../lib/method'

export type Metric = 'score' | 'focus'
export interface SessionPoint {
  ts: string
  method: Method
  score: number
  focus: number | null
  minutes: number | null
} // shares, 0 to 1
export const SHOWN = Math.min(30, MAX_POINTS)

const LINES = [40, 60, 80, 100]
export const dateOf = (ts: string, month: 'short' | 'long' = 'long') => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month })
export const valueOf = (p: SessionPoint, metric: Metric) =>
  metric === 'focus' ? (p.focus === null ? 'Not measured' : pct(p.focus)) : pct(p.score)

export function SessionsChart({
  points,
  at,
  onAt,
  metric,
  period,
}: {
  points: SessionPoint[]
  at: number
  onAt: (index: number) => void
  metric: Metric
  period: [number, number] | null
}) {
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<ChartStage | null>(null)
  const here = useRef<HTMLElement>(null)
  const held = useRef<{ x: number; on: boolean } | null>(null)
  const [lay, setLay] = useState<ChartLayout | null>(null)
  const lo = Math.min(30, ...points.map((p) => Math.min(p.score, p.focus ?? 1) * 100 - 5))
  const lines = lo < 15 ? [20, ...LINES] : LINES
  const options = {
    points: points.map((p) => ({ method: p.method, score: p.score * 100, focus: p.focus === null ? null : p.focus * 100 })),
    at,
    metric,
    period,
    lines,
    lo,
  }
  const latest = useRef(options)
  latest.current = options

  useLayoutEffect(() => {
    const el = root.current!
    const onMove = (x: number, w: number) => {
      const e = here.current
      if (e) {
        const half = e.offsetWidth / 2
        e.style.transform = `translateX(${Math.min(x - half, el.clientWidth - half * 2)}px)`
      }
      el.style.setProperty('--x', `${x}px`)
      el.style.setProperty('--lw', `${w}px`)
    }
    const s = (stage.current = new ChartStage(el, { ...latest.current, onLayout: setLay, onMove }))
    return () => s.destroy()
  }, [])
  useLayoutEffect(() => {
    stage.current?.set(latest.current)
  }, [at, metric, points]) // eslint-disable-line react-hooks/exhaustive-deps

  const last = points.length - 1
  const pick = (i: number) => {
    const n = Math.max(0, Math.min(last, i))
    if (n !== at) onAt(n)
  }
  const from = (e: PointerEvent) => {
    const x = e.clientX - root.current!.getBoundingClientRect().left
    pick(Math.round(stage.current!.indexAt(x)))
    return x
  }
  const grab = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    stage.current?.set({ held: true })
  }
  const down = (e: PointerEvent) => {
    if (e.button) return
    held.current = { x: e.clientX, on: e.pointerType === 'mouse' }
    if (held.current.on) {
      grab(e)
      stage.current?.hold(from(e))
    }
  }
  const move = (e: PointerEvent) => {
    const h = held.current
    if (!h) return
    if (!h.on && Math.abs(e.clientX - h.x) > 6) {
      h.on = true
      grab(e)
    }
    if (h.on) stage.current?.hold(from(e))
  }
  const up = (e: PointerEvent) => {
    const h = held.current
    held.current = null
    if (!h) return
    if (!h.on && e.type === 'pointerup') from(e)
    stage.current?.set({ held: false })
    root.current?.querySelector<HTMLElement>('[role=slider]')?.focus({ preventScroll: true })
  }
  const steps: Record<string, number> = {
    ArrowLeft: at - 1,
    ArrowDown: at - 1,
    ArrowRight: at + 1,
    ArrowUp: at + 1,
    PageDown: at - 5,
    PageUp: at + 5,
    Home: 0,
    End: last,
  }
  const key = (e: KeyboardEvent) => {
    if (e.key in steps) {
      e.preventDefault()
      pick(steps[e.key])
    }
  }

  const every = lay ? Math.max(1, Math.ceil(96 / lay.gap)) : 1
  const dates = points.map((_, i) => i).filter((i) => i % every === 0)
  const p = points[at]
  return (
    <div>
      <div className="chart" ref={root} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {lay &&
          lines.map((v) => (
            <span key={v} className="y" aria-hidden="true" style={{ top: lay.Y(v) }}>
              {v}%
            </span>
          ))}
        <div
          className="reader"
          role="slider"
          tabIndex={0}
          aria-label="Session"
          aria-valuemin={1}
          aria-valuemax={points.length}
          aria-valuenow={at + 1}
          aria-valuetext={`${dateOf(p.ts)}. ${metric === 'focus' ? 'Focus' : 'Check score'} ${valueOf(p, metric)}. ${DO[p.method]}.`}
          onKeyDown={key}
        />
      </div>
      <div className="days" aria-hidden="true">
        {lay &&
          dates.map((i) => (
            <span key={i} data-off={Math.abs(i - at) * lay.gap < 76 || undefined} style={{ left: lay.X(i) }}>
              {dateOf(points[i].ts, 'short')}
            </span>
          ))}
        <b ref={here}>{dateOf(p.ts, 'short')}</b>
      </div>
    </div>
  )
}
