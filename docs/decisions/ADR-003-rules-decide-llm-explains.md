# ADR-003: Rules and Thompson sampling decide; the LLM only explains

- **Status:** accepted
- **Date:** 2026-12-16 (recorded during onboarding)
- **Advisor review:** Approve with changes (2026-12-16)

## Context
Recorded during onboarding. Method choice uses Beta/Thompson sampling over priors from Dunlosky et al. (2013) with a 15% exploration floor (`engine/methodfit.py`, `engine/priors.py`). Diagnosis is a rule table (MASTERED, LOW_ENGAGEMENT, FATIGUE, PLATEAU) in `engine/diagnose.py`; `engine/agent.py` picks the action and asks the LLM only for a short explanation, capped at 600 characters with a template fallback. The product claims transparent, evidence-based decisions and must not make medical claims, so the decision path must be inspectable and testable without a model.

## Decision
Every decision that changes what the student does comes from deterministic rules or seeded sampling. The LLM writes wording, grades free text and generates study material, never the decision itself.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| Rules and bandit decide, LLM explains (chosen) | Testable, explainable, cheap, works with the LLM down | Thresholds are hand-tuned (marked TUNE) and unvalidated |
| LLM agent decides from history | Flexible, less code | Untestable, costly, can make medical or unsupported claims |

## Consequences
- Easy: tests pin behaviour; LLM outages degrade wording only.
- Caveat: LLM grading of free-text answers feeds probe scores, so the LLM is an input to decisions even though it never makes them.
- Hard: tuning thresholds needs data the project does not have (see issue #16 benchmark).
- Follow-up: LLM-written text is only lightly filtered (`agent.py` blocks a short word list); a stronger output check is worth adding.

## Advisor notes
Approve with changes. LLM grading of free-text answers feeds probe scores, which feed method stats and the plan, so the LLM is an input to decisions even though it never makes them. Grading changes therefore need the same care as rule changes.
