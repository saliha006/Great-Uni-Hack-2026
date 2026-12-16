# Engineering policy

## Branches
- `main`: releases only. Changed only by the owner merging a pull request. CI runs on every push to `main` and every PR.
- `dev`: integration. The lead merges reviewed task branches here.
- `task/<issue>-<slug>`: one branch per task, created from `dev`, one implementer each.
- Hackathon-era branches (`sali-backend`, `maxym-frontend`, `yehor-ml-data`) and the docs-only `context` branch still exist. Do not merge `context` into code branches.

## Definition of done
A task is done when all of these hold:
1. Every acceptance criterion is met and has a test that proves it.
2. The full test suite passes on the task branch and again on `dev` after the merge.
3. The reviewer approved it (no open blocking issues).
4. Docs are updated where behaviour, commands or architecture changed.
5. The linked issue is updated (checklist ticked or comment with the evidence).

## Testing (staged)
- During work: run only the tests for the area being changed, for example `cd backend && .venv/bin/python -m pytest tests/engine/test_attention.py -q`.
- Before review: run the full suite once: `cd backend && LLM_MODE=fixtures .venv/bin/python -m pytest -q && cd ../frontend && npm test && npm run build`.
- Set `DATABASE_URL=sqlite://` (in memory) or a temp file in tests that import `app.main`; startup otherwise creates `attune.db` in the working directory.
- A fix to a failing stage reruns that stage, not everything.
- New behaviour gets a test; a bug fix gets a regression test that failed before the fix.
- Tests never call OpenAI or ElevenLabs. Use `LLM_MODE=fixtures` and a fake `LLM` for the engine.

## Code standards
Conventions found in the repo:
- **Python:** 3.11, type hints everywhere, Pydantic v2 models for every request, response and engine type. `snake_case` modules and functions. Module-level docstrings and short WHY comments. No formatter or linter is configured; match the surrounding style (4 spaces, about 120 columns).
- **Engine purity:** `backend/engine/` imports only the stdlib and pydantic. Randomness comes from an injected `random.Random`, the clock from `SubjectCtx.now`, the LLM from the `LLM` protocol. Thresholds that are guesses are marked `TUNE`.
- **API contract:** PRD section 11 (on the `context` branch) is the contract. `frontend/src/api/schema.d.ts` is generated with `npm run gen:api`, and `contract-check.ts` fails the build when `types.ts` drifts from it. Regenerate after any backend schema change.
- **TypeScript:** strict mode with `noUnusedLocals` and `noUnusedParameters`. Function components and hooks. Server state through TanStack Query; local state through `lib/local.ts`. Tailwind for styling. `PascalCase` components in `components/` and `pages/`, `camelCase` hooks prefixed `use`.
- **LLM calls:** only through `backend/app/llm.py`. Set `max_tokens`, default to the fast tier, and keep a template fallback for every LLM-written string.
- **Commits:** short imperative subject, optional 1 to 3 sentences of why. Squash-merged PRs reference the issue number.

## Security
- No secrets in the repo. Use environment variables and keep `.env.example` current.
- Validate all external input with Pydantic size caps (`schemas.py`). Parameterised queries only (SQLModel).
- Dev routes (`/api/dev/*`) and the OpenAPI document must be off (`ATTUNE_ENV=prod`) or token-protected (`DEV_TOKEN`) on any machine reachable from a network.
- Auth and permission checks on every protected route once real users exist; today the app is single-user by design (ADR-001).
- Keys for OpenAI, ElevenLabs and Firecrawl stay on the backend. The frontend only ever sees a signed voice URL.
- New dependencies need a reason in the PR and, if runtime, an ADR.
- The repo is public: exploitable security findings are shared privately with the owner, not in issues or committed docs.

## Review
- The reviewer checks correctness, security, tests, conventions and docs, in that order.
- Two rejections of the same task escalate it (stronger model or split), per the lead playbook.

## Decisions
Architecture decisions are recorded as ADRs in `docs/decisions/` and reviewed by the senior advisor.
