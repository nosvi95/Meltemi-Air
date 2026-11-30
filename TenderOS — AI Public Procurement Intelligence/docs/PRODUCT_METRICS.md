# Product Metrics

## North-star metric
**Qualified bids prepared per active organisation per month**: bids where a Go decision was recorded, the compliance checklist reached ≥80% available/verified, and the bid reached "approved".

## Event catalogue (PostHog) — `src/lib/analytics/events.ts`
| Event | Fired when | Key properties |
|---|---|---|
| `signup_completed` | Account created | — |
| `onboarding_step_completed` / `onboarding_completed` | Onboarding steps | step, approvedCapabilities |
| `profile_completion_updated` | Profile saved | — |
| `tender_search` | Search with filters | filters count |
| `tender_viewed` | Tender overview opened | sample |
| `match_computed` / `match_feedback` | Recompute / relevant–not relevant | score / feedback |
| `document_uploaded` | Tender or company doc | kind, mime/category |
| `ai_analysis_run` | Extraction / drafting | service, engine |
| `compliance_generated` / `compliance_item_verified` | Checklist actions | items |
| `decision_recorded` | Go/No-Go | recommendation |
| `bid_workspace_created` | Bid started | — |
| `subscription_changed` | Plan switch | from, to |

Server events use opaque ids only — no document content or names.

## Funnels and KPIs
| Funnel / KPI | Definition | Target (pilot, hypothesis) |
|---|---|---|
| Activation | Signup → onboarding complete → first document analysed (≤7 days) | 60% |
| Profile completion | `profileCompleteness` ≥ 80% | 70% of active orgs |
| Match quality | Accepted / (accepted + dismissed) | ≥ 60% |
| Extraction trust | Requirements confirmed / (confirmed + rejected) | ≥ 90% |
| Q&A grounding | Share of answers verified | track; alert if < 70% |
| Bid throughput | Bids reaching "approved" per org per month | ≥ 1.5 |
| Time saved | Logged hours per bid vs customer baseline | −30% |
| Conversion | Trial → paid | 25% |
| Retention | Monthly logo retention | ≥ 95% |

In-product analytics (Analytics page) report only computed facts from the organisation's own data. Win rate requires recorded outcomes.
