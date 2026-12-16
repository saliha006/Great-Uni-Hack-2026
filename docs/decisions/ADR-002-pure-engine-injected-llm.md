# ADR-002: Pure-Python engine with an injected LLM protocol

- **Status:** accepted
- **Date:** 2026-12-16 (recorded during onboarding)
- **Advisor review:** Approve with changes (2026-12-16)

## Context
Recorded during onboarding. All learning logic (attention, method fit, diagnosis, agent, readiness, guards) lives in `backend/engine/`, which imports only the stdlib and pydantic. The clock arrives as `SubjectCtx.now`, randomness as a seeded `random.Random`, and the LLM through the `LLM` protocol in `engine/types.py` (`complete_json(system, user, schema, tier)`). The app adapter in `backend/app/llm.py` returns `{}` on `LLMError`, so the engine falls back to templates. This let one teammate build and test the engine while others built the API and UI.

## Decision
The engine stays pure: no network, database, framework or environment access. The app layer owns all I/O and injects what the engine needs.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| Pure engine with injected dependencies (chosen) | Fast deterministic tests (179 in 0.4 s), clear seam, safe to reason about | Some glue code in `flow.py`; app must reconstruct context per request |
| Engine calls the DB and OpenAI directly | Less glue | Slow, flaky tests; spend risk in tests; tangled ownership |

## Consequences
- Easy: unit testing, simulation, swapping LLM providers.
- Hard: state the engine needs across requests must be persisted by the app (see issue #20 for attention shares held in memory).
- Rule: any engine import of `httpx`, `sqlmodel`, `fastapi`, `os.environ` or `openai` is a review blocker; a test should enforce it.
- Rule: `backend/app/llm.py` converts every provider error into `LLMError`, so each caller's fallback holds.

## Advisor notes
Approve with changes. Add the rule that `backend/app/llm.py` converts every provider error into `LLMError`, so every caller's fallback holds (today only some do). Enforce purity with a small import-lint test over `backend/engine/` instead of relying on review.
