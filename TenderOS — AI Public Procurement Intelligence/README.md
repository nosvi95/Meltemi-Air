# TenderOS — AI Public Procurement Intelligence

**Find the right tenders. Understand the requirements. Know whether you qualify. Prepare your bid with confidence.**

TenderOS helps Greek SMEs discover, analyse, qualify for and prepare public tenders (Law 4412/2016 · ΕΣΗΔΗΣ · ΚΗΜΔΗΣ · Διαύγεια · TED). Every AI conclusion is traceable to a page in the tender documents or a record your team approved.

## Quick start
```bash
npm install
npm run build && npm start        # or: npm run dev
# open http://localhost:3000
```
No credentials are needed. Without them TenderOS runs in **demo mode**:
- a local file-backed store (`.data/`, git-ignored) with local authentication;
- a **deterministic analysis engine** instead of an LLM (labelled in the UI);
- **sample tenders and a sample company**, fictional and badged "SAMPLE" everywhere.

Click **Explore the sample workspace** on the login page, or create your own workspace. A real multi-page Greek tender PDF for testing upload is in `samples/` (fictional content).

## Configuration
Copy `.env.example` to `.env.local`. Main variables:

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY`, `AI_ANTHROPIC_MODEL` (default `claude-opus-5-5`) | LLM extraction, Q&A, drafting (primary) |
| `OPENAI_API_KEY`, `AI_OPENAI_MODEL` | Secondary provider and embeddings |
| `AI_PRIMARY_PROVIDER` | `anthropic` or `openai` |
| `SESSION_SECRET` | **Required in production** (≥32 chars) |
| `CRON_SECRET` | Protects `/api/cron/notifications` |
| `TED_LIVE_ENABLED=true` | Enable the TED Search API adapter (needs network access to api.ted.europa.eu) |
| `PLANS_CONFIG_JSON` | Set prices/limits per plan without code changes |
| `NEXT_PUBLIC_POSTHOG_KEY` / `_HOST` | Product analytics (EU host by default) |
| `TENDEROS_SEED=false`, `TENDEROS_DEMO_LOGIN=false` | Disable sample data / demo login |

## Tests
```bash
npm test             # unit tests: extraction, parsing, matching, decisions, compliance, permissions
npm run eval         # AI evaluation (deterministic engine) with quality gate
npm run test:rls     # applies the Postgres migration in PGlite and checks RLS tenant isolation
npm run test:e2e     # full browser workflow against a running server (BASE_URL, needs Playwright)
npm run lint         # TypeScript type-check
```
Results at handover: 19/19 unit tests, quality gate passed, RLS isolation verified, 50/50 E2E checks.

## Project layout
```
src/app            pages (App Router), server actions, API routes
src/lib/engine     deterministic engines: extraction, retrieval, matching, compliance, decision, proposal
src/lib/ai         provider abstraction (Anthropic/OpenAI SDKs), prompts (versioned), AI run log
src/lib/services   business workflows with tenant scoping
src/lib/sources    procurement source adapters (TED, Διαύγεια, ΚΗΜΔΗΣ, ΕΣΗΔΗΣ, manual, sample)
src/lib/eval       evaluation dataset and scorers
supabase/          production schema with RLS + isolation test
docs/              product, architecture, security, evaluation and business documentation
```

## Honest status
- **Works now:** the complete SME workflow in demo mode, end-to-end tested (see `docs/PRODUCT_REQUIREMENTS.md`).
- **Built but not live-verified:** TED adapter (development network blocked it); LLM paths (no API key available here — they fall back to the deterministic engine, and that fallback is tested).
- **Not yet connected:** Supabase runtime (schema provided and tested), payments, email delivery, OCR.
- **Accuracy:** evaluation numbers so far are in-sample. See `docs/AI_EVALUATION.md` before quoting any accuracy figure.

TenderOS provides decision support. It is not legal advice and never submits bids.
