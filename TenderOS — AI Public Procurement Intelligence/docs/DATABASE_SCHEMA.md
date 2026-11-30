# Database Schema

Source of truth: `supabase/migrations/0001_init.sql` (PostgreSQL 15+, pgvector, pg_trgm). TypeScript mirror: `src/lib/types.ts`. Verified to apply cleanly and to enforce isolation by `npm run test:rls`.

## Entity overview
```
organisations ─┬─< organisation_members >── users (→ auth.users)
               ├── company_profiles (1:1, versioned)
               ├─< company_capabilities (review_status, evidence jsonb)
               ├─< company_documents ─< company_document_pages
               ├── subscriptions (1:1) , usage_counters
               ├─< tender_pipeline >── tenders (owner_org_id NULL = public notice)
               │                         ├─< tender_documents ─< document_chunks (vector(1536), tsvector)
               │                         ├─< tender_requirements (evidence jsonb, threshold, verification)
               │                         ├─< tender_issues
               │                         ├─< tender_matches (1 per org+tender) , eligibility_assessments
               │                         ├─< compliance_items ─< compliance_comments
               │                         ├─< bid_decisions
               │                         ├─< bid_projects ─< bid_documents (sections) ─< bid_versions / bid_comments / bid_approvals
               │                         └── tender_outcomes
               ├─< tasks , notifications , notification_preferences , time_entries
               ├─< audit_logs (append-only)
               └─< ai_runs            tender_sources ─< source_sync_runs ; ai_evaluations
```
The required table names (users, organisations, organisation_members, company_profiles, company_capabilities, company_documents, tenders, tender_sources, tender_documents, tender_requirements, tender_matches, eligibility_assessments, compliance_items, bid_projects, bid_documents, bid_versions, tasks, notifications, audit_logs, subscriptions, ai_runs, ai_evaluations) all exist. `bid_documents` holds the proposal sections.

## Tenancy & RLS
- Every tenant table has `org_id` and RLS enabled.
- `is_member(org)` and `has_role(org, roles[])` are `SECURITY DEFINER` helpers (avoid recursive RLS).
- Role groups mirror `src/lib/auth/permissions.ts`: editors (all but viewer), analysts, approvers, admins.
- `tenders`: public notices readable by any signed-in user; private imports readable only by members of `owner_org_id`; public rows are written only by the service-role ingestion worker.
- Storage: private buckets `company-documents`, `tender-documents`; object paths must start with the org id; policies check membership on the first path segment. A CHECK constraint ensures `storage_path` starts with `org_id`.
- `audit_logs`: no update/delete policies (append-only for clients).

## Integrity rules enforced in the database
- One owner per organisation (partial unique index).
- `compliance_items`: `verified` requires `verified_by` and an attached document (except proposal/declaration items); a trigger restricts verification to approver roles.
- `bid_documents`: cannot be `approved` while `missing_inputs` is non-empty.
- One active bid per organisation and tender.
- Unique public notice per (source, external_id); unique private import per (org, source, external_id).
- `organisations.vat_number` format check (Greek ΑΦΜ).

## Indexes (selected)
GIN on `tenders.cpv_codes`, `tenders.search` (tsvector), `company_profiles.cpv_codes`, `document_chunks.tsv`; HNSW on `document_chunks.embedding`; partial index on open-tender deadlines; `(org_id, created_at desc)` on logs.

## Retrieval
`match_chunks(org, tender, query, embedding, k)` performs hybrid lexical and vector retrieval with reciprocal-rank fusion, always scoped by org and tender (`SECURITY INVOKER`, so RLS also applies).
