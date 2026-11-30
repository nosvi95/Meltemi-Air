# Business Model

## Model
B2B SaaS subscription per organisation, tiered by usage and collaboration, plus Enterprise for consultants and multi-entity groups. **Prices are not set.** They are `null` in code and configurable via `PLANS_CONFIG_JSON` until willingness to pay is validated (MARKET_RESEARCH H4).

| Tier | For | Limits (configurable, `src/lib/billing/plans.ts`) |
|---|---|---|
| Starter | Occasional bidders exploring | 2 members, 10 AI analyses/mo, basic profile, discovery, document intelligence |
| Professional | SMEs bidding monthly | 5 members, 100 analyses, advanced matching, compliance, bid workspace |
| Business | Bid teams | 20 members, 500 analyses, advanced analytics, collaboration |
| Enterprise | Consultants, groups | Custom sources, multiple entities, advanced permissions |

Every new workspace gets a 14-day Professional trial. Limits are enforced (usage counters per month, feature gates). Payment collection is **not** connected: the UI says so explicitly, and plan switches change limits only.

## Unit economics (to validate)
- **[ASSUMPTION]** LLM cost per document analysis: roughly 50k input + 5k output tokens. Actual cost is measured per run in `ai_runs.cost_usd` and shown in Settings → AI & quality.
- **[HYPOTHESIS]** Gross margin > 80% at Professional usage levels.
- **[ASSUMPTION]** The deterministic engine provides a zero-marginal-cost baseline, so free/trial usage can be served cheaply.

## Go-to-market (proposed)
1. Design-partner pilot via sector associations and chambers of commerce (construction, IT).
2. Partnerships with procurement consultants (Enterprise / reseller).
3. Content: Greek-language guides on Law 4412/2016 selection criteria, ΤΕΥΔ and common disqualification reasons.

## Pricing validation plan
Van Westendorp survey and pilot conversion tests. Track `subscription_changed` and trial → paid conversion in PostHog. Set prices by segment (bids/year) after 10+ data points.
