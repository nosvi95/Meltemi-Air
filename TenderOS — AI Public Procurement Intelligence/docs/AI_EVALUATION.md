# AI Evaluation

## What is measured
| Metric | Definition | Where |
|---|---|---|
| Extraction precision / recall / F1 | Extracted requirement matches a gold item on (category, page, key phrase) | `src/lib/eval/run.ts` |
| Threshold accuracy | Turnover / project value / guarantee % parsed exactly | same |
| Groundedness | Share of extracted items whose excerpt appears on the cited page | same |
| Hallucination rate | 1 − groundedness. In production, ungrounded LLM items are discarded before storage and counted as `ungrounded_discarded` | same + `analysis.ts` |
| Contradiction recall | Gold contradictions detected | same |
| Retrieval hit@3 / MRR | Gold page appears in top-3 for each question | same |
| Classification accuracy | CPV-division relevance cases (`CLASSIFICATION_CASES`) | dataset (scoring is proposed) |
| Latency, cost per analysis | From `ai_runs` (tokens × configurable price table) | Settings → AI & quality |

Run it: `npm run eval` (deterministic engine, free) or Settings → AI & quality → **Run evaluation**, which also evaluates the configured LLM. That run costs tokens, so it only happens on request.

## Current results (deterministic engine)
| Dataset | F1 | Thresholds | Grounded | Hallucination | Retrieval hit@3 |
|---|---|---|---|---|---|
| sample-tender-v1 (clean text) | 1.00 | 1.00 | 1.00 | 0.00 | 0.83 |
| sample-tender-v1 (rendered PDF) | 0.97 | 1.00 | 1.00 | 0.00 | 0.83 |

### ⚠️ How to read these numbers
**These are in-sample results.** The deterministic extractor was developed against this same fictional sample document. They show that the pipeline works end-to-end. They are **not** evidence of real-world accuracy and must not be quoted to customers. LLM-engine results have not been measured yet: no API key was available in the development environment.

## Plan to reach trustworthy numbers
1. **Held-out set:** 20 real Greek tenders (mixed works/services/supplies, 30–200 pages), downloaded from ΕΣΗΔΗΣ, anonymisation not required (public documents), stored outside the repo.
2. **Labelling protocol:** two annotators label every selection criterion, guarantee, deadline, certification and submission rule, with page. Disagreements are adjudicated. Track inter-annotator agreement (target κ ≥ 0.8).
3. **Gates before launch:** recall ≥ 0.90 on mandatory eligibility/financial/experience items; hallucination rate (post-grounding) = 0; retrieval hit@3 ≥ 0.85.
4. **Regression:** run on every prompt-version change (`PROMPTS[*].version`); store results in `ai_evaluations`.
5. **Online signals:** requirement confirm/reject rates, match feedback acceptance, Q&A "could not be verified" rate (PostHog).

## Safety properties enforced in code (not just measured)
- An LLM requirement without a verbatim excerpt on the cited page is dropped (`isGrounded`).
- Q&A citations must reference retrieved passages; otherwise `verified=false`.
- Drafts may cite only approved fact ids; numbers not found in the facts are flagged as missing inputs.
- Matching and eligibility are deterministic: an LLM never decides fit or eligibility.
