// Small shared pieces. The look of each class is in index.css.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

type Variant = 'big' | 'soft' | 'quiet'

export function Button({ variant = 'soft', type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...rest} type={type} className={variant} />
}

// Navigation styled as a button: one interactive element, not a <button> inside an <a>.
export function ButtonLink({ variant = 'big', ...rest }: LinkProps & { variant?: Variant }) {
  return <Link {...rest} className={variant} />
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

export function Meter({ value, label }: { value: number | null; label: string }) {
  const pct = value === null ? 0 : Math.round(value * 100)
  return (
    <div className="meter">
      <p>
        <span>{label}</span>
        <b>{value === null ? 'Not enough yet' : `${pct}%`}</b>
      </p>
      <div className="track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <p role="status" className="waiting">
      <span aria-hidden="true" />
      {label}
    </p>
  )
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="notice">
      <span>
        <b>That didn't work.</b> {error instanceof Error ? error.message : String(error)}
      </span>
      {onRetry && (
        <button type="button" className="quiet" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}
