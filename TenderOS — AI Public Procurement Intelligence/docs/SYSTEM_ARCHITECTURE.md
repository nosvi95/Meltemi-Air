# System Architecture

## Overview
```
Browser (Next.js App Router, React 19, Tailwind)
   │  Server Components (reads)        Server Actions (mutations, zod-validated, permission-checked)
   ▼                                   ▼
src/lib/services/*  ── tenant scoping (forOrg / getOwned / getVisibleTender) ── audit log
   │            │                 │                      │
   │            ▼                 ▼                      ▼
   │     src/lib/engine/*   src/lib/ai/* (providers,   src/lib/sources/* (adapters:
   │     (pure, testable:   prompts, runs, fallback)    TED, Διαύγεια, ΚΗΜΔΗΣ, ΕΣΗΔΗΣ,
   │     extract, match,                                 manual, sample)
   │     retrieval, compliance, decision, proposal)
   ▼
Persistence: demo = .data/db.json + .data/files (private) │ production = Supabase Postgres + Storage + RLS
```

## Layers
| Layer | Location | Responsibility |
|---|---|---|
| UI | `src/app`, `src/components` | Server-rendered pages; small client components for forms (`ActionForm`), Q&A, navigation |
| Actions | `src/app/actions` | Auth, permission (`requirePermission`), validation, rate limit, audit, revalidation |
| Services | `src/lib/services` | Business workflows; every read/write is organisation-scoped |
| Engines | `src/lib/engine` | Deterministic, pure functions — unit tested and used as the evaluation baseline |
| AI | `src/lib/ai` | Provider abstraction (Anthropic SDK, OpenAI SDK), structured JSON output, fallback chain, prompt registry, AI run logging, cost table |
| Sources | `src/lib/sources` | `SourceAdapter` interface: `liveEnabled()`, `fetchLatest()` → normalised tenders |
| Billing | `src/lib/billing` | Configurable plans, usage metering, feature gates |

## AI pipeline
1. **Ingest**: magic-byte check → text extraction preserving pages (unpdf for PDF, mammoth for DOCX, exceljs for XLSX). Wrapped PDF lines are rebuilt into logical sentences.
2. **Chunk**: page-bounded chunks (1,200 chars, 200 overlap), never crossing pages, so citations stay exact.
3. **Embed** (optional, OpenAI) → hybrid retrieval (BM25 + cosine, reciprocal-rank fusion); BM25 only without embeddings. Production: `match_chunks()` SQL function with pgvector HNSW + tsvector.
4. **Extract**: LLM structured outputs (JSON schema) → zod validation → **groundedness check** (quoted excerpt must occur on the cited page, otherwise discarded) → stored with `aiRunId`. On any failure the deterministic extractor runs and the run is logged as `fallback`.
5. **Match / eligibility / compliance / decision**: deterministic and explainable by design (auditable, reproducible, zero marginal cost). LLMs are not used to decide fit or eligibility.
6. **Q&A**: retrieved passages → LLM answer constrained to cited passage numbers; citations validated; extractive fallback with an evidence threshold.
7. **Drafting**: only approved facts with ids → LLM → `used_fact_ids` validated → numeric hallucination guard → version saved.

Provider order: `AI_PRIMARY_PROVIDER`, then the other configured providers, then the deterministic engine. Providers: Anthropic (official SDK), OpenAI, and **any OpenAI-compatible endpoint** (`compatible`: presets for Groq, Gemini, OpenRouter, local Ollama). The compatible provider tries strict JSON-schema output, falls back to JSON mode with the schema in the prompt, tolerates fenced JSON, and uses smaller extraction batches (12k chars) to fit free-tier token limits. For **Ollama** it uses the native `/api/chat` API with an explicit `num_ctx` (default 16k), sizes batches to fit the window, and raises an error if a prompt fills it (Ollama otherwise truncates silently); local embeddings come from `/api/embed` (`AI_OLLAMA_EMBED_MODEL`). Note: the production schema uses `vector(1536)`; a local embedding model with a different dimension (bge-m3: 1024) needs the column dimension changed before using Supabase. Anthropic calls use the official SDK with structured outputs and server-side refusal fallback enabled. The model is configurable via `AI_ANTHROPIC_MODEL` (default `claude-opus-5-5`) and `AI_OPENAI_MODEL`.

## Background jobs
- `/api/cron/notifications` (Bearer `CRON_SECRET`): reminders and retention for all organisations; schedule with Vercel Cron (`vercel.json`).
- Source sync: Settings → Data sources → "Sync now" (rate-limited). Production: schedule daily.
- **Known limitation**: document analysis currently runs inside the upload request (fine for documents up to ~100 pages with the deterministic engine; LLM extraction of large documents should move to a queue — Phase 1).

## Persistence modes
- **Demo/local (current)**: atomic JSON file store, private file directory, local sessions (scrypt + HMAC-signed cookie). Single instance only.
- **Production**: `supabase/migrations/0001_init.sql` — normalised schema, RLS on every tenant table, private storage buckets with org-prefixed paths, retrieval function. The service layer is the single seam to re-implement against Supabase. Validated by `npm run test:rls`.

## External dependencies & credentials
| Dependency | Needed for | Status in this repo |
|---|---|---|
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `AI_COMPAT_*` (free options) | LLM extraction, Q&A, drafting, embeddings (OpenAI only) | Missing → deterministic engine (labelled in UI) |
| Supabase project | Production DB, auth, storage | Schema provided; not connected |
| `api.ted.europa.eu` network access | TED live sync | Blocked in the dev environment; adapter disabled by default |
| PostHog key | Product analytics | Optional; no-op without key |
| Resend key | Email notifications | Optional; in-app only without key |
| `SESSION_SECRET`, `CRON_SECRET` | Production sessions, cron auth | Required in production |
