# Roadmap

Dates are relative to pilot start (week 0) and are **[PROPOSED]**.

## Phase 0 — Built in this repository
Foundation · auth & organisations · discovery (manual import, sample data, TED adapter) · document ingestion · AI intelligence (deterministic + LLM with grounding) · compliance · Go/No-Go · bid workspace · calendar & notifications · analytics · plan limits · evaluation harness · Supabase schema with RLS · E2E tests.

## Phase 1 — Production readiness (weeks 0–4)
- Supabase repository implementation of the service layer; Supabase Auth; Storage buckets.
- Background job queue (e.g. Supabase Queues / Inngest) for document analysis instead of in-request processing.
- Email via Resend; Vercel Cron for `/api/cron/notifications`.
- Verify TED live; enable a daily sync.
- Sentry error monitoring; PostHog dashboards from the event catalogue.

## Phase 2 — Design-partner pilot (weeks 4–12)
- 10 SMEs (construction ×3, IT ×3, engineering/consulting ×4).
- Held-out evaluation set (20 real tenders) → publish internal accuracy numbers.
- Weekly interviews; measure time-per-bid against baseline; Van Westendorp pricing survey.

## Phase 3 — Commercial launch (weeks 12–20)
- Stripe billing with validated prices; plan enforcement already in place.
- Διαύγεια award history → competition indicators, authority profiles.
- OCR for scanned documents (if more than 15% of uploads need it).
- Saved searches with email alerts.

## Phase 4 — Expansion (months 6–12)
- Cyprus (eProcurement CY adapter), then one more EU market via TED + national adapter.
- Consultant/multi-entity mode (Enterprise).
- Proposal templates per sector; DOCX export with company branding.
