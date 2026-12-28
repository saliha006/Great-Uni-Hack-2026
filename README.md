<div align="center">

# Attune

**Attune finds which study method works for you and notices when it stops working.**

*Attention-aware · evidence-based · built in a day at Great Uni Hack 2026*

![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-local-003B57?logo=sqlite&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-grading%20%26%20narration-412991?logo=openai&logoColor=white)
![ElevenLabs](https://img.shields.io/badge/ElevenLabs-voice%20agent-000000)
[![CI](https://github.com/saliha006/Great-Uni-Hack-2026/actions/workflows/ci.yml/badge.svg)](https://github.com/saliha006/Great-Uni-Hack-2026/actions/workflows/ci.yml)

[Features](#features) · [Why it's different](#why-its-different) · [Quick start](#quick-start) ·
[Demo](https://great-uni-hack-2026.vercel.app/demo) · [How it works](#how-it-works) · [Limits](#honest-limits) · [Team](#team)

</div>

---

## What is Attune

Most study apps provide one method and a timer. Attune **tests several methods on your notes, measures learning per
minute, and adapts each session to your attention.** When progress stops improving, an agent identifies the cause
(fatigue, absence, or an ineffective method) and runs a small experiment to address it.

## Features

| Feature | What it does |
|---|---|
| **Method sampler** | Tries Active Recall, Practice Test and Feynman on similar chunks of your notes and scores each on the same 5-question probe |
| **Adaptive plan** | Picks your next method with Thompson sampling over learning-science priors (Dunlosky et al., 2013); 15% of sessions try other methods |
| **Attention-aware sessions** | Compares answer timing with *your own* baseline, then offers an easier question, a format switch, a break or a wrap-up |
| **Feynman voice mode** | You explain the topic to "Sam", a curious AI student (ElevenLabs); it scores the key points you covered |
| **Reflection agent** | Distinguishes a plateau from fatigue, low engagement or mastery; rules choose the action, the LLM explains it |
| **Self-testing plans** | On a plateau it runs a 7-day trial of the second-ranked method and keeps it only if scores rise by at least 0.05 |
| **Readiness + insights** | Method comparison with uncertainty ranges, scores over time, and a readiness estimate with a confidence label |
| **Support profiles** | Opt-in shorter fixed blocks, reading support and a reading-friendly display, chosen by need and never by diagnosis |

## The interface

- **Today** has one thing to do: a method, a glass timer you turn to set the minutes, and Start.
- **A session** shows one question at a time with one big button. The same timer empties at the top; press it to pause.
- **Progress** has a glass reader you slide along your sessions, and says what Attune changed and why.
- **Settings**, on every page: three text sizes, wider spacing, three page tints (Sea, Sand, Night) and no motion. The
  typeface is Atkinson Hyperlegible Next, and a method is always a shape as well as a colour.

The glass is drawn with WebGL 2 (`frontend/src/glass/`), with a plain canvas version for browsers without it.

## Why it's different

| Aspect | Typical study app | Attune |
|---|---|---|
| **Method** | One built in (flashcards, or a Pomodoro timer) | Tests three on *your* material and keeps the one that works |
| **Evidence** | Streaks and time spent | The same 5-question probe after every session, so methods are compared fairly |
| **Focus** | Fixed 25-minute timer | Learns session length and breaks from when your attention declines |
| **When progress stops** | More reminders | Identifies the cause (tired, away, plateau, mastered) and acts on it |
| **Method changes** | Manual | Runs a small experiment and adopts the new method only if scores improve |
| **AI** | Generates content | Grades and explains; every decision comes from transparent rules |

## Quick start

### Browser-only demo

Install [Node.js](https://nodejs.org/) 22.22 or later in the 22.x series, or Node.js 24 or newer. The browser demo uses a built-in mock API and needs no provider credentials.

```bash
git clone https://github.com/saliha006/Great-Uni-Hack-2026.git
cd Great-Uni-Hack-2026/frontend
npm ci
npm run dev
```

Open [Attune at 127.0.0.1:5173](http://127.0.0.1:5173).

### Full local app

Install Python 3.11 and [uv](https://docs.astral.sh/uv/) alongside Node.js. From the repository root, start the API with
fixture AI responses and the local SQLite database. Feynman uses the typed explanation flow without ElevenLabs credentials.

```bash
cd backend
uv venv --python 3.11
uv pip install -r requirements.txt
LLM_MODE=fixtures .venv/bin/python -m uvicorn app.main:app --port 8000
```

In a second terminal, from the repository root, connect the frontend to the API.

```bash
cd frontend
npm ci
VITE_API_URL=http://localhost:8000 npm run dev
```

Open [Attune](http://127.0.0.1:5173) and see the [interactive API docs](http://localhost:8000/docs). On Windows, use
`.venv/Scripts/python.exe` and set the environment variables in your shell before running each command.

For live AI or voice, copy the root `.env.example` to `.env`, add the relevant provider credentials and run the same
Uvicorn command with `--env-file ../.env` in place of the `LLM_MODE=fixtures` prefix.

| Setting | Values | Use |
|---|---|---|
| `API_MODE` | `real` (default) · `fixtures` | `fixtures` serves canned API responses for frontend work |
| `LLM_MODE` | `cache` (default) · `live` · `fixtures` | `cache` calls OpenAI only on a cache miss. `fixtures` runs the full backend with deterministic AI responses |
| `DATABASE_URL` | default `sqlite:///./attune.db` | Point at another database without code changes |

Run `LLM_MODE=fixtures .venv/bin/python -m pytest -q` in `backend/`. Run `npm test` and `npm run build` in `frontend/`.

### Presenter controls

The ordinary browser demo and the full local app both start with presenter tools off. Set
`VITE_PRESENTER_TOOLS=true` in the frontend environment and restart Vite or rebuild to enable the
`/dev` page and demo controls. To use presenter tools with a backend, start it in development mode
(`ATTUNE_ENV=dev`) so it serves the demo endpoints. Keep the frontend switch off for ordinary use.
The guided demo at `/demo` uses browser fixtures and disables presenter tools in every configuration.

Browser mode supports core study sessions with text notes and typed Feynman explanations. PDF upload,
Ask your notes and generated quizzes, flashcards and practice papers need the backend. Feynman voice also
needs ElevenLabs credentials.

<details>
<summary>Mode verification matrix</summary>

| Frontend `VITE_API_URL` | `VITE_PRESENTER_TOOLS` | Ordinary flow | Presenter controls |
|---|---|---|---|
| Empty | Off | Create a subject and start a session with text notes. `/tools` explains the backend requirement. | Direct navigation to `/dev` shows Page not found. |
| Local API URL | Off | Create a subject and start a session. The notes form accepts PDFs and `/tools` offers generated sets. | Direct navigation to `/dev` shows Page not found. |
| Empty | On | The same browser-only study capabilities apply. | `/dev` manages browser demo data. |
| Local API URL | On | The same backend study capabilities apply. | `/dev` manages backend demo data when `ATTUNE_ENV=dev`. |
| Either | Either | `/demo` uses browser fixtures. | `/demo/dev` shows Page not found. |

</details>

## Demo in two minutes

[Open the Ada browser demo](https://great-uni-hack-2026.vercel.app/demo). Choose **Load Ada**, compare Active Recall,
Practice Test and Feynman on the Progress page, then move on 7 days twice to see the plateau reflection and the recorded
outcome of her seven-day Feynman trial. The trial result shows a gain of 9.4 percentage points in the seeded history.

![Ada’s seeded Progress page: every session as a glass piece on a chart, and why Attune kept Feynman](assets/demo/ada-insights.png)

[Watch the walkthrough (WebM)](assets/demo/ada-walkthrough.webm)

The browser demo runs in an isolated tab without sign-in, a provider account, or your own notes. Practice Test and
typed Feynman are interactive. The live backend supplies note-grounded tutor chat, generated study tools and voice.
**Leave demo** or **Finish** returns you to your study workspace.

To try the backend walkthrough, start a separate backend with `DATABASE_URL` set to a new SQLite file that
contains no study data. All history generated below is **seeded demo data** for a simulated student, Ada.

1. `POST /api/dev/seed`: loads Ada's calibration and fatigue weeks.
2. `POST /api/dev/advance-days {"days": 7}`: the weekly reflection runs. Ada was tired in week 2, so her sessions were
   shortened and the method kept; in week 3 she plateaued on Practice Test, so Attune starts a 7-day Feynman trial.
3. `POST /api/dev/advance-days {"days": 7}` again: the trial finishes with higher scores than Practice Test, and Attune keeps Feynman.
4. `python scripts/attention_burst.py`: steady answers, then an erratic burst, and Attune suggests a break.

From `backend/`, run `.venv/bin/python ../scripts/export_ada_demo.py` to refresh the browser demo from the backend scenario.

## How it works

```mermaid
flowchart LR
    A[Your notes] --> B[Try 3 methods]
    B --> C[Same 5-question probe]
    C --> D[Method fit]
    D --> E[Next session]
    E -- answer timing --> F[Attention engine]
    F -- easier · break · wrap up --> E
    E --> C
    C --> G[Weekly reflection]
    G -- plateau: 7-day trial of second-ranked method --> D
```

<details>
<summary><b>How it scores you</b></summary>

- Every session ends with the same 5-question probe (3 multiple choice, 2 short answer) on that session's material.
  This gives methods a common scoring basis.
- Attune marks multiple-choice answers exactly. An LLM marks short answers 0 / ½ / 1 against a model answer, with a
  word-overlap fallback. Feynman scores measure the share of the passage's key points you covered.
- Method fit is a Bayesian average of those scores, time spent and how the session felt, shown with a preliminary
  range until there is enough data.

</details>

<details>
<summary><b>Hosting: frontend on Vercel, backend on your laptop</b></summary>

The backend keeps its data in SQLite and some demo state in memory, so it is not serverless-ready; it runs locally.
`vercel.json` deploys only the frontend.
- **Public link, no backend:** leave `VITE_API_URL` unset in Vercel. The app runs on its built-in demo data.
- **Presenting with the real backend:** set `VITE_API_URL=http://localhost:8000` in Vercel and redeploy, put the Vercel
  URL in `CORS_ORIGINS` in your local `.env`, start the backend, and open the Vercel link **on the same laptop**.
  Chrome may ask to allow local network access; allow it. Other people's browsers can't reach your laptop.

</details>

<details>
<summary><b>Security settings</b></summary>

All optional; with none set the API behaves exactly as above. See `.env.example`.
- `ATTUNE_ENV=prod` removes `/api/dev/*` and the public schema; `DEV_TOKEN` makes dev routes require `X-Dev-Token`.
- `ALLOWED_HOSTS` turns on Host-header checking. uvicorn binds to 127.0.0.1 by default; keep it that way locally.
- `RL_<SCOPE>=count/seconds` sets a rate limit or quota per IP and per user (e.g. `RL_VOICE=20/86400`); unset = unlimited.
- Bodies over 1 MB are rejected, text fields have generous size caps, every response carries `nosniff`/`no-store`
  headers, and API keys are scrubbed from log lines. Keys live only in `.env`, which nothing serves over HTTP.
- An LLM only gets credit for a Feynman key point when its quote really appears in the student's words.

</details>

<details>
<summary><b>How attention is measured</b></summary>

- Each answer's time is divided by the time the question should take, then compared over the last 8 answers with your
  own baseline, learned over your first sessions.
- It ignores one slow answer. Repeated slow or erratic answers, tab switches or idle gaps indicate inattention.
- The state changes only after two consecutive readings agree, which prevents rapid state changes.

</details>

## Architecture

```
Browser (React)  ──REST──>  FastAPI backend  ──>  Engine (pure Python)  ──>  SQLite
      │                     API, DB, LLM, voice      method fit · attention ·
      └──── voice (signed URL) ────> ElevenLabs        diagnosis · reflection · readiness
```

| Layer | Path | Status |
|---|---|---|
| Frontend (React + Vite) | `frontend/` | onboarding, today, session, progress, questions, tools and demo pages |
| Backend API (FastAPI + SQLModel) | `backend/app/` | all endpoints live (`/openapi.json`) |
| Engine (pure functions, no I/O) | `backend/engine/` | method fit, attention, diagnosis, reflection, readiness, demo personas |
| Data | SQLite | local; seeded rows are flagged and labelled |

<details>
<summary><b>Project structure</b></summary>

```
backend/
  app/          FastAPI routes, session flow, database, LLM service, ingestion
  engine/       methodfit · attention · diagnose · agent · predict · simulate · priors · readability
  tests/        app + engine tests (200+)
scripts/        attention_burst.py (live demo helper)
progress.md     team progress log
```

</details>

## Honest limits

- The multi-week history in the demo is **seeded** ("Demo data" in the UI); it is not a real student's data.
- The probe format matches the testing methods. Sample sizes per method are very small, so rankings are preliminary.
- Probe scores measure knowledge immediately after a session, not long-term retention. A delayed probe is designed
  but not shipped. The readiness estimate has not been checked against real exam results.
- LLM marking differs from a teacher's marking. The browser supplies the Feynman transcript; Attune trusts it as sent.
- Attention readings come from answer timing and tab focus compared with your own baseline. They are not a diagnosis:
  Attune does not detect, diagnose or treat ADHD or any condition.
- Thresholds are starting values tuned on simulated students, not research-derived.
- Privacy: pasted material is sent to OpenAI for grading and question generation; voice goes to ElevenLabs; attention
  events stay in the local database.

## Team

| Who | Built |
|---|---|
| **Saliha** ([@saliha006](https://github.com/saliha006)) | Backend API, LLM + voice services, demo flow |
| **Maxym** | Frontend + voice UI |
| **Yehor** ([@yehorm14](https://github.com/yehorm14)) | AI/ML engine, data layer, reflection agent |

<div align="center"><sub>Built at Great Uni Hack 2026 · Attune is a study aid, not a medical tool.</sub></div>
