// Add a subject in three short steps: its name, your notes, then the first session.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { UploadSimple } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { api, usingMock } from '../api/client'
import type { Subject, SubjectKind } from '../api/types'
import { PageShell } from '../components/PageShell'
import { Button, ButtonLink, ErrorBox } from '../components/ui'
import { plural } from '../lib/method'
import { useStartSession } from '../lib/useStartSession'

const STEPS = ['Your subject', 'Your notes', 'First session']
const MIN_WORDS = 900
const KINDS: [SubjectKind, string, string][] = [
  ['KNOWLEDGE', 'Things to know', 'Theory, languages, history'],
  ['PERFORMANCE', 'Problems to solve', 'Maths, coding, physics'],
]

export function Onboarding() {
  const qc = useQueryClient()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<SubjectKind>('KNOWLEDGE')
  const [exam, setExam] = useState('')
  const [text, setText] = useState('')
  const [pdf, setPdf] = useState<{ name: string; b64: string } | null>(null)
  const [fileNote, setFileNote] = useState<string | null>(null)
  const [subject, setSubject] = useState<Subject | null>(null)
  const [chunks, setChunks] = useState(0)
  const start = useStartSession()
  const words = text.split(/\s+/).filter(Boolean).length

  const create = useMutation({
    mutationFn: () => api.createSubject({ name: name.trim(), kind, exam_date: exam || null }),
    onSuccess: (s) => {
      setSubject(s)
      setStep(1)
      void qc.invalidateQueries({ queryKey: ['subjects'] })
    },
  })
  const material = useMutation({
    mutationFn: () => api.addMaterial(subject!.id, { title: pdf?.name ?? `${subject!.name} notes`, text, pdf_base64: pdf?.b64 }),
    onSuccess: (r) => {
      setChunks(r.chunk_count)
      setStep(2)
      void qc.invalidateQueries({ queryKey: ['subjects'] })
    },
  })

  const onFile = async (f: File | undefined) => {
    if (!f) return
    // Text files are read here; a PDF goes to the backend base64-encoded and is read there with pypdf.
    if (f.type === 'application/pdf') {
      if (usingMock) {
        setFileNote('This copy of Attune can only read text files. Paste the text instead.')
        return
      }
      const bytes = new Uint8Array(await f.arrayBuffer())
      let bin = ''
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      setPdf({ name: f.name, b64: btoa(bin) })
      setFileNote(`${f.name} is ready.`)
      return
    }
    setPdf(null)
    setFileNote(null)
    setText(await f.text())
  }
  const again = () => {
    setStep(0)
    setName('')
    setText('')
    setExam('')
    setSubject(null)
    setPdf(null)
    setFileNote(null)
    create.reset()
    material.reset()
  }

  return (
    <PageShell title="Add a subject">
      <div className="page setup">
        <div className="progress">
          <div className="track" role="progressbar" aria-label="Add a subject" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}>
            <span style={{ width: `${((step + 1) / 3) * 100}%` }} />
          </div>
          <p>
            <span>
              Step {step + 1} of 3: {STEPS[step]}
            </span>
          </p>
        </div>

        {step === 0 && (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              if (name.trim()) create.mutate()
            }}
          >
            <Title>What are you studying?</Title>
            <label className="field">
              <b>Subject name</b>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Data Structures" />
            </label>
            <fieldset className="field">
              <legend>
                <b>What is it mostly?</b>
              </legend>
              <div className="options two">
                {KINDS.map(([value, label, examples]) => (
                  <label key={value} className="option">
                    <input type="radio" name="kind" checked={kind === value} onChange={() => setKind(value)} />
                    <span className="face">
                      <span>
                        <b>{label}</b>
                        <small>{examples}</small>
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="field short">
              <b>Exam date, if you have one</b>
              <input type="date" value={exam} onChange={(e) => setExam(e.target.value)} />
            </label>
            {create.isError && <ErrorBox error={create.error} />}
            <div>
              <Button variant="big" type="submit" disabled={!name.trim() || create.isPending}>
                Continue
              </Button>
            </div>
          </form>
        )}

        {step === 1 && subject && (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              material.mutate()
            }}
          >
            <Title>Add your {subject.name} notes</Title>
            <p className="lead">Every question Attune asks comes from them.</p>
            <label className="field">
              <b>Your notes</b>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} placeholder="Paste them here" />
            </label>
            <div className="row">
              <p className="note">
                {plural(words, 'word')}
                {words > 0 && words < MIN_WORDS && `. About ${MIN_WORDS} gives you enough for three sessions.`}
              </p>
              <label className="soft upload">
                <UploadSimple size={24} aria-hidden="true" />
                {usingMock ? 'Use a text file' : 'Use a text file or PDF'}
                <input
                  type="file"
                  accept={usingMock ? '.txt,.md,text/plain' : '.txt,.md,text/plain,application/pdf'}
                  className="sr-only"
                  onChange={(e) => void onFile(e.target.files?.[0])}
                />
              </label>
            </div>
            {fileNote && (
              <p role="status" className="notice">
                {fileNote}
              </p>
            )}
            {material.isError && <ErrorBox error={material.error} />}
            <div>
              <Button variant="big" type="submit" disabled={(!words && !pdf) || material.isPending}>
                {material.isPending ? 'Reading your notes' : 'Continue'}
              </Button>
            </div>
          </form>
        )}

        {step === 2 && subject && (
          <div className="last">
            <Title>Your notes are ready</Title>
            <p className="lead">
              Your first three sessions each use a different way to study. A short check after each one shows which works best for you.
            </p>
            <p className="note">Attune split your notes into {plural(chunks, 'short part')}.</p>
            <div className="acts start">
              <Button
                variant="big"
                onClick={() => start.mutate({ subjectId: subject.id, subjectName: subject.name })}
                disabled={start.isPending}
              >
                Start first session
              </Button>
              <ButtonLink variant="quiet" to="/">
                Not now
              </ButtonLink>
              <Button variant="quiet" onClick={again}>
                Add another subject
              </Button>
            </div>
            {start.isError && <ErrorBox error={start.error} />}
          </div>
        )}
      </div>
    </PageShell>
  )
}

// Each step is new to a screen reader too, so its heading takes the focus (not on the first page load).
function Title({ children }: { children: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    h.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [])
  return (
    <h1 ref={h} tabIndex={-1}>
      {children}
    </h1>
  )
}
