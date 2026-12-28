import { useEffect, useState } from 'react'
import { useLocal, type TimerMode } from './local'

export interface TimerInfo {
  mode: TimerMode
  minutes: number // what the dial counts down from: the time set on it, or one Pomodoro
  left: number | null // seconds; null when there is no limit
  elapsedSec: number
}

// Counts while the page is studying and not paused. Calls onPomodoroEnd / onPlannedEnd once each time.
export function useSessionTimer(
  plannedMin: number,
  paused: boolean,
  onPomodoroEnd: () => void,
  onPlannedEnd: () => void,
  initialSec = 0,
): TimerInfo {
  const { mode, work } = useLocal((s) => ({ mode: s.timerMode, work: s.pomodoroWork }))
  const [elapsed, setElapsed] = useState(initialSec)
  const [pomodoro, setPomodoro] = useState(() => Math.floor(initialSec / (work * 60)) + 1)
  const [plannedFired, setPlannedFired] = useState(initialSec >= plannedMin * 60)

  useEffect(() => {
    if (paused) return
    const t = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(t)
  }, [paused])

  useEffect(() => {
    if (mode === 'POMODORO' && elapsed > 0 && elapsed >= pomodoro * work * 60) {
      setPomodoro((p) => p + 1)
      onPomodoroEnd()
    }
    if (mode === 'ADAPTIVE' && !plannedFired && elapsed >= plannedMin * 60) {
      setPlannedFired(true)
      onPlannedEnd()
    }
  }, [elapsed, mode, pomodoro, work, plannedMin, plannedFired, onPomodoroEnd, onPlannedEnd])

  const minutes = mode === 'POMODORO' ? work : plannedMin
  const left = mode === 'UNTIMED' ? null : Math.max(0, (mode === 'POMODORO' ? pomodoro * work : plannedMin) * 60 - elapsed)
  return { mode, minutes, left, elapsedSec: elapsed }
}
