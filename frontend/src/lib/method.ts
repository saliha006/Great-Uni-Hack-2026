// What you do in each method, in plain words. The method's own name is always shown next to it.
import type { Method } from '../api/types'

export const DO: Record<Method, string> = {
  FEYNMAN: 'Teach it',
  PRACTICE_TEST: 'Answer questions',
  ACTIVE_RECALL: 'Remember it',
  SPACED_FLASHCARDS: 'Use flashcards',
  BLURTING: 'Write it all down',
}
export const LIVE_METHODS: Method[] = ['FEYNMAN', 'PRACTICE_TEST', 'ACTIVE_RECALL']

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
export const pct = (share: number) => `${Math.round(share * 100)}%`
// The quick check has five questions and can give half marks.
export const outOf5 = (share: number) => {
  const points = Math.round(share * 10) / 2
  return Number.isInteger(points) ? String(points) : points.toFixed(1)
}
// Seeded history is labelled in its text by the backend; the page says it once instead.
export const DEMO_LABEL = '[Demo data]'
export const unlabel = (text: string) => text.replace(DEMO_LABEL, '').trim()

// The backend's own words for things, said the way the rest of the page says them.
export const plain = (text: string) =>
  unlabel(text)
    .replace(/\bChunk (\d+)\b/g, 'part $1 of your notes')
    .replace('Calibration round', 'Round')
    .replace('on a similar chunk', 'on a similar part of your notes')
    .replace('probe scores', 'check scores')

// One turn of the dial. Half an hour suits most plans; a longer plan gets a whole hour.
export const turnFor = (minutes: number) => (minutes > 25 ? 60 : 30)
