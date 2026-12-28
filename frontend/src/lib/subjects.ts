import { clockNow } from '../api/client'
import type { SubjectSummary } from '../api/types'

export const readinessOf = ({ readiness: r }: SubjectSummary): number | null => {
  const known = [r?.performance, r?.understanding].filter((x): x is number => x != null)
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null
}
export const daysUntil = (date?: string | null): number | null =>
  date ? Math.ceil((Date.parse(date) - Date.parse(clockNow())) / 86_400_000) : null

// The hardest thing first: suggest the least-ready subject, and let the nearest exam break a tie.
export function suggestSubject(subjects: SubjectSummary[]): SubjectSummary | undefined {
  return [...subjects].sort(
    (a, b) =>
      (readinessOf(a) ?? 0.5) - (readinessOf(b) ?? 0.5) ||
      (daysUntil(a.subject.exam_date) ?? 999) - (daysUntil(b.subject.exam_date) ?? 999),
  )[0]
}
