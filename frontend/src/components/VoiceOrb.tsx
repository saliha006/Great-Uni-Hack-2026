// The glass ball you talk to: it breathes when idle, swells with your voice and turns faster with Sam's.
import { useEffect, useRef } from 'react'

export type OrbState = 'idle' | 'connecting' | 'listening' | 'speaking'

const LABEL: Record<OrbState, string> = {
  idle: 'Press to talk',
  connecting: 'Connecting',
  listening: 'Sam is listening',
  speaking: 'Sam is talking',
}

export function VoiceOrb({
  state,
  level,
  onClick,
}: {
  state: OrbState
  // 0..1 loudness, read every frame (the SDK exposes input/output volume as plain getters).
  level?: () => number
  onClick: () => void
}) {
  const core = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    let smooth = 0
    const tick = () => {
      const target = level && (state === 'listening' || state === 'speaking') ? Math.min(1, level() * 2.2) : 0
      smooth += (target - smooth) * 0.25
      core.current?.style.setProperty('--orb-level', smooth.toFixed(3))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [level, state])

  const live = state === 'listening' || state === 'speaking'
  return (
    <div className="orb" data-state={state}>
      <button type="button" onClick={onClick} disabled={state === 'connecting'} aria-label={live ? 'Hang up' : LABEL[state]}>
        <span ref={core} aria-hidden="true" />
      </button>
      <p role="status">{LABEL[state]}</p>
    </div>
  )
}
