// Feynman: teach Sam, a curious student, as a chat. Every message is graded with all the ones before it, so Sam can say
// what has landed. With the backend and ElevenLabs you can also talk; both ways end in the same transcript.
import { Check, Microphone } from '@phosphor-icons/react'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, usingMock } from '../../api/client'
import type { EventType, FeynmanResult, FeynmanTurn, Item, SessionEvent, SignedUrl } from '../../api/types'
import { plural } from '../../lib/method'
import { SessionBar } from '../SessionBar'
import { ErrorBox, Spinner } from '../ui'

// The ElevenLabs SDK is most of the bundle; load it only when someone chooses to talk.
const VoiceChat = lazy(() => import('./VoiceChat').then((m) => ({ default: m.VoiceChat })))

const MAX_LATENCY_MS = 3_600_000
// Sam asks and never explains, so the gaps stay yours to find.
const ASK = ['What else should I know about it?', 'Why does it work that way?', 'Can you give me an example?', 'What can go wrong with it?']
const LOST = "I didn't get a new part from that. Can you say it another way, or tell me something else about it?"

type Emit = (type: EventType, extra?: Partial<SessionEvent>) => void
interface Said {
  who: 'you' | 'sam'
  text: string
  got?: string[]
  missing?: string[]
}

export function TeachStep({
  sessionId,
  subjectName,
  item,
  emit,
  onDone,
  onRight,
}: {
  sessionId: number
  subjectName: string
  item: Item
  emit: Emit
  onDone: () => void
  onRight: () => void
}) {
  const [turns, setTurns] = useState<FeynmanTurn[]>([])
  const [chat, setChat] = useState<Said[]>([{ who: 'sam', text: `Hi, I'm Sam. I've never studied this. Can you explain it to me?` }])
  const [result, setResult] = useState<FeynmanResult | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<{ error: unknown; retry: () => void } | null>(null)
  const [voice, setVoice] = useState<SignedUrl | null>(null)
  const [talkFrom, setTalkFrom] = useState<number | null>(null) // the first spoken turn, while talking
  const [openedAt] = useState(() => performance.now())
  const end = useRef<HTMLSpanElement>(null)

  // The signed URL is fetched as the screen opens (it lasts for minutes), so one tap can start the microphone and the
  // conversation together. Without voice (502 voice_unavailable) the button simply isn't there.
  useEffect(() => {
    if (usingMock) return
    let live = true
    api
      .signedUrl(sessionId)
      .then((r) => {
        if (live && r.signed_url) setVoice(r)
      })
      .catch(() => {
        /* typing always works */
      })
    return () => {
      live = false
    }
  }, [sessionId])
  const long = chat.length > 1
  useLayoutEffect(() => {
    if (long) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [chat.length, busy, long])

  const add = (role: FeynmanTurn['role'], said: string): FeynmanTurn => {
    const turn: FeynmanTurn = { role, text: said, ts: new Date().toISOString() }
    setTurns((all) => [...all, turn])
    emit('VOICE_TURN', { ts: turn.ts, payload: { role, chars: said.length } })
    return turn
  }

  const grade = async (all: FeynmanTurn[]) => {
    setBusy(true)
    setFailed(null)
    try {
      const r = await api.feynmanTranscript(sessionId, {
        turns: all,
        latency_ms: Math.min(MAX_LATENCY_MS, Math.round(performance.now() - openedAt)),
      })
      const got = r.covered.filter((c) => !result?.covered.includes(c))
      const reply = !r.gaps.length
        ? 'I get it now. Thank you!'
        : got.length
          ? ASK[chat.filter((m) => m.who === 'sam').length % ASK.length]
          : LOST
      setResult(r)
      setChat((c) => [...c, { who: 'sam', text: reply, got }])
      add('agent', reply)
      if (got.length) onRight()
    } catch (error) {
      setFailed({ error, retry: () => void grade(all) })
    } finally {
      setBusy(false)
    }
  }
  const send = () => {
    const said = text.trim()
    if (!said || busy) return
    setChat((c) => [...c, { who: 'you', text: said }])
    setText('')
    void grade([...turns, add('user', said)])
  }
  const stopTalking = () => {
    const spoken = turns.slice(talkFrom ?? turns.length)
    setTalkFrom(null)
    if (!spoken.some((t) => t.role === 'user')) return
    setChat((c) => [...c, ...spoken.map((t): Said => ({ who: t.role === 'user' ? 'you' : 'sam', text: t.text }))])
    void grade(turns)
  }

  const points = result ? result.covered.length + result.gaps.length : 0
  const all = result !== null && !result.gaps.length
  const told = chat.some((m) => m.missing)

  if (talkFrom !== null && voice) {
    return (
      <>
        <div className="middle talk">
          <h1>Talk to Sam</h1>
          <p className="lead">Explain it out loud. Audio goes to ElevenLabs only while you talk.</p>
          <Suspense fallback={<Spinner label="Getting the microphone ready" />}>
            <VoiceChat voice={voice} onTurn={(t) => add(t.role, t.text)} />
          </Suspense>
        </div>
        <SessionBar button={{ text: "I'm done talking", press: stopTalking }} quiet={[{ text: 'Type instead', press: stopTalking }]} />
      </>
    )
  }

  return (
    <>
      <div className="middle">
        <div className="chat">
          <div className="intro">
            <h1 tabIndex={-1}>Teach {subjectName} to Sam</h1>
            <p className="lead">{item.prompt}</p>
          </div>
          {points > 0 && (
            <ol className="marks" aria-label={`Sam understands ${result!.covered.length} of ${plural(points, 'point')}`}>
              {Array.from({ length: points }, (_, i) => (
                <li key={i} data-on={i < result!.covered.length || undefined}>
                  <i>{i < result!.covered.length && <Check size={18} weight="bold" aria-hidden="true" />}</i>
                </li>
              ))}
              <li className="count-of">
                {result!.covered.length} of {plural(points, 'point')}
              </li>
            </ol>
          )}
          <ul className="msgs" aria-live="polite">
            {chat.map((m, i) => (
              <li key={i} className={m.who} data-new={(i > 0 && i === chat.length - 1) || undefined}>
                <b>{m.who === 'you' ? 'You' : 'Sam'}</b>
                {!!m.got?.length && (
                  <div>
                    <p>So this is what I got:</p>
                    <ul>
                      {m.got.map((g) => (
                        <li key={g}>
                          <Check size={20} weight="bold" aria-hidden="true" />
                          {g}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {m.missing && (
                  <div>
                    <p>These parts are still missing:</p>
                    <ul>
                      {m.missing.map((g) => (
                        <li key={g}>
                          <span aria-hidden="true">?</span>
                          {g}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p>{m.text}</p>
              </li>
            ))}
            {busy && (
              <li className="sam">
                <b>Sam</b>
                <p>Thinking about it</p>
              </li>
            )}
          </ul>
          {failed && <ErrorBox error={failed.error} onRetry={failed.retry} />}
          <span ref={end} className="end" />
        </div>
      </div>
      <SessionBar
        button={all ? { text: 'Continue', press: onDone } : { text: 'Send', press: send, off: !text.trim() || busy }}
        feedback={
          all
            ? {
                tone: 'right',
                title: points === 1 ? 'Sam understands it' : `Sam understands all ${points} points`,
                text: <p>Next is a quick check with 5 questions.</p>,
              }
            : null
        }
        compose={
          !all && <Composer value={text} onChange={setText} onTalk={voice ? () => setTalkFrom(turns.length) : undefined} busy={busy} />
        }
        quiet={
          all
            ? []
            : [
                result &&
                  !told && {
                    text: "Show me what's missing",
                    press: () =>
                      setChat((c) => [
                        ...c,
                        { who: 'sam', text: 'Pick one and tell me about it in your own words.', missing: result.gaps },
                      ]),
                    off: busy,
                  },
                { text: 'Go to quick check', press: onDone, off: busy },
              ]
        }
      />
    </>
  )
}

function Composer({
  value,
  onChange,
  onTalk,
  busy,
}: {
  value: string
  onChange: (text: string) => void
  onTalk?: () => void
  busy: boolean
}) {
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!busy && matchMedia('(pointer: fine)').matches) box.current?.focus({ preventScroll: true })
  }, [busy])
  useLayoutEffect(() => {
    const e = box.current!
    e.style.height = 'auto'
    e.style.height = `${Math.min(e.scrollHeight + 4, innerHeight * 0.3)}px`
  }, [value])
  return (
    <div className="composer">
      <label>
        <span className="sr-only">Your message to Sam</span>
        <textarea ref={box} rows={1} value={value} placeholder="Explain it to Sam" onChange={(e) => onChange(e.target.value)} />
      </label>
      {onTalk && (
        <button type="button" className="tool" onClick={onTalk} disabled={busy}>
          <Microphone size={26} aria-hidden="true" />
          <span>Talk</span>
        </button>
      )}
    </div>
  )
}
