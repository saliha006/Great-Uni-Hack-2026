# Architecture

_Last updated: 2026-12-16 (commit 47f34c4)_

## Overview
Attune is a study app that tests several study methods (Active Recall, Practice Test, Feynman) on a student's own notes, scores each on the same 5-question probe, and keeps the one that works. During a session it compares answer timing against the student's own baseline and offers easier items, a format switch or a break. A reflection agent tells a plateau apart from fatigue, low engagement or mastery and runs a 7-day method trial. Built in one day at Great Uni Hack 2026 for a single demo user on a laptop.

```mermaid
flowchart LR
  subgraph Browser
    UI[React SPA<br/>frontend/src]
    Mock[In-browser mock API<br/>api/mock.ts]
    Tel[useTelemetry hook]
  end
  subgraph Laptop backend
    API[FastAPI app<br/>backend/app/main.py + flow.py]
    Tutor[tutor.py / guard.py]
    LLM[llm.py<br/>modes: live / cache / fixtures]
    Ingest[ingest.py<br/>pypdf]
    DB[(SQLite<br/>attune.db)]
  end
  Engine[engine/<br/>pure Python]
  OpenAI[(OpenAI)]
  EL[(ElevenLabs Agents)]

  UI -- "REST /api (VITE_API_URL)" --> API
  UI -. "/demo or no VITE_API_URL" .-> Mock
  Tel -- "POST /sessions/:id/events" --> API
  API --> Engine
  API --> Tutor --> Engine
  API --> Ingest
  API --> DB
  API -- "grading, question bank" --> LLM
  Engine -- "LLM protocol (injected)" --> LLM
  Tutor --> LLM
  LLM --> OpenAI
  API -- "mint signed URL" --> EL
  UI -- "voice session (signed URL)" --> EL
```

## Tech stack
| Layer | Technology | Version | Notes |
|---|---|---|---|
| Frontend | React, React Router, TanStack Query, Recharts | 19.3.1, 7.18.5, 5.107.1, 3.10.1 | Vite 8.3.6, TypeScript 5.9.3 strict, Tailwind 4.3.5 |
| Voice | @elevenlabs/react | 1.21.1 | Signed URL minted by the backend |
| Backend | FastAPI, uvicorn, SQLModel, pydantic | 0.115.6, 0.32.1, 0.0.22, 2.10.3 | Python 3.11 (CI and `datetime.UTC` need it) |
| LLM | openai SDK | 3.46.0 | Only caller is `backend/app/llm.py` |
| PDF | pypdf | 5.1.0 | `backend/app/ingest.py` |
| Engine | stdlib + pydantic | n/a | No network, DB or framework imports (checked) |
| Database | SQLite | n/a | `sqlite:///./attune.db` unless `DATABASE_URL` is set |
| CI | GitHub Actions | n/a | `.github/workflows/ci.yml`: backend pytest, frontend test + build |
| Hosting | Vercel (frontend only) | n/a | `vercel.json` builds `frontend/dist`; backend runs locally |

## Modules
| Module / path | Responsibility | Depends on | Tests |
|---|---|---|---|
| `backend/app/main.py` | App factory, middleware (body cap, security headers, CORS, private-network preflight), route wiring, log redaction. TrustedHost (`ALLOWED_HOSTS`) and the dev-token check (`DEV_TOKEN`) are opt-in: off unless set | flow, tutor, fixtures, limits | `tests/app/test_main.py`, `test_security.py` |
| `backend/app/flow.py` | Core study flow: subjects, material, sessions, answers, events, probe, reflections, voice signed URL, seed/reset/advance-days | engine, db, llm, ingest | `tests/app/test_flow.py` |
| `backend/app/tutor.py` | Grounded Q&A, quizzes, study sets; quotes verified against notes | engine.guard, llm, db | `test_tutor.py` |
| `backend/app/guard.py`, `guard_db.py` | Hint ladder, answer guard, attempt log, session-state tables | engine.guard, engine.adapt, llm | `test_hint_ladder.py` |
| `backend/app/llm.py` | OpenAI wrapper: modes, disk cache, retry, per-process live-call cap, usage sink | openai | `test_llm.py` |
| `backend/app/ingest.py` | PDF text extraction and chunking (max 200 chunks) | pypdf | `test_ingest.py` |
| `backend/app/db.py` | SQLModel tables and engine | sqlmodel | `test_db.py` |
| `backend/app/limits.py` | In-process rate limiter, `RL_<SCOPE>` env | fastapi | `test_security.py` |
| `backend/app/schemas.py`, `fixtures.py` | Request/response models with size caps; canned data for `API_MODE=fixtures` | pydantic | indirect / `test_stub_api.py` |
| `backend/engine/types.py` | Shared models and the `LLM` protocol (engine/app seam) | pydantic | all engine tests |
| `backend/engine/attention.py` | Trimmed-CV latency attention state, hysteresis, interventions | types | `test_attention.py` |
| `backend/engine/methodfit.py`, `priors.py` | Beta/Thompson method choice over Dunlosky priors, reward | types | `test_methodfit.py` |
| `backend/engine/diagnose.py`, `agent.py` | Rule-based diagnosis, action choice, template or LLM narration | types | `test_diagnose.py`, `test_agent.py` |
| `backend/engine/predict.py` | Readiness estimate (7-day half-life) | types | `test_predict.py` |
| `backend/engine/guard.py`, `adapt.py` | Attempt vs answer-seeking, hint leak check, difficulty easing | types | engine tests |
| `backend/engine/personas.py`, `simulate.py` | Seeded demo personas (used by the app) and simulated histories (tests only) | types | `test_simulate.py` |
| `backend/engine/readability.py` | Flesch-Kincaid grade; no app caller yet | none | `test_readability.py` |
| `frontend/src/api/` | Typed client, mock switch, OpenAPI contract check | schema.d.ts | `tests/workspace.test.mjs` |
| `frontend/src/pages/`, `components/` | Dashboard, Study home, Onboarding, Session, Insights, Questions, Tools, Dev | api, hooks, lib | none |
| `frontend/src/hooks/useTelemetry.ts` | Batches interaction timing events every 5 s | api | none |
| `frontend/src/lib/` | localStorage store, demo/study workspace split | none | `tests/workspace.test.mjs` |
| `scripts/` | `attention_burst.py` (demo beat), `export_ada_demo.py` | backend | none |

## Data flow
1. **Add material:** Onboarding sends a PDF as base64 JSON to `POST /api/subjects/{id}/material`; `ingest.py` extracts text with pypdf and stores up to 200 chunks.
2. **Study session:** `POST /api/sessions` picks a method with `engine.methodfit` (Thompson sampling, 15% exploration). The client pulls items with `GET /sessions/{id}/next-item`, posts answers, and `useTelemetry` posts timing events. `engine.attention` turns latency and idle data into FOCUSED / DRIFTING / LAPSED and an intervention. `POST /finish` and `/probe` record the 5-question probe and update method stats.
3. **Reflection:** `POST /api/agent/reflect` (or `/api/dev/advance-days` in the demo) runs `engine.diagnose` rules, then `engine.agent` picks an action. The LLM only writes the explanation, and `engine/agent.py` falls back to a template on any exception. Other LLM callers (`tutor.py`, `app/guard.py`, grading and question generation in `flow.py`) fall back only on `LLMError`. A plateau starts a 7-day trial of the runner-up method.
4. **Voice (Feynman):** the browser asks `GET /api/voice/signed-url`; the backend calls ElevenLabs with the server key and returns a short-lived URL; the browser talks to ElevenLabs directly and posts the transcript to `/feynman-transcript`.

## Data model
SQLite via SQLModel (`backend/app/db.py`): users, subjects, materials, chunks, sessions, items, responses, events, method_stats, attention_baselines, plans, reflections, llm_usage. `guard_db.py` keeps attempts and session_state in a separate registry with no foreign keys. Every row belongs to the hard-coded `DEMO_USER` (`flow.py`). Seeded rows carry `is_seeded`. Some attention state also lives in process memory (`flow.py` module globals, see issue #20).

## External services and config
| Service | Used for | Config (env var names only) |
|---|---|---|
| OpenAI | Grading, narration, quizzes, study sets | `OPENAI_API_KEY`, `OPENAI_MODEL_FAST`, `OPENAI_MODEL_SMART`, `OPENAI_REASONING_EFFORT`, `LLM_MODE`, `LLM_CACHE_DIR`, `LLM_FAIL_CLOSED`. `LLM_MAX_CALLS_PER_SESSION` is in `.env.example` but no code reads it; the cap is hard-coded (`MAX_LIVE_CALLS = 60`, `llm.py:22`) |
| ElevenLabs Agents | Feynman voice tutor | `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID` |
| Firecrawl | Listed in `.env.example`; no code uses it yet | `FIRECRAWL_API_KEY` |
| Backend runtime | Mode, env, security switches (all rate limits, including `RL_VOICE`, are off unless set) | `API_MODE`, `ATTUNE_ENV`, `DEV_TOKEN`, `DATABASE_URL`, `CORS_ORIGINS`, `ALLOWED_HOSTS`, `RL_GLOBAL`, `RL_VOICE`, `RL_<SCOPE>` |
| Frontend build | API base URL, presenter tools | `VITE_API_URL`, `VITE_PRESENTER_TOOLS` |

## Running and deploying
- Backend: `cd backend && uv venv --python 3.11 .venv && uv pip install --python .venv/bin/python -r requirements.txt`, then `.venv/bin/uvicorn app.main:app --port 8000 --env-file ../.env`. `API_MODE=fixtures` serves canned data; `LLM_MODE=fixtures` avoids OpenAI calls.
- Frontend: `cd frontend && npm ci && npm run dev` (port 5173). With no `VITE_API_URL` it runs on the in-browser mock.
- Deploy: Vercel builds only the frontend (root `vercel.json`). The public `/demo` runs entirely on the mock. The backend is not deployed by anything in the repo.

## Known limits
- Single user, no authentication; identity is the hard-coded demo user.
- Rate limiter, live-call cap and some attention state are per process; they reset on restart and break with more than one worker.
- SQLite file in the working directory; app startup creates tables wherever the process runs (tests included unless `DATABASE_URL` is set).
- Thresholds marked TUNE in the engine are reasoned guesses, not validated values. Readiness is not validated against real grades.
- Frontend has one test; the build emits a chunk over 500 kB.
