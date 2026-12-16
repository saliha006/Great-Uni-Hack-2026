# ADR-004: Static SPA on Vercel with an in-browser mock; voice through a backend-minted signed URL

- **Status:** accepted
- **Date:** 2026-12-16 (recorded during onboarding)
- **Advisor review:** Approve with changes (2026-12-16)

## Context
Recorded during onboarding. The frontend is a Vite + React SPA built by Vercel (`vercel.json`). When `VITE_API_URL` is empty or the user is in the `/demo` workspace, `frontend/src/api/client.ts` routes every call to an in-browser mock (`api/mock.ts`), so the public demo works without the backend. Voice uses ElevenLabs Agents: the browser fetches `GET /api/voice/signed-url`, the backend calls ElevenLabs with its server key, and the browser connects with the short-lived URL (`components/session/Feynman.tsx`), falling back to typed mode on any failure.

## Decision
Ship the frontend as a static site with a built-in mock for the public demo, keep the backend local, and never expose provider keys to the browser.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| Static SPA + mock, local backend (chosen) | Public demo with no server cost or keys; judges can click through | Mock can drift from the real API; real features need a local backend |
| Deploy the backend too | Full app online | Needs auth, a database and spend controls first (ADR-001) |
| Browser calls ElevenLabs with an API key | Simpler | Leaks the key; rejected |

## Consequences
- Easy: zero-cost public demo; contract check (`contract-check.ts`) catches type drift at build time.
- Hard: the mock must be kept in step with the backend by hand; a hosted build without `VITE_API_URL` silently runs on the mock.
- Follow-up: the signed-URL endpoint is the one place server spend can be triggered from the browser. `RL_VOICE` is unlimited unless set (`backend/app/limits.py:3`), so it needs a default limit wherever the backend is reachable.

## Advisor notes
Approve with changes. State that `RL_VOICE` (and every other limit) is unlimited unless set (`backend/app/limits.py:3`), so the signed-URL endpoint has no cap by default.
