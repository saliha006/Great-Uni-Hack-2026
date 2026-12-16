# Attune

Study app that finds which study method works for each student, per subject, and adapts sessions to their attention. Built at Great Uni Hack 2026 (2026-11-07); now maintained as a portfolio project.

## Read first
- `progress.md`: where things stand and what is next. Read the top of the Log before doing anything.
- `docs/architecture.md`: modules, data flow, where things live.
- `docs/engineering.md`: branch rules, testing, definition of done, security.
- `docs/decisions/`: architecture decision records (ADRs). Do not contradict an accepted ADR without a new one.
- The hackathon team charter (`CLAUDE.md`/`AGENTS.md`, `docs/PRD.md`, `docs/builders/`) lives on the `context` branch. It still holds the product spec and team rules; this file does not replace it.

## Commands
- Install backend: `cd backend && uv venv --python 3.11 .venv && uv pip install --python .venv/bin/python -r requirements.txt pytest` (Python 3.11 is required; 3.9 cannot install the pins)
- Install frontend: `cd frontend && npm ci` (Node 22.22+ or 24+)
- Run backend: `cd backend && .venv/bin/uvicorn app.main:app --port 8000 --env-file ../.env` (`API_MODE=fixtures` for canned data, `LLM_MODE=fixtures` for no OpenAI calls)
- Run frontend: `cd frontend && npm run dev` (no `VITE_API_URL` means the in-browser mock)
- Test (full suite): `cd backend && LLM_MODE=fixtures .venv/bin/python -m pytest -q && cd ../frontend && npm test`
- Test (one area): `cd backend && .venv/bin/python -m pytest tests/engine -q` or `tests/app/test_flow.py`
- Build / type check frontend: `cd frontend && npm run build`
- Lint / format: none configured (no ruff, mypy or ESLint). `tsc --noEmit` inside `npm run build` is the only static check.

## Rules
- Never commit to or push `main`. Work on `task/<issue>-<slug>` branches from `dev`.
- Test in stages: run the tests for what you changed first, the full suite once before review.
- No secrets in code, logs or commits. Config comes from environment variables (see `.env.example`). Never read or print `.env`.
- `backend/engine/` stays pure: no network, DB, framework or env access. The LLM is injected through the `LLM` protocol in `engine/types.py`.
- OpenAI and ElevenLabs keys never reach frontend code. Voice uses a backend-minted signed URL.
- Use `LLM_MODE=fixtures` or `cache` in development; no LLM calls in loops or per event.
- Honesty: say "attention-aware", never that the app detects or diagnoses ADHD. Seeded data carries `is_seeded` and shows as demo data.
- Keep changes scoped to the task. Note other problems as follow-ups instead of fixing them on the side.
- Commits are authored as the builder, with no AI co-author trailer.
- Dates as YYYY-MM-DD. No em dashes in docs.

## Workflow
This repo uses the dev-team plugin: `/dev-team:start-lead` to begin a session, `/dev-team:sprint` to work through the plan, `/dev-team:handoff` to end it.
