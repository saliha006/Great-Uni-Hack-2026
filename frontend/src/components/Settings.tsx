import { Popover } from '@base-ui/react/popover'
import { Check, TextAa } from '@phosphor-icons/react'
import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { presenterToolsEnabled } from '../api/client'
import { setLocal, useLocal, type TimerMode } from '../lib/local'
import { setLook, tintOf, useLook, type Look, type Tint } from '../lib/look'
import { isDemoWorkspace, openTour } from '../lib/workspace'

export function Radios<T extends string | number>({
  label,
  value,
  onChange,
  options,
  hideLabel,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: [T, string][]
  hideLabel?: boolean
}) {
  return (
    <fieldset className="radios">
      <legend className={hideLabel ? 'sr-only' : undefined}>{label}</legend>
      {options.map(([v, text]) => (
        <label key={v}>
          <input type="radio" name={label} checked={v === value} onChange={() => onChange(v)} />
          <span>
            {v === value && <Check weight="bold" aria-hidden="true" />}
            {text}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="toggle">
      <span>{children}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

function Minutes({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <label className="minutes">
      {label}
      <input
        type="number"
        min={1}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.max(1, Math.min(max, Number(e.target.value) || value)))}
      />{' '}
      min
    </label>
  )
}

// How the page reads and, inside a session, how the time runs.
export function Settings({ session = false }: { session?: boolean }) {
  const look = useLook()
  const byMouse = useRef(false)
  const { timerMode, work, rest, showAttention } = useLocal((s) => ({
    timerMode: s.timerMode,
    work: s.pomodoroWork,
    rest: s.pomodoroBreak,
    showAttention: s.showAttention,
  }))
  return (
    <Popover.Root>
      <Popover.Trigger
        className="tool"
        aria-label="Settings"
        onClick={(e) => {
          byMouse.current = !!e.detail
        }}
      >
        <TextAa size={26} aria-hidden="true" />
        <span>Settings</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={12} className="over">
          <Popover.Popup className="pop" finalFocus={() => !byMouse.current} aria-label="Settings">
            {session && (
              <>
                <Radios<TimerMode>
                  label="Timer"
                  value={timerMode}
                  onChange={(v) => setLocal({ timerMode: v })}
                  options={[
                    ['ADAPTIVE', 'My time'],
                    ['POMODORO', 'Pomodoro'],
                    ['UNTIMED', 'No limit'],
                  ]}
                />
                {timerMode === 'POMODORO' && (
                  <div className="acts">
                    <Minutes label="Work" value={work} max={60} onChange={(pomodoroWork) => setLocal({ pomodoroWork })} />
                    <Minutes label="Break" value={rest} max={30} onChange={(pomodoroBreak) => setLocal({ pomodoroBreak })} />
                  </div>
                )}
              </>
            )}
            <Radios<Look['size']>
              label="Text size"
              value={look.size}
              onChange={(size) => setLook({ size })}
              options={[
                [0, 'Normal'],
                [1, 'Large'],
                [2, 'Largest'],
              ]}
            />
            <Radios<Tint>
              label="Page tint"
              value={tintOf(look)}
              onChange={(tint) => setLook({ tint })}
              options={[
                ['sea', 'Sea'],
                ['sand', 'Sand'],
                ['night', 'Night'],
              ]}
            />
            <div>
              <Toggle on={look.space} onChange={(space) => setLook({ space })}>
                More spacing
              </Toggle>
              <Toggle on={look.still} onChange={(still) => setLook({ still })}>
                No motion
              </Toggle>
              {session && (
                <Toggle on={showAttention} onChange={(v) => setLocal({ showAttention: v })}>
                  Show my focus
                </Toggle>
              )}
            </div>
            {!session && (!isDemoWorkspace || presenterToolsEnabled) && (
              <div className="acts">
                {!isDemoWorkspace && (
                  <button type="button" className="quiet" onClick={openTour}>
                    Guided demo
                  </button>
                )}
                {presenterToolsEnabled && (
                  <Link className="quiet" to="/dev">
                    Demo tools
                  </Link>
                )}
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
