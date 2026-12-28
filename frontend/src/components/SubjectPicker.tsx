import type { SubjectSummary } from '../api/types'

// The subject you are looking at. With more than one it is a menu.
export function SubjectPicker({
  subjects,
  value,
  onChange,
}: {
  subjects: SubjectSummary[]
  value: number
  onChange: (id: number) => void
}) {
  if (subjects.length < 2) return <b>{subjects[0]?.subject.name}</b>
  return (
    <label className="pick">
      <span className="sr-only">Subject</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {subjects.map((s) => (
          <option key={s.subject.id} value={s.subject.id}>
            {s.subject.name}
          </option>
        ))}
      </select>
    </label>
  )
}
