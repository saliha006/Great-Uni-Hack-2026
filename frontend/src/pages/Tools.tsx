// Quizzes, flashcards and practice papers, all made from the student's own notes. They need the backend.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, usingMock } from '../api/client'
import type { StudyItem, StudyKind } from '../api/types'
import { AskNotes } from '../components/AskNotes'
import { PageShell } from '../components/PageShell'
import { QuizCard } from '../components/QuizCard'
import { SubjectPicker } from '../components/SubjectPicker'
import { Switch } from '../components/Switch'
import { Button, ButtonLink, ErrorBox, Spinner } from '../components/ui'
import { plain, plural } from '../lib/method'

const KINDS: { value: StudyKind; text: string }[] = [
  { value: 'quiz', text: 'Quiz' },
  { value: 'flashcards', text: 'Flashcards' },
  { value: 'paper', text: 'Practice paper' },
]
const ABOUT: Record<StudyKind, string> = {
  quiz: 'Questions from all your notes. A wrong answer gets you a hint and another go.',
  flashcards: 'Say the answer in your head, then turn the card.',
  paper: 'Exam-style questions, with marks.',
}

export function Tools() {
  return (
    <PageShell title="Study tools">
      <div className="page tools-page">
        {usingMock ? (
          <>
            <h1>Study tools need the full app</h1>
            <p className="lead">
              Quizzes, flashcards and practice papers are made from your notes by the Attune server. This copy runs in the browser only.
            </p>
            <div>
              <ButtonLink to="/">Go to Today</ButtonLink>
            </div>
          </>
        ) : (
          <Sets />
        )}
      </div>
    </PageShell>
  )
}

function Sets() {
  const [params, setParams] = useSearchParams()
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: api.listSubjects })
  const list = subjects.data ?? []
  const id = (list.find((s) => s.subject.id === Number(params.get('subject'))) ?? list[0])?.subject.id
  const kind = KINDS.find((k) => k.value === params.get('kind'))?.value ?? 'quiz'
  const set = useQuery({ queryKey: ['study-set', id, kind], queryFn: () => api.studySet(id!, kind), enabled: id !== undefined })
  const pick = (patch: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...patch }, { replace: true })

  if (subjects.isPending) return <Spinner label="Getting your subjects" />
  if (subjects.isError) return <ErrorBox error={subjects.error} onRetry={() => void subjects.refetch()} />
  if (id === undefined)
    return (
      <>
        <h1>Add your notes first</h1>
        <p className="lead">Quizzes, flashcards and papers are made from them.</p>
        <div>
          <ButtonLink to="/onboarding">Add a subject</ButtonLink>
        </div>
      </>
    )
  return (
    <>
      <div className="intro">
        <h1>Practise from your notes</h1>
        <div className="row">
          <p className="exam">
            <SubjectPicker subjects={list} value={id} onChange={(n) => pick({ subject: String(n) })} />
          </p>
          <AskNotes key={id} subjectId={id} />
        </div>
      </div>
      <Switch label="Study tool" value={kind} onChange={(k) => pick({ kind: k })} options={KINDS} />
      <p className="note">
        {ABOUT[kind]}
        {set.data && kind === 'paper' && ` About ${plural(set.data.minutes, 'minute')}.`}
      </p>
      {set.isPending && <Spinner label="Making it from your notes" />}
      {set.isError && <ErrorBox error={set.error} onRetry={() => void set.refetch()} />}
      {set.data &&
        (set.data.items.length ? (
          <OneByOne key={`${id} ${kind}`} subjectId={id} kind={kind} items={set.data.items} />
        ) : (
          <p className="lead">There isn't enough in your notes for this yet.</p>
        ))}
    </>
  )
}

function OneByOne({ subjectId, kind, items }: { subjectId: number; kind: StudyKind; items: StudyItem[] }) {
  const [at, setAt] = useState(0)
  const noun = kind === 'flashcards' ? 'Card' : 'Question'
  return (
    <section className="one" aria-label={`${noun}s`}>
      <div className="progress">
        <div className="track" role="progressbar" aria-label={noun} aria-valuemin={1} aria-valuemax={items.length} aria-valuenow={at + 1}>
          <span style={{ width: `${((at + 1) / items.length) * 100}%` }} />
        </div>
        <p>
          <span>
            {noun} {at + 1} of {items.length}
          </span>
          {kind === 'paper' && items[at].section && <span>Section {items[at].section}</span>}
        </p>
      </div>
      {/* Every question stays mounted, so an answer is still there when you come back to it. */}
      {items.map((it, i) => (
        <div key={it.qid} hidden={i !== at}>
          {kind === 'flashcards' ? (
            <Flashcard item={it} />
          ) : (
            <QuizCard
              subjectId={subjectId}
              qid={it.qid}
              kind={it.kind}
              prompt={it.prompt}
              options={it.options}
              quote={it.quote}
              source={it.source}
              marks={kind === 'paper' ? it.marks : null}
            />
          )}
        </div>
      ))}
      <div className="step-buttons">
        <Button disabled={at === 0} onClick={() => setAt(at - 1)}>
          Back
        </Button>
        <Button disabled={at === items.length - 1} onClick={() => setAt(at + 1)}>
          Next
        </Button>
      </div>
    </section>
  )
}

function Flashcard({ item }: { item: StudyItem }) {
  const [turned, setTurned] = useState(false)
  return (
    <div className="flash" data-turned={turned || undefined}>
      <h2>{item.prompt}</h2>
      {turned && (
        <div className="back" role="status">
          <p>{item.back}</p>
          {item.quote && (
            <blockquote>
              {item.quote}
              <cite>From {plain(item.source)}</cite>
            </blockquote>
          )}
        </div>
      )}
      <Button variant={turned ? 'quiet' : 'big'} onClick={() => setTurned(!turned)}>
        {turned ? 'Hide the answer' : 'Turn the card'}
      </Button>
    </div>
  )
}
