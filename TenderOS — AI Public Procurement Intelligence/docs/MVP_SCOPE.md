# MVP Scope

## Goal of the MVP
Validate with 10 design-partner SMEs that TenderOS (a) finds the requirements that matter, accurately and with citations, and (b) cuts bid preparation time. Discovery breadth is secondary for the MVP. Most target tenders come from ΕΣΗΔΗΣ/ΚΗΜΔΗΣ, which the user imports manually.

## In scope (built)
1. Organisation, roles, onboarding, company profile with approved credentials.
2. Manual tender import (ΕΣΗΔΗΣ / ΚΗΜΔΗΣ / other) plus clearly-labelled sample tenders.
3. Document upload and requirement extraction with page citations; contradiction detection; grounded Q&A.
4. Explainable matching and eligibility indicators.
5. Compliance checklist with document mapping, owners and verification.
6. Go / No-Go with assumptions and override.
7. Bid workspace: drafts from approved data, versions, reviews, approvals, export.
8. Calendar, tasks, in-app reminders.
9. Analytics from real activity only; AI audit log and evaluation harness.
10. Configurable plan limits (no payment collection).

## Out of scope for MVP (deliberately)
- Automated ingestion from authenticated portals (ΕΣΗΔΗΣ) — not permitted and not needed.
- Payment collection (Stripe) — add once pricing is validated.
- Email delivery — add a provider (e.g. Resend) in the pilot.
- OCR for scanned PDFs — measure how often it is needed first.
- Competition analytics — requires award-data integration (Διαύγεια / ΚΗΜΔΗΣ OCDS).
- Multi-entity / consultant mode (Enterprise).

## Production prerequisites before the first paying customer
1. Swap the local JSON store for Supabase using `supabase/migrations/0001_init.sql` (the data layer is already isolated behind services; see SYSTEM_ARCHITECTURE.md).
2. Set `SESSION_SECRET` or migrate to Supabase Auth; set the AI keys.
3. Verify and enable the TED adapter on a network that allows `api.ted.europa.eu`.
4. Build a held-out evaluation set from 20 real, anonymised Greek tenders.
5. Legal review of the privacy notice and terms (drafts included).
