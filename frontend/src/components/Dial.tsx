import { Pause, Play } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import type { Method } from '../api/types'
import { angleOf, DialStage, type DialOptions } from '../glass/dialStage'
import { isStill } from '../glass/gl'
import { turnFor } from '../lib/method'
import type { TimerInfo } from '../lib/useSessionTimer'

const MIN = 5
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const isStep = (key: string): key is keyof typeof STEPS => key in STEPS
const STEPS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -99, End: 99 }

// Draws a glass dial into an element and keeps it up to date.
function useDial(options: DialOptions, watch: unknown[]) {
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<DialStage | null>(null)
  const latest = useRef(options)
  latest.current = options
  useLayoutEffect(() => {
    const s = new DialStage(root.current!, latest.current)
    stage.current = s
    return () => s.destroy()
  }, [])
  useLayoutEffect(() => {
    stage.current?.set(latest.current)
  }, watch) // eslint-disable-line react-hooks/exhaustive-deps
  return { root, stage }
}

// The big dial. With onSet you turn it to choose the minutes; without, it only shows them.
export function Dial({
  minutes,
  turn = turnFor(minutes),
  method,
  onSet,
  label,
  children,
}: {
  minutes: number
  turn?: number // minutes in one full turn
  method: Method
  onSet?: (minutes: number) => void
  label: string
  children?: ReactNode // the text in the middle, when it isn't the minutes
}) {
  const grip = useRef<HTMLDivElement>(null)
  const drag = useRef<{ last: number; raw: number; moved: boolean; x: number; y: number } | null>(null)
  const [held, setHeld] = useState(false)
  const now = useRef(minutes)
  now.current = minutes
  const { root, stage } = useDial(
    {
      angle: angleOf(minutes, turn),
      method,
      grip: !!onSet,
      onMove: (a, R) => {
        if (grip.current) grip.current.style.transform = `translate(${Math.sin(a) * R * 0.835}px,${-Math.cos(a) * R * 0.835}px)`
      },
    },
    [minutes, turn, method, !!onSet],
  )

  const each = turn / 6 // the numbers around the edge
  const marks = [1, 2, 3, 4, 5].map((i) => i * each)
  const max = marks[4]
  const degrees = 360 / turn // for one minute
  const pick = (m: number) => {
    const next = clamp(Math.round(m), MIN, max)
    if (next === now.current) return
    try {
      navigator.vibrate?.(4)
    } catch {
      /* not allowed here */
    }
    onSet?.(next)
  }
  const where = (e: PointerEvent | MouseEvent) => {
    const b = root.current!.getBoundingClientRect(),
      x = e.clientX - b.left - b.width / 2,
      y = e.clientY - b.top - b.height / 2
    return { deg: ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360, r: Math.hypot(x, y) / (b.width / 2) }
  }
  const show = (raw: number) => {
    const m = clamp(raw, MIN - 0.35, max + 0.35)
    stage.current?.set({ held: angleOf(m, turn) })
    pick(m)
  }
  const down = (e: PointerEvent) => {
    if (e.button) return
    const p = where(e),
      onGrip = e.currentTarget === grip.current
    if (!onGrip && (e.pointerType === 'touch' || p.r < 0.46)) return // a finger on the dish can still scroll the page; its tap is a click
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { last: p.deg, raw: now.current, moved: onGrip, x: e.clientX, y: e.clientY }
    if (onGrip) {
      setHeld(true)
      show(now.current)
    }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const p = where(e)
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return
      d.moved = true
      d.raw = clamp(p.deg / degrees, MIN, max)
      d.last = p.deg
      setHeld(true)
    }
    let k = p.deg - d.last
    if (k > 180) k -= 360
    if (k < -180) k += 360
    d.last = p.deg
    d.raw = clamp(d.raw + k / degrees, MIN - 3, max + 3)
    show(d.raw)
  }
  const up = () => {
    const d = drag.current,
      el = root.current
    drag.current = null
    if (!d || !el) return
    setHeld(false)
    stage.current?.set({ held: null })
    if (d.moved) {
      el.dataset.dragged = ''
      setTimeout(() => delete el.dataset.dragged)
    }
  }
  const tap = (e: MouseEvent) => {
    if ('dragged' in root.current!.dataset) return
    const p = where(e)
    if (p.r >= 0.46 && p.r <= 1.02) pick(Math.round(p.deg / 60) * each)
  }
  const key = (e: KeyboardEvent) => {
    if (isStep(e.key)) {
      e.preventDefault()
      pick(minutes + STEPS[e.key])
    }
  }
  const hand = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up }

  return (
    <div className="dial" ref={root} data-held={held || undefined} role={onSet ? 'group' : 'img'} aria-label={label}>
      {onSet && (
        <>
          <div className="dish" onClick={tap} {...hand} />
          {marks.map((m) => {
            const a = angleOf(m, turn)
            return (
              <button
                key={m}
                type="button"
                className="mark"
                tabIndex={-1}
                aria-label={`${m} minutes`}
                data-on={m === minutes || undefined}
                style={{ left: `${50 + Math.sin(a) * 59.5}%`, top: `${50 - Math.cos(a) * 59.5}%` }}
                onClick={() => pick(m)}
              >
                {m}
              </button>
            )
          })}
          <div
            ref={grip}
            className="grip"
            role="slider"
            tabIndex={0}
            aria-label="Minutes"
            aria-valuemin={MIN}
            aria-valuemax={max}
            aria-valuenow={minutes}
            aria-valuetext={`${minutes} minutes`}
            {...hand}
            onKeyDown={key}
            onPointerEnter={() => stage.current?.set({ hover: true })}
            onPointerLeave={() => stage.current?.set({ hover: false })}
          />
        </>
      )}
      <p className="mid" aria-hidden="true">
        {children ?? (
          <>
            <b>{minutes}</b>
            <span>min{onSet ? '' : ' left'}</span>
          </>
        )}
      </p>
    </div>
  )
}

// The same dial in the session's top bar. It empties as time passes. Press it to pause.
export function Clock({
  timer,
  method,
  paused,
  onToggle,
  cheer,
}: {
  timer: TimerInfo
  method: Method
  paused: boolean
  onToggle: () => void
  cheer?: number // the liquid swings each time this goes up
}) {
  const { mode, minutes, left, elapsedSec } = timer
  const turn = turnFor(minutes)
  const seconds = left ?? Math.min(elapsedSec, turn * 60)
  const { root, stage } = useDial({ angle: angleOf(isStill() ? Math.ceil(seconds / 60) : seconds / 60, turn), method, mini: true }, [
    seconds,
    turn,
    method,
  ])
  useEffect(() => {
    if (cheer) stage.current?.slosh(5)
  }, [cheer, stage])
  const m = left === null ? Math.floor(elapsedSec / 60) : Math.ceil(left / 60)
  const what = mode === 'UNTIMED' ? 'so far' : mode === 'POMODORO' ? 'to a break' : 'left'
  const Icon = paused ? Play : Pause
  return (
    <button
      type="button"
      className="clock"
      aria-label={`${paused ? 'Paused. Resume' : 'Pause'}. ${left === 0 ? 'Time is up' : `${m} minutes ${what}`}`}
      onClick={(e) => {
        onToggle()
        if (e.detail) e.currentTarget.blur() /* after a mouse press, Enter belongs to the big button again */
      }}
    >
      <span className="mini">
        <span ref={root} className="mini-dial" />
        <Icon weight="fill" aria-hidden="true" />
      </span>
      <span className="clock-text">
        {left === 0 ? (
          <b>Time is up</b>
        ) : (
          <>
            <b>{m} min</b>
            <span>{paused ? 'Paused' : what}</span>
          </>
        )}
      </span>
    </button>
  )
}
