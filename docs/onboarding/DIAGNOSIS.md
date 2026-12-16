# Diagnosis: Attune

_Date: 2026-12-16. Commit: 47f34c4. Reviewed by the senior advisor: yes (2026-12-16, approve with changes)._

## Summary
Attune is in good shape for a one-day hackathon project. It has a clean split between a pure, well-tested engine and a FastAPI app, 314 passing backend tests, CI on every PR, and an honest README. Its biggest risk is the local backend's defaults. It assumes nobody but the presenter can reach it, and a full security scan found verified ways around that. Details are shared privately with the owner (see Security below). The next most valuable step is to harden those defaults, then fix the local developer setup so a fresh clone installs on the first try.

## Scorecard
| Area | Rating | One-line reason |
|---|---|---|
| Runs locally from the README | ok | Works on Python 3.11 with `uv`; the default `python3` on macOS (3.9) cannot install the pins and nothing says 3.11 is required |
| Tests and coverage | ok | 179 engine + 135 app tests pass in under 6 s; frontend has 1 test; no coverage measured |
| Code structure | good | Pure engine behind an injected `LLM` protocol; clear module split; typed Pydantic models throughout |
| Error handling | ok | Template fallbacks for LLM text, but several provider error types escape as 500s, and the telemetry retry can jam (see Medium) |
| Security | weak | 7 verified findings (3 medium, 4 low), all in the local backend's default configuration; shared privately |
| Dependencies | ok | Exact top-level Python pins but no lock or hashes; `pytest` in runtime requirements; no audit in CI |
| Documentation | ok | Strong README; specs live on the `context` branch, separate from code; these onboarding docs fill the gap on `main` |
| CI / automation | ok | Backend pytest and frontend test + build on every PR; no lint, type check for Python, coverage or dependency audit |
| Deployment | ok | Frontend on Vercel with an in-browser mock; backend local only by design (ADR-001, ADR-004) |

## Baseline
- Install: system Python 3.9.6 failed (`No matching distribution found for openai==3.46.0`). `uv venv --python 3.11` then `uv pip install -r requirements.txt pytest` worked. `npm ci` worked.
- Tests: `pytest backend/tests/engine` gave 179 passed in 0.37 s. `pytest backend/tests/app` gave 135 passed, 1 deprecation warning (starlette `BlockingPortal`), 5.1 s. `npm test` gave 1 passed in 4.2 s.
- Build: `npm run build` passed (`tsc --noEmit` + Vite) with a warning that one chunk is over 500 kB.
- Lint: none configured for Python or TypeScript.
- Side effect: running the app tests left `attune.db` in the working directory (git-ignored).

## Findings
Ordered by severity. Each has evidence.

### Security
A full Claude Security scan (whole repo, medium effort, 13 components, every finding checked by an adversarial verifier panel) produced 7 verified findings: 3 medium and 4 low. The repository is public, so details are shared privately with the owner and kept out of committed files and issues.

### High
None.

### Medium
- **Unhandled OpenAI error types bypass most LLM fallbacks.** `backend/app/llm.py:131-143` catches only `BadRequestError` (and the transient types elsewhere). An expired key (`AuthenticationError`), a wrong model name (`NotFoundError`) or a missing key (`OpenAIError` at client construction) escape instead of becoming `LLMError`. Reflection still degrades, because `engine/agent.py:89` catches every exception, but the question bank, grading and Feynman paths catch only `LLMError` (`app/tutor.py:96`, `app/guard.py:123`, `app/flow.py:199, 250, 302`) and return a 500. The 500 is a clean JSON `internal_error` (`main.py:280-282`), not a traceback, but the demo step still fails.
- **One bad telemetry batch silences attention for the rest of the session.** `frontend/src/hooks/useTelemetry.ts:42-44` puts a failed batch back at the front of the buffer on any error, including 4xx. A single event the backend rejects is resent forever, every later event queues behind it, and attention tracking goes quiet. The buffer also has no cap.
- **Fresh clones on macOS cannot install the backend.** Nothing declares `requires-python`; the code needs 3.11 (`from datetime import UTC` at `backend/app/flow.py:13` and in `scripts/`, plus `openai==3.46.0`), while the default `python3` on macOS is 3.9.6. `pytest` sits in the runtime requirements; there is no lock file with transitive pins.
- **Tests write a real SQLite file into the working directory.** App startup creates tables in `sqlite:///./attune.db` (`backend/app/db.py:16`, `main.py` lifespan) unless `DATABASE_URL` is set, and only some tests set it (`tests/app/test_db.py:16`). Tests can leak state between runs and into a developer's demo database.
- **Attention state still lives in process memory.** `backend/app/flow.py:66-67` (`_attention_state`, `_shares`). Already tracked as issue #20.

### Low
- `tutor.ask` never checks that `session_id` belongs to `subject_id` (`backend/app/tutor.py:72-85`), so a hint or quiz can be served from another subject's session.
- A malformed event `ts` (only length-capped in `schemas.py`) raises an unhandled `ValueError` in `_to_naive_utc` (`backend/app/flow.py:623`, called at `:657`), giving a 500.
- `frontend/src/components/session/Feynman.tsx:132` discards the `getUserMedia` stream without stopping its tracks, so the mic indicator can stay on after the permission check.
- `frontend/src/api/client.ts:12` comment says Vercel routes `/api` to the backend, but `vercel.json` rewrites everything to `index.html`; a hosted build without `VITE_API_URL` silently runs on the mock.
- No linter or Python type checker; two `eslint-disable` comments with no ESLint installed.
- Frontend has one test; `api/client.ts`, `useTelemetry`, routing and the Feynman fallback are untested.
- `engine/agent.py:88` always uses the `smart` tier for reflection narration, against the project's "small model by default" rule.
- Two persona modules (`engine/personas.py`, `engine/simulate.py`) and unused `engine/readability.py`; `frontend/package.json` is still named `tempo`.

## Strengths
- Engine purity holds: stdlib and pydantic only, injected clock, RNG and LLM (ADR-002). Tests are fast and deterministic.
- Decisions come from rules and seeded sampling; the LLM only writes wording, with a template fallback (ADR-003).
- Provider keys never reach the browser; voice uses a backend-minted signed URL (ADR-004).
- Security work already exists: dev-route gating switch, rate limits, body size caps, security headers, log redaction, LLM usage log, a live-call cap.
- No secret, `.env` or `.db` file was ever committed (checked across all history).
- Honest product claims ("attention-aware", seeded data labelled), enforced in docs and code.

## Recommended roadmap
1. Harden the local backend defaults (private security findings). They are the only verified security risks, and most fixes are small changes to defaults in `main.py` and `limits.py`.
2. Isolate the test database, then make LLM failures degrade instead of 500 (`llm.py`). Both protect the demo path.
3. Declare Python 3.11 and split dev dependencies, so a fresh clone installs and tests on the first try. Fix the telemetry retry so one rejected batch cannot silence attention.
4. Persist attention observations (#20) and age readiness confidence (#15). These are correctness issues the team already found.
5. Add ruff and a few frontend tests for `api/client.ts` and the telemetry logic. Testing hooks and components would need jsdom and a testing library, a new dependency that is the owner's call. Turn on Dependabot alerts in the repo settings instead of a gating audit in CI.
6. Product follow-ups: demo dashboard first action (#19), selector benchmark (#16).

## Open questions for the owner
- Is the backend ever meant to run anywhere but the presenter's laptop? That decides whether auth is in scope or only safer defaults.
- Should the security fixes be public PRs or go through a private GitHub security advisory first? The advisor recommends a plain public PR with a neutral title, because an advisory is more process than a laptop-only app needs.
- Is Firecrawl URL ingestion (in `.env.example`, no code) still planned, or should the variable be removed?
- #20 (persisted attention state) and #15 (an engine signature change at the `engine/types.py` seam) each need an owner decision before code is written.
- Who owns `main` now that the hackathon is over: Saliha alone, or the whole team?
