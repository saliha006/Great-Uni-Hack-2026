import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { Method } from '../api/types'
import { setLocal } from './local'

// Today → Start → first item in one tap (brief M1 acceptance).
export function useStartSession() {
  const navigate = useNavigate()
  return useMutation({
    mutationFn: (v: { subjectId: number; subjectName: string; method?: Method; minutes?: number }) =>
      api.createSession({ subject_id: v.subjectId, method: v.method, planned_minutes: v.minutes }).then((session) => ({ session, subjectName: v.subjectName })),
    onSuccess: ({ session, subjectName }) => {
      setLocal({ resume: { session, subjectName, itemsDone: 0, savedAt: new Date().toISOString() } })
      navigate(`/session/${session.id}`)
    },
  })
}
