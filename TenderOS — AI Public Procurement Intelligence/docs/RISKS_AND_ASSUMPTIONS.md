# Risks & Assumptions

## Key assumptions (to validate)
| # | Assumption | Validation | If wrong |
|---|---|---|---|
| A1 | SMEs will upload tender documents themselves | Pilot behaviour | Invest in a browser extension or email-forward ingestion |
| A2 | Requirement extraction + compliance is the most valued job | Interviews, feature usage | Re-prioritise discovery/alerts |
| A3 | Customers accept cloud AI processing of public tender documents and their own certificates | Interviews, DPA review | Offer the deterministic engine only, or EU-hosted models |
| A4 | Willingness to pay supports > 80% gross margin | Pricing survey | Usage-based pricing, cheaper models, more deterministic coverage |
| A5 | Official sources permit the automated access we plan (TED: yes; others: unverified) | Legal review of terms | Manual import + licensed aggregators |

## Risks
| Risk | Likelihood | Impact | Mitigation (implemented ✅ / planned ⬜) |
|---|---|---|---|
| AI misses a disqualifying requirement | Medium | High | ✅ Page-cited lists for human review, confirm/reject, baseline checklist, disclaimers; ⬜ held-out eval with recall gate |
| Users treat match score as legal eligibility | Medium | High | ✅ Persistent disclaimer, "likely met / unknown" wording, verification by people only |
| Hallucinated claims in proposals | Medium | High | ✅ Approved-facts-only drafting, fact-id validation, numeric guard, approval blocked on missing inputs |
| Cross-tenant data leak | Low | Critical | ✅ Scoped services, RLS (tested), org-filtered retrieval; ⬜ pen test |
| Source access changes or is blocked | Medium | Medium | ✅ Adapter architecture, manual import fallback, honest status display |
| Expired certificates cause disqualification | Medium | High | ✅ Expiry tracking, reminders, "needs update" status, expiry vs deadline check in matching |
| Single-instance demo store used in production | Low | High | ✅ Documented; production path is the Supabase schema |
| Regulatory change (Law 4412/2016 amendments, ΚΗΜΔΗΣ decisions) | High | Medium | Baseline checklist is data-driven and editable; review quarterly |
| LLM cost overrun | Low | Medium | ✅ Plan limits, per-run cost logging, deterministic fallback |
| Low adoption by non-technical owners | Medium | High | ✅ Guided onboarding, next-steps panel; ⬜ concierge onboarding in the pilot |
