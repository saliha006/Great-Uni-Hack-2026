// The top of a session: close, how far you are, the clock, and the tools. It stays put while the questions change.
import { X } from '@phosphor-icons/react'
import { useEffect, useRef, type ReactNode } from 'react'

export function SessionTop({
  label,
  part,
  focus,
  clock,
  tools,
  onClose,
}: {
  label: string
  part: number
  focus?: string | null
  clock?: ReactNode
  tools: ReactNode
  onClose: () => void
}) {
  const top = useRef<HTMLElement>(null)
  // The chat keeps Sam's points just under this bar, so it needs the bar's height.
  useEffect(() => {
    const ro = new ResizeObserver(([e]) =>
      document.documentElement.style.setProperty('--top', `${Math.floor((e.target as HTMLElement).offsetHeight)}px`),
    )
    ro.observe(top.current!)
    return () => ro.disconnect()
  }, [])
  const now = Math.round(part * 100)
  return (
    <header className="top" ref={top}>
      <button type="button" className="close" aria-label="Close and keep my place" onClick={onClose}>
        <X size={28} weight="bold" />
      </button>
      <div className="progress">
        <div
          className="track"
          role="progressbar"
          aria-label="Session"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={now}
          aria-valuetext={label}
        >
          <span style={{ width: `${Math.max(3, now)}%` }} />
        </div>
        <p>
          <span>{label}</span>
          {focus && <span className="focus-state">{focus}</span>}
        </p>
      </div>
      <div className="tools">{tools}</div>
      {clock}
    </header>
  )
}
