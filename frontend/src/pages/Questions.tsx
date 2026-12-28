// Questions you parked, during a session or a lecture, to answer when you are ready.
import { useState, type FormEvent } from 'react'
import { PageShell } from '../components/PageShell'
import { addQuestion, logActivity, setLocal, useLocal, type Question } from '../lib/local'
import { plural } from '../lib/method'

export function Questions() {
  const questions = useLocal((s) => s.questions)
  const [text, setText] = useState('')
  const [opened, setOpened] = useState<string | null>(null)
  const open = questions.filter((q) => !q.resolved),
    done = questions.filter((q) => q.resolved)
  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    addQuestion(text.trim())
    setText('')
  }
  const rows = (list: Question[]) => (
    <ul className="todo">
      {list.map((q) => (
        <Row key={q.id} q={q} open={opened === q.id} onOpen={(on) => setOpened(on ? q.id : null)} />
      ))}
    </ul>
  )
  return (
    <PageShell title="Questions">
      <div className="page questions">
        <h1>{open.length ? `${plural(open.length, 'question')} to answer` : questions.length ? 'All answered' : 'No questions waiting'}</h1>
        {!questions.length && <p className="lead">When something puzzles you in a session, press Park a question. It will wait here.</p>}
        <form className="add" onSubmit={add}>
          <label htmlFor="new-question">Add a question</label>
          <div>
            <input id="new-question" value={text} placeholder="Your question" onChange={(e) => setText(e.target.value)} />
            <button className="big" disabled={!text.trim()}>
              Add
            </button>
          </div>
        </form>
        {open.length > 0 && rows(open)}
        {done.length > 0 && (
          <>
            <h2>Answered</h2>
            {rows(done)}
          </>
        )}
      </div>
    </PageShell>
  )
}

function Row({ q, open, onOpen }: { q: Question; open: boolean; onOpen: (open: boolean) => void }) {
  const [title, ...rest] = q.text.split('\n') // a second line says what was on screen when it was parked
  const change = (patch: Partial<Question>) =>
    setLocal((s) => ({ questions: s.questions.map((x) => (x.id === q.id ? { ...x, ...patch } : x)) }))
  const mark = (resolved: boolean) => {
    change({ resolved })
    if (resolved) logActivity('QUESTION_RESOLVED', `Answered: ${title.slice(0, 60)}`)
    onOpen(false)
  }
  const about = [q.subjectName, ...rest].filter(Boolean).join(' ')
  return (
    <li data-done={q.resolved || undefined}>
      <label className="tick">
        <input type="checkbox" checked={q.resolved} onChange={(e) => mark(e.target.checked)} />
        <span className="sr-only">Answered: {title}</span>
      </label>
      <div>
        <button type="button" className="q" aria-expanded={open} onClick={() => onOpen(!open)}>
          <b>{title}</b>
          {!open && <span>{q.answer || (q.resolved ? 'Answered' : 'Write an answer')}</span>}
        </button>
        {open && (
          <div className="reply">
            {about && <p className="note">{about}</p>}
            <label>
              <span className="sr-only">Your answer to: {title}</span>
              <textarea
                autoFocus
                rows={3}
                placeholder="Your answer"
                value={q.answer ?? ''}
                onChange={(e) => change({ answer: e.target.value })}
              />
            </label>
            {!q.resolved && (
              <button type="button" className="big" onClick={() => mark(true)}>
                Mark as answered
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  )
}
