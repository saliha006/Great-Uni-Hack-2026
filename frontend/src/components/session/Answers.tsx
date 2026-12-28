// The two ways to answer: choose one, or write it.
import { Check, Minus } from '@phosphor-icons/react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

export function Choices({
  options,
  pick,
  onPick,
  done = false,
  answer,
  out,
}: {
  options: string[]
  pick: string
  onPick: (option: string) => void
  done?: boolean
  answer?: string | null // once done, the right answer and yours are marked in place
  out?: string[] | null // ruled out by a hint
}) {
  const name = useId()
  return (
    <div className="options">
      {options.map((o, i) => {
        const right = done && o === answer,
          mine = done && o === pick,
          gone = !!out?.includes(o)
        return (
          <label
            key={o}
            className="option"
            data-right={right || undefined}
            data-mine={(mine && !right) || undefined}
            data-out={gone || undefined}
          >
            <input type="radio" name={name} checked={o === pick} disabled={gone} onChange={() => onPick(o)} />
            <span className="face">
              <i aria-hidden="true">{right ? <Check size={20} weight="bold" /> : mine ? <Minus size={20} weight="bold" /> : i + 1}</i>
              <span>{o}</span>
              {(right || mine || gone) && <em>{right ? (mine ? 'Right' : 'Right answer') : mine ? 'Your answer' : 'Not this one'}</em>}
            </span>
          </label>
        )
      })}
    </div>
  )
}

// A question with choices. The heading takes the focus, so a screen reader starts there.
export function ChooseOne({ title, busy, ...choices }: { title: string; busy?: boolean } & Parameters<typeof Choices>[0]) {
  const h = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    h.current?.focus({ preventScroll: true })
  }, [title])
  return (
    <fieldset className="ask" disabled={choices.done || busy}>
      <legend>
        <h1 ref={h} tabIndex={-1}>
          {title}
        </h1>
      </legend>
      <Choices {...choices} />
    </fieldset>
  )
}

export function Write({
  title,
  value,
  onChange,
  done = false,
  hint,
  placeholder = 'One or two sentences',
  children,
}: {
  title: string
  value: string
  onChange: (text: string) => void
  done?: boolean
  hint?: string
  placeholder?: string
  children?: ReactNode
}) {
  const h = useRef<HTMLHeadingElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  // On a phone the keyboard would cover the question, so it waits for a tap.
  useEffect(() => {
    ;(matchMedia('(pointer: fine)').matches ? box.current : h.current)?.focus({ preventScroll: true })
  }, [title])
  return (
    <div className="ask">
      <h1 ref={h} tabIndex={-1}>
        {title}
      </h1>
      {hint && <p className="lead">{hint}</p>}
      {done ? (
        <div className="wrote">
          <b>You wrote</b>
          <p>{value || 'Nothing this time.'}</p>
        </div>
      ) : (
        <label>
          <span className="sr-only">Your answer</span>
          <textarea ref={box} rows={4} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        </label>
      )}
      {children}
    </div>
  )
}
