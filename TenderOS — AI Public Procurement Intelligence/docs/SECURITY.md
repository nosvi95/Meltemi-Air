# Security & Privacy

## Controls implemented
| Area | Control | Location |
|---|---|---|
| Authentication | scrypt password hashing (N=16384); HMAC-SHA256 signed, httpOnly, SameSite=Lax session cookies (Secure in prod); `SESSION_SECRET` required in production | `src/lib/auth/password.ts`, `session.ts` |
| Authorisation | Six roles; permission matrix checked server-side in every action | `src/lib/auth/permissions.ts`, `requirePermission` |
| Tenant isolation | All reads/writes via `forOrg`/`getOwned`/`getVisibleTender`; Postgres RLS on every tenant table in production; retrieval restricted to org + tender | `src/lib/services/scope.ts`, migration |
| Cross-tenant AI leakage | Chunks, requirements and facts used in prompts are always filtered by the caller's org; no shared vector index across orgs without an org filter | `analysis.ts`, `match_chunks()` |
| File security | Magic-byte verification, extension allow-list, 25 MB limit, random storage keys under `<orgId>/`, path-traversal guard, downloads only via authenticated route with org check, `Content-Disposition: attachment`, `no-store` | `src/lib/db/files.ts`, `/api/files` |
| Input validation | zod schemas on every action; length limits | `src/app/actions/*` |
| Rate limiting | Login, signup, uploads, analysis, Q&A, drafting, sync, evaluation | `src/lib/security/rate-limit.ts` (in-process; use Redis in multi-instance prod) |
| Audit | Append-only audit log for auth, uploads, downloads, decisions, overrides, role changes, exports | `src/lib/security/audit.ts` |
| Secrets | AI keys only in server modules (`server-only` import guard); never sent to the client | `src/lib/ai/config.ts` |
| Headers | X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy | `next.config.ts` |
| Cron | Bearer `CRON_SECRET`, constant-time comparison | `/api/cron/notifications` |
| Errors | User-facing messages only; stack traces logged server-side | `src/lib/actions/result.ts` |

## GDPR
- **Lawful basis:** contract (service delivery). Analytics only with a configured PostHog key (EU host); text masking enabled.
- **Data minimisation:** AI run logs store input hashes, not inputs.
- **Rights:** JSON export of all organisation data (excluding password hashes); retention window for logs; deletion of documents removes the files and their pending extractions.
- **Processors:** AI providers (Anthropic/OpenAI, or a free OpenAI-compatible provider) under API terms. Free tiers can have weaker data-use terms (e.g. Gemini unpaid usage outside the EEA/UK/CH may be used to improve Google products); for confidential company documents prefer a paid tier or local Ollama; Supabase (EU region recommended); PostHog EU. A DPA is required with each before launch.

## Known gaps / to do before production
1. Multi-instance rate limiting (Redis/Upstash).
2. Content Security Policy header (currently not set, because Next.js inline scripts require a nonce setup).
3. MFA (available via Supabase Auth once migrated).
4. Malware scanning of uploads (e.g. ClamAV or a provider scan) before analysis.
5. Penetration test and DPIA.
6. Invited users receive a temporary password shown once to the admin; replace with an email magic link once email is configured.
