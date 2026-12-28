// This month as a calendar. Days you studied are filled; empty days stay plain (no streaks, no "you broke it").
import type { DaySummary } from '../lib/activity'
import { dayKey, shadeFor } from '../lib/activity'

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function MonthGrid({ days, now }: { days: Map<string, DaySummary>; now: Date }) {
  const year = now.getFullYear(),
    month = now.getMonth()
  const lead = (new Date(year, month, 1).getDay() + 6) % 7
  const count = new Date(year, month + 1, 0).getDate()
  const today = dayKey(now)
  return (
    <div className="month">
      {WEEK.map((d) => (
        <span key={d} aria-hidden="true">
          {d}
        </span>
      ))}
      <ol>
        {Array.from({ length: count }, (_, i) => {
          const date = new Date(year, month, i + 1, 12),
            key = dayKey(date),
            d = days.get(key)
          const what = d ? [d.sessions && `${d.sessions} sessions`, d.tasks && `${d.tasks} small wins`].filter(Boolean).join(', ') : ''
          return (
            <li
              key={key}
              data-shade={d ? shadeFor(d) : 0}
              aria-current={key === today ? 'date' : undefined}
              title={what || undefined}
              style={i ? undefined : { gridColumnStart: lead + 1 }}
            >
              {i + 1}
              {what && <span className="sr-only">: {what}</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
