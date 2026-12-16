# Issue triage: Attune

_Date: 2026-12-16. Ranked by the senior advisor: yes._

Security findings from the 2026-12-16 scan were shared privately with the owner and are not listed here.

## Existing open issues
| # | Title | Verdict | Note |
|---|---|---|---|
| 20 | Preserve attention observations across study session restarts | keep | `_shares` and `_attention_state` are still module globals (`backend/app/flow.py:66-67`), read back with a zero default at `flow.py:360` |
| 19 | Give the demo dashboard a clear first action before study history exists | keep | Needs a rendered check; `Load Ada` still lives only in the tour (`frontend/src/components/Tour.tsx:33`) |
| 16 | Benchmark adaptive study-method selection against a fixed rotation | keep | No benchmark or rotation baseline exists in `backend/` or `scripts/` |
| 15 | Age readiness confidence against the assessment date | keep | `predict_readiness` still uses `latest = max(s.ts ...)` as its clock (`backend/engine/predict.py:26`) |

No duplicates, stale or done issues found.

## Ranked backlog (senior advisor, 2026-12-16)
Existing issues and private security items are ranked together with the proposals. "Private" rows are tracked in the owner's local security notes, not as public issues.

| Rank | Title | Issue | Labels | Impact | Effort | Model |
|---|---|---|---|---|---|---|
| 1 | Harden local backend defaults (security F1 to F3) | private | n/a | high | S | sonnet, opus review |
| 2 | Keep tests off the real attune.db | #23 | dev-team, type:test | medium | S | haiku |
| 3 | Make every OpenAI failure fall back instead of returning 500 | #21 | dev-team, type:bug | high | S | sonnet |
| 4 | Declare Python 3.11 and split runtime from dev dependencies | #22 | dev-team, type:tech-debt | medium | S | haiku |
| 5 | Remaining security hardening (F4 to F7) | private | n/a | low | M | sonnet |
| 6 | Reject malformed event timestamps with 422 instead of 500 | #25 | dev-team, type:bug | low | XS | haiku |
| 7 | Stop one rejected telemetry batch from blocking all later events | #27 | dev-team, type:bug | medium | S | sonnet |
| 8 | #20 Preserve attention observations across restarts | existing | keep | medium | M | sonnet |
| 9 | #15 Age readiness confidence against the assessment date | existing | keep | medium | S | sonnet |
| 10 | Release the microphone after the Feynman permission check | #26 | dev-team, type:bug | low | XS | haiku |
| 11 | #19 Demo dashboard first action | existing | keep | medium | S | sonnet |
| 12 | Add tests for the API client and telemetry logic | #28 | dev-team, type:test | medium | S | sonnet |
| 13 | #16 Benchmark the method selector | existing | keep | medium | M | sonnet |
| 14 | Only serve tutor hints from a session that belongs to the subject | #24 | dev-team, type:bug | low | XS | haiku |
| 15 | Add ruff to CI and remove stray eslint-disable comments | #29 | dev-team, type:tech-debt | low | S | haiku |
| 16 | Correct the hosted-API comment and document VITE_API_URL | #30 | dev-team, type:docs | low | XS | haiku |

**Dropped:** "Add a dependency audit to CI". A gating audit would fail unrelated PRs on a laptop-only app. Turn on Dependabot alerts in the repo settings instead; it needs no code.

**Notes from the advisor:**
- Do rank 6 together with rank 7. Otherwise the new 422 makes a rejected telemetry batch block every later event.
- Rank 1 changes `test_dev_routes_stay_open_without_a_token`, and the frontend `/dev` page must then send `X-Dev-Token`. Re-run the demo script after it lands.
- #20 adds persisted state and #15 changes an engine signature at the `engine/types.py` seam. Both need an owner decision before code is written.

### Issue bodies

#### Make every OpenAI failure fall back instead of returning 500 (#21)
**What and why**
`backend/app/llm.py` converts only `BadRequestError` (and the transient types) into `LLMError`. An expired key (`AuthenticationError`), a wrong model name (`NotFoundError`, `PermissionDeniedError`) or a missing key (`OpenAIError` when the client is built) escape as raw exceptions, so the template fallbacks in `engine/agent.py` and `app/tutor.py` never run and the request returns 500. A misconfigured key should degrade wording, not break the demo.

**Acceptance criteria**
- [ ] Any `openai.OpenAIError` raised while building the client or calling the API surfaces as `LLMError` with a short reason, and the key is never logged.
- [ ] Tutor ask, quiz, study-set, grading and Feynman routes return their fallback result (not 500) when the client raises `AuthenticationError`, `NotFoundError` or a missing-key error. Reflection already degrades (`engine/agent.py:89`).
- [ ] Tests cover each of those three errors with a fake client.

**Evidence**
`backend/app/llm.py:24` (`TRANSIENT`), `llm.py:131-143` (only `BadRequestError` caught); callers that catch only `LLMError`: `app/tutor.py:96`, `app/guard.py:123`, `app/flow.py:199, 250, 302`. DIAGNOSIS.md, Medium.

**Suggested model:** sonnet

#### Declare Python 3.11 and split runtime from dev dependencies (#22)
**What and why**
A fresh clone on macOS fails to install: the default `python3` is 3.9 and the pins need 3.11 (`openai==3.46.0`, `datetime.UTC` in `scripts/`). Nothing declares the version. `pytest` is in the runtime `requirements.txt`, and there is no lock of transitive versions.

**Acceptance criteria**
- [ ] `backend/pyproject.toml` declares `requires-python = ">=3.11"`.
- [ ] `pytest` moves to a dev requirements file (or optional group); CI installs both.
- [ ] README quick start names Python 3.11 and shows a working install (venv or `uv`).
- [ ] CI still passes.

**Evidence**
Baseline install log in DIAGNOSIS.md (`No matching distribution found for openai==3.46.0` on 3.9.6); `from datetime import UTC` at `backend/app/flow.py:13`; `backend/requirements.txt`.

**Suggested model:** haiku

#### Keep tests off the real attune.db (#23)
**What and why**
App startup creates tables in `sqlite:///./attune.db` unless `DATABASE_URL` is set, and only some tests set it. Running `pytest backend/tests/app` leaves `attune.db` in the working directory, so tests can pick up or overwrite a developer's demo data.

**Acceptance criteria**
- [ ] A `conftest.py` sets `DATABASE_URL` to a temp or in-memory database before `app.main` is imported.
- [ ] Running the full backend suite from the repo root and from `backend/` creates no `attune.db`.
- [ ] All existing tests still pass.

**Evidence**
`backend/app/db.py:16`; `backend/app/main.py` lifespan calls `db.init_db()`; `tests/app/test_db.py:16`; baseline run left `attune.db`.

**Suggested model:** haiku

#### Only serve tutor hints from a session that belongs to the subject (#24)
**What and why**
`tutor.ask` loads the current item from `body.session_id` without checking that the session belongs to `subject_id`, so a hint or quiz can come from another subject's session.

**Acceptance criteria**
- [ ] `ask` (and the quiz path) rejects or ignores a `session_id` whose session is not for `subject_id`.
- [ ] Test: asking subject B with a session of subject A does not return A's current item.

**Evidence**
`backend/app/tutor.py:72-85` (`_current_item(ses, body.session_id)`).

**Suggested model:** sonnet

#### Reject malformed event timestamps with 422 instead of 500 (#25)
**What and why**
`SessionEvent.ts` is only length-capped. A value that does not parse raises `ValueError` inside `flow.events` and the route returns 500.

**Acceptance criteria**
- [ ] `ts` is validated as an ISO datetime in `schemas.py` (or parsed with a clear 422).
- [ ] Test posts a bad `ts` and gets 422.

**Evidence**
`backend/app/schemas.py` (`ts` field), `_to_naive_utc` at `backend/app/flow.py:623`, called at `:657`. Ship together with the telemetry fix (rank 7).

**Suggested model:** haiku

#### Release the microphone after the Feynman permission check (#26)
**What and why**
`Feynman.tsx` calls `getUserMedia` to check mic permission and discards the stream without stopping its tracks, so the browser can keep the mic indicator on.

**Acceptance criteria**
- [ ] The stream's tracks are stopped right after the check.
- [ ] Voice mode and the typed fallback behave as before.

**Evidence**
`frontend/src/components/session/Feynman.tsx:132`.

**Suggested model:** haiku

#### Stop one rejected telemetry batch from blocking all later events (#27)
**What and why**
`useTelemetry` puts a failed batch back at the front of the buffer on any error, including 4xx. If the backend rejects one event, that batch is resent on every flush, newer events queue behind it, and attention tracking goes quiet for the rest of the session. The buffer also has no cap, so it grows while the backend is down.

**Acceptance criteria**
- [ ] A batch rejected with a 4xx is dropped (and logged to the console), not re-queued.
- [ ] Network errors and 5xx still retry, with the buffer capped at a fixed number of events (oldest dropped).
- [ ] Tests cover the 4xx, 5xx and cap behaviour (the logic can be pulled into a plain function and tested with `node --test`).

**Evidence**
`frontend/src/hooks/useTelemetry.ts:42-44`.

**Suggested model:** haiku

#### Add tests for the API client and telemetry logic (#28)
**What and why**
The frontend has one test (`tests/workspace.test.mjs`). Error mapping in `api/client.ts` and the telemetry batching logic are untested, and both sit on the demo path. Tests run with plain `node --test`. Testing hooks or the Feynman component would need jsdom and a testing library, a new dependency that is out of scope unless the owner approves it.

**Acceptance criteria**
- [ ] Tests for `api/client.ts`: mock vs real switch, non-2xx mapping, 503 in mock mode.
- [ ] Tests for the telemetry batching logic (flush, retry and drop rules), extracted into a plain function if needed.
- [ ] No new dependencies; `npm test` runs them in CI.

**Evidence**
`frontend/tests/` holds one file; DIAGNOSIS.md scorecard.

**Suggested model:** sonnet

#### Add ruff to CI and remove stray eslint-disable comments (#29)
**What and why**
No Python linter is configured, and two `eslint-disable` comments exist with no ESLint installed. Ruff catches unused code and import mistakes before review. `tsc` already covers the frontend, so ESLint is not added.

**Acceptance criteria**
- [ ] `ruff` configured in `backend/pyproject.toml` with a small rule set; existing code passes (fixes limited to what ruff flags).
- [ ] The two stray `eslint-disable` comments are removed.
- [ ] CI runs ruff.

**Evidence**
`backend/pyproject.toml`, `frontend/package.json`; `Feynman.tsx:138`, `Session.tsx:158`.

**Suggested model:** haiku

#### Correct the hosted-API comment and document VITE_API_URL (#30)
**What and why**
`frontend/src/api/client.ts:12` says Vercel routes `/api` to the backend, but `vercel.json` rewrites every path to `index.html`. A hosted build without `VITE_API_URL` silently uses the mock. The comment and README should say what actually happens.

**Acceptance criteria**
- [ ] Comment corrected.
- [ ] README states that the hosted site uses the mock unless `VITE_API_URL` is set at build time.

**Evidence**
`frontend/src/api/client.ts:11-14`, `vercel.json`.

**Suggested model:** haiku
