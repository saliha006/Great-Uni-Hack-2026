# ADR-001: FastAPI and SQLite for a single demo user, run on a laptop

- **Status:** accepted
- **Date:** 2026-12-16 (recorded during onboarding; the choice dates from 2026-11-07)
- **Advisor review:** Approve with changes (2026-12-16)

## Context
Recorded during onboarding. The backend is FastAPI with SQLModel over a local SQLite file (`backend/app/db.py`, default `sqlite:///./attune.db`). There is no authentication: every row belongs to the hard-coded `DEMO_USER` (`backend/app/flow.py`), and `x-user-id` is used only as a rate-limit key. The hackathon brief called for a single demo user and a screen-recorded demo, so a zero-setup stack and no login flow were the fastest path.

## Decision
Keep one Python service with an embedded SQLite database and no user accounts, run locally next to the presenter's browser.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| FastAPI + SQLite, single user (chosen) | Zero setup, typed models shared with the engine, easy reset and seed | No multi-user story; per-process state; not safe to expose on a network without extra gating |
| FastAPI + Postgres with auth | Real deployment path | Setup time the hackathon did not have |
| Serverless functions + hosted DB | Deploys with the frontend | Cold starts, harder local demo, more moving parts |

## Consequences
- Easy: local demo, `/api/dev/reset` and `/seed`, deterministic tests.
- Hard: any public deployment needs auth, a real database and process-independent rate limits and caps first.
- Follow-up: security defaults must fail closed rather than rely on opt-in switches (details shared privately with the owner, 2026-12-16).

## Advisor notes
Approve with changes. Running only on loopback is not by itself a security boundary, so the security defaults must fail closed rather than rely on opt-in gating. Land that with the security hardening task. Hosted-frontend-to-laptop-backend is a supported mode (`CORS_ORIGINS`, private-network preflight in `main.py`), so keep it working when tightening defaults.
