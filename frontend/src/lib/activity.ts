// Turns a day's work into a shade for the month on the Progress page (Project.md: "daily + tasks").
export interface DaySummary {
  sessions: number // finished study sessions (from the API)
  tasks: number // hardest-first subjects done + questions answered (this browser)
}

export type Shade = 0 | 1 | 2 | 3

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// A session counts as two tasks so one session already reads as a real day (small wins show).
// Cut-offs are a design guess (TUNE).
export function shadeFor({ sessions, tasks }: DaySummary): Shade {
  const points = sessions * 2 + tasks
  return points === 0 ? 0 : points <= 1 ? 1 : points <= 3 ? 2 : 3
}
