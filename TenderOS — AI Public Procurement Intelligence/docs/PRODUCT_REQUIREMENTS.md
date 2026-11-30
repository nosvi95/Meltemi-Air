# Product Requirements

Status key: ✅ built and tested in this repo · 🟡 built with a stated limitation · ⬜ proposed

## A. Company workspace
| Req | Status | Notes |
|---|---|---|
| Organisation onboarding (legal entity, ΑΦΜ validation, ΓΕΜΗ, sector, size, region) | ✅ | 3-step onboarding |
| Profile: services, CPV codes, operating regions, size, turnover, resources, preferences | ✅ | Versioned (`version` increments on change) |
| Credentials: certifications, projects, registrations, financials | ✅ | Manual entry = approved by the entering user |
| Upload company documents (PDF/DOCX/XLSX/TXT) | ✅ | Private storage, magic-byte check, 25 MB limit |
| AI extraction → **pending review** → human approve/reject/edit | ✅ | Quote-verified; heuristic fallback (ISO certs, turnover) |
| OCR for scanned PDFs | ⬜ | Currently reported as "no extractable text" |

## B. Tender discovery
| Req | Status | Notes |
|---|---|---|
| Search + filters: keyword, CPV (hierarchical), region, country, type, status, source, authority, value range, publication date, deadline range, duration | ✅ | |
| Sort by deadline / newest / value / match | ✅ | |
| Source-adapter architecture | ✅ | `src/lib/sources` |
| TED adapter | 🟡 | Built against the documented API; not verified live (network-restricted dev environment); disabled by default |
| Διαύγεια adapter | 🟡 | Registered; disabled until the API contract is verified |
| ΚΗΜΔΗΣ / ΕΣΗΔΗΣ | ✅ manual import | No public API confirmed; compliant manual import of notice + documents |
| Sample tenders clearly marked, can be hidden | ✅ | Fictional authorities, "SAMPLE" badge everywhere |

## C. AI tender matching
✅ Eight criteria (CPV, services text similarity, geography, size, financial, experience, certifications, deadline), each with a score, status, explanation, tender evidence (page and excerpt) and company evidence. Critical gaps cap the score at 45. A disclaimer separates fit from legal eligibility. User feedback (relevant / not relevant) is recorded.

## D. Document intelligence
✅ Extraction with page references, section detection, categories, mandatory/optional, thresholds (turnover, project value, years, guarantee %), deadlines and contradiction detection. RAG Q&A with citations; it answers "could not be verified" when the evidence is weak.
🟡 DOCX has no fixed pagination, so references use numbered "parts" (labelled as such).

## E. Eligibility & compliance
✅ Checklist from extracted requirements plus the Greek Law 4412/2016 baseline (labelled as template items). Each item has: description, mandatory flag, source reference, linked company document, status (6 states), responsible person, due date and comments. "Verified" requires an approver role and an attached document (enforced in code and by a DB constraint/trigger).

## F. Go / No-Go
✅ Seven factors including competition, which is explicitly neutral ("no reliable data"). Editable assumptions, expected value, preparation cost, history, and a human override with a mandatory reason (audited).

## G. Bid preparation
✅ Seven proposal sections drafted from approved facts only, with `[[INPUT REQUIRED: …]]` markers, a source list per section, requirement-to-response compliance matrix, versions with restore, assignments, comments, section approvals (blocked while inputs are missing), bid approval and Markdown export. AI redraft with a hallucination guard (numbers not found in the facts are flagged). Submission is only *recorded* — never automated.

## H. Calendar & notifications
✅ Month calendar (deadlines, tasks, document expiries, checklist due dates), tasks, in-app notifications with configurable reminder days, cron endpoint.
🟡 Email delivery: preferences are stored; sending requires an email provider key (not configured).

## I. Analytics
✅ Opportunities, matches, decisions, active and submitted bids, deadlines, hours, missing documents, outcomes. Win rate is shown only from recorded outcomes ("Not enough data" otherwise). AI usage and cost.

## Non-functional
- Six roles, permission matrix enforced server-side; org-level isolation (code + Postgres RLS) ✅
- Audit log ✅ · rate limiting ✅ · input validation (zod) ✅ · GDPR export & retention ✅
- Responsive down to 390 px with no horizontal scroll (tested) ✅
