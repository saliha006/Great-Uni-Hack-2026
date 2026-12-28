// Talking to Sam through ElevenLabs. Loaded only when someone presses Talk.
import { ConversationProvider, useConversation } from '@elevenlabs/react'
import { useEffect, useRef, useState } from 'react'
import type { FeynmanTurn, SignedUrl } from '../../api/types'
import { VoiceOrb, type OrbState } from '../VoiceOrb'

type Turn = Pick<FeynmanTurn, 'role' | 'text'>

export function VoiceChat(props: { voice: SignedUrl; onTurn: (turn: Turn) => void }) {
  return (
    <ConversationProvider>
      <Voice {...props} />
    </ConversationProvider>
  )
}

function Voice({ voice, onTurn }: { voice: SignedUrl; onTurn: (turn: Turn) => void }) {
  const [failed, setFailed] = useState<string | null>(null)
  const [last, setLast] = useState<Turn | null>(null)
  const conv = useConversation({
    onMessage: (m) => {
      const turn: Turn = { role: m.role === 'user' ? 'user' : 'agent', text: m.message }
      setLast(turn)
      onTurn(turn)
    },
    onError: (msg) => setFailed(typeof msg === 'string' ? msg : 'The voice connection dropped.'),
  })
  const live = conv.status === 'connected'
  const toggle = async () => {
    if (live) {
      await conv.endSession()
      return
    }
    setFailed(null)
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      setFailed('The browser blocked the microphone. Allow it, or type instead.')
      return
    }
    try {
      await conv.startSession({
        signedUrl: voice.signed_url,
        dynamicVariables: { topic: voice.context.topic, key_points: voice.context.key_points.join('; ') },
      })
    } catch {
      setFailed("Couldn't reach Sam. Try again, or type instead.")
    }
  }
  const stop = useRef(conv.endSession)
  stop.current = conv.endSession
  useEffect(
    () => () => {
      void stop.current()
    },
    [],
  )

  const state: OrbState = conv.status === 'connecting' ? 'connecting' : live ? (conv.isSpeaking ? 'speaking' : 'listening') : 'idle'
  const level = () => (conv.isSpeaking ? conv.getOutputVolume() : conv.getInputVolume())
  return (
    <>
      <VoiceOrb state={state} level={live ? level : undefined} onClick={() => void toggle()} />
      {failed && (
        <p className="notice" role="alert">
          {failed}
        </p>
      )}
      {last && (
        <p className="heard" aria-live="polite">
          <b>{last.role === 'user' ? 'You' : 'Sam'}: </b>
          {last.text}
        </p>
      )}
    </>
  )
}
