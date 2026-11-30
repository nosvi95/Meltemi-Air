import "server-only";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import type { BidDecision, BidSection, ComplianceStatus, DecisionAssumptions, Recommendation, TenderMatch } from "@/lib/types";
import { computeMatch } from "@/lib/engine/matching";
import { assessEligibility, generateChecklist } from "@/lib/engine/compliance";
import { computeDecision } from "@/lib/engine/decision";
import { approvedFacts, draftSectionTemplate, SECTION_TEMPLATES, unsupportedClaims } from "@/lib/engine/proposal";
import { generateJson } from "@/lib/ai/providers";
import { llmAvailable } from "@/lib/ai/config";
import { PROMPTS } from "@/lib/ai/prompts";
import { hashInput, recordAiRun } from "@/lib/ai/runs";
import { consume } from "@/lib/billing/usage";
import { z } from "zod";
import { forOrg, getOwned, getVisibleTender, NotFoundError } from "./scope";

interface Actor { orgId: string; userId: string }

export function getProfile(orgId: string) {
  const p = db().profiles.find((x) => x.orgId === orgId);
  if (!p) throw new NotFoundError("Company profile");
  return p;
}

// ─── Matching ────────────────────────────────────────────────────────
export function runMatch(actor: Actor, tenderId: string): TenderMatch {
  const d = db();
  const tender = getVisibleTender(actor.orgId, tenderId);
  const result = computeMatch({
    tender,
    profile: getProfile(actor.orgId),
    capabilities: forOrg(d.capabilities, actor.orgId),
    requirements: forOrg(d.requirements, actor.orgId).filter((r) => r.tenderId === tenderId && r.verification !== "rejected"),
  });
  const prev = d.matches.find((m) => m.orgId === actor.orgId && m.tenderId === tenderId);
  const match: TenderMatch = { ...result, id: prev?.id ?? newId(), orgId: actor.orgId, computedAt: nowIso(), feedback: prev?.feedback, feedbackAt: prev?.feedbackAt };
  d.matches = d.matches.filter((m) => m !== prev);
  d.matches.push(match);

  const reqs = forOrg(d.requirements, actor.orgId).filter((r) => r.tenderId === tenderId);
  const elig = assessEligibility(reqs, forOrg(d.capabilities, actor.orgId), getProfile(actor.orgId).annualTurnover);
  d.eligibility = d.eligibility.filter((e) => !(e.orgId === actor.orgId && e.tenderId === tenderId));
  d.eligibility.push({ id: newId(), orgId: actor.orgId, tenderId, items: elig, createdAt: nowIso() });
  persist();
  return match;
}

/** Batch matching for discovery (cheap, deterministic, no AI quota). */
export function matchAllVisible(actor: Actor, tenderIds: string[]) {
  for (const id of tenderIds) runMatch(actor, id);
}

export function matchFeedback(actor: Actor, tenderId: string, feedback: "accepted" | "dismissed") {
  const m = db().matches.find((x) => x.orgId === actor.orgId && x.tenderId === tenderId);
  if (!m) throw new NotFoundError("Match");
  m.feedback = feedback;
  m.feedbackAt = nowIso();
  persist();
}

// ─── Compliance ──────────────────────────────────────────────────────
export function generateCompliance(actor: Actor, tenderId: string) {
  const d = db();
  const tender = getVisibleTender(actor.orgId, tenderId);
  const reqs = forOrg(d.requirements, actor.orgId).filter((r) => r.tenderId === tenderId);
  const items = generateChecklist(reqs, forOrg(d.companyDocuments, actor.orgId), tender.deadlineAt);
  const existing = forOrg(d.compliance, actor.orgId).filter((c) => c.tenderId === tenderId);
  let added = 0;
  for (const it of items) {
    const prev = existing.find((e) => (it.requirementId && e.requirementId === it.requirementId) || (!it.requirementId && e.title === it.title));
    if (prev) {
      // Never overwrite human work; only fill in a document suggestion if none is set.
      if (!prev.companyDocumentId && it.companyDocumentId && prev.status === "missing") { prev.companyDocumentId = it.companyDocumentId; prev.status = it.status; }
      continue;
    }
    d.compliance.push({ ...it, id: newId(), orgId: actor.orgId, tenderId, comments: [], createdAt: nowIso(), updatedAt: nowIso() });
    added++;
  }
  persist();
  return { added, total: existing.length + added };
}

export function updateComplianceItem(actor: Actor & { canVerify: boolean }, id: string, patch: { status?: ComplianceStatus; assigneeId?: string | null; dueAt?: string | null; companyDocumentId?: string | null; comment?: string }) {
  const d = db();
  const item = getOwned(d.compliance, actor.orgId, id, "Checklist item");
  if (patch.status) {
    if (patch.status === "verified" && !actor.canVerify) throw new Error("Only owners, administrators and procurement managers can mark items as verified.");
    if (patch.status === "verified" && !item.companyDocumentId && item.category !== "proposal" && item.category !== "declaration") {
      throw new Error("Attach the supporting company document before marking this item as verified.");
    }
    item.status = patch.status;
    if (patch.status === "verified") { item.verifiedBy = actor.userId; item.verifiedAt = nowIso(); }
    else { item.verifiedBy = undefined; item.verifiedAt = undefined; }
  }
  if (patch.assigneeId !== undefined) {
    if (patch.assigneeId && !d.members.some((m) => m.orgId === actor.orgId && m.userId === patch.assigneeId)) throw new Error("Assignee is not a member of this organisation.");
    item.assigneeId = patch.assigneeId ?? undefined;
    if (patch.assigneeId && patch.assigneeId !== actor.userId) notify(actor.orgId, patch.assigneeId, "assignment", "Checklist item assigned to you", item.title, `/app/tenders/${item.tenderId}/compliance`);
  }
  if (patch.dueAt !== undefined) item.dueAt = patch.dueAt ? new Date(patch.dueAt).toISOString() : undefined;
  if (patch.companyDocumentId !== undefined) {
    if (patch.companyDocumentId) getOwned(d.companyDocuments, actor.orgId, patch.companyDocumentId, "Document");
    item.companyDocumentId = patch.companyDocumentId ?? undefined;
    if (item.companyDocumentId && (item.status === "missing" || item.status === "not_started")) item.status = "under_review";
  }
  if (patch.comment?.trim()) item.comments.push({ id: newId(), userId: actor.userId, text: patch.comment.trim().slice(0, 2000), createdAt: nowIso() });
  item.updatedAt = nowIso();
  persist();
  return item;
}

export function addComplianceItem(actor: Actor, tenderId: string, title: string, description: string, mandatory: boolean) {
  getVisibleTender(actor.orgId, tenderId);
  const item = { id: newId(), orgId: actor.orgId, tenderId, title, description, category: "other" as const, mandatory, status: "not_started" as const, comments: [], createdAt: nowIso(), updatedAt: nowIso() };
  db().compliance.push(item);
  persist();
  return item;
}

// ─── Go / No-Go ──────────────────────────────────────────────────────
export function createDecision(actor: Actor, tenderId: string, assumptions: DecisionAssumptions): BidDecision {
  const d = db();
  const tender = getVisibleTender(actor.orgId, tenderId);
  const match = d.matches.find((m) => m.orgId === actor.orgId && m.tenderId === tenderId);
  const compliance = forOrg(d.compliance, actor.orgId).filter((c) => c.tenderId === tenderId);
  const r = computeDecision(tender, match, compliance, assumptions);
  const dec: BidDecision = { ...r, id: newId(), orgId: actor.orgId, tenderId, assumptions, createdBy: actor.userId, createdAt: nowIso() };
  d.decisions.push(dec);
  persist();
  return dec;
}

export function overrideDecision(actor: Actor, decisionId: string, decision: Recommendation, reason: string) {
  const dec = getOwned(db().decisions, actor.orgId, decisionId, "Decision");
  dec.override = { decision, reason: reason.slice(0, 2000), by: actor.userId, at: nowIso() };
  persist();
  return dec;
}

export function latestDecision(orgId: string, tenderId: string) {
  return forOrg(db().decisions, orgId).filter((x) => x.tenderId === tenderId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

// ─── Bid preparation ─────────────────────────────────────────────────
export function createBid(actor: Actor, tenderId: string) {
  const d = db();
  const tender = getVisibleTender(actor.orgId, tenderId);
  const existing = d.bids.find((b) => b.orgId === actor.orgId && b.tenderId === tenderId && b.status !== "archived");
  if (existing) return existing;
  const org = d.organisations.find((o) => o.id === actor.orgId)!;
  const profile = getProfile(actor.orgId);
  const caps = forOrg(d.capabilities, actor.orgId);
  const reqs = forOrg(d.requirements, actor.orgId).filter((r) => r.tenderId === tenderId && r.verification !== "rejected");
  const bid = { id: newId(), orgId: actor.orgId, tenderId, name: `Bid — ${tender.title.slice(0, 80)}`, status: "draft" as const, ownerId: actor.userId, createdAt: nowIso(), updatedAt: nowIso() };
  d.bids.push(bid);
  SECTION_TEMPLATES.forEach((t, i) => {
    const draft = draftSectionTemplate(t.key, tender, org, profile, caps, reqs);
    const section: BidSection = { ...draft, id: newId(), orgId: actor.orgId, bidId: bid.id, order: i, status: "draft", updatedAt: nowIso() };
    d.bidSections.push(section);
    d.bidVersions.push({ id: newId(), orgId: actor.orgId, bidId: bid.id, sectionId: section.id, content: section.content, note: "Initial draft from approved company data (template engine)", createdBy: actor.userId, createdAt: nowIso() });
  });
  persist();
  return bid;
}

export function saveSection(actor: Actor, sectionId: string, content: string, note: string) {
  const d = db();
  const s = getOwned(d.bidSections, actor.orgId, sectionId, "Section");
  if (s.content === content) return s;
  s.content = content.slice(0, 100_000);
  s.missingInputs = [...new Set((content.match(/\[\[INPUT REQUIRED:([^\]]*)\]\]/g) ?? []).map((m) => m.replace(/^\[\[INPUT REQUIRED:\s*|\]\]$/g, "")))];
  if (s.status === "approved") s.status = "draft"; // edits invalidate approval
  s.updatedAt = nowIso();
  d.bidVersions.push({ id: newId(), orgId: actor.orgId, bidId: s.bidId, sectionId, content: s.content, note: note || "Edited", createdBy: actor.userId, createdAt: nowIso() });
  touchBid(actor.orgId, s.bidId);
  persist();
  return s;
}

const DraftZ = z.object({ content: z.string(), used_fact_ids: z.array(z.string()), missing_inputs: z.array(z.string()) });
const DRAFT_SCHEMA = {
  type: "object", additionalProperties: false, required: ["content", "used_fact_ids", "missing_inputs"],
  properties: { content: { type: "string", description: "Markdown section body" }, used_fact_ids: { type: "array", items: { type: "string" } }, missing_inputs: { type: "array", items: { type: "string" } } },
};

/** AI-assisted redraft of one section, constrained to approved facts and validated afterwards. */
export async function aiDraftSection(actor: Actor, sectionId: string, language: "el" | "en") {
  if (!llmAvailable()) throw new Error("No AI provider is configured. The template draft is built from approved company data only; configure ANTHROPIC_API_KEY or OPENAI_API_KEY to enable AI drafting.");
  const d = db();
  const s = getOwned(d.bidSections, actor.orgId, sectionId, "Section");
  const bid = getOwned(d.bids, actor.orgId, s.bidId, "Bid");
  const tender = getVisibleTender(actor.orgId, bid.tenderId);
  const org = d.organisations.find((o) => o.id === actor.orgId)!;
  const facts = approvedFacts(org, getProfile(actor.orgId), forOrg(d.capabilities, actor.orgId));
  const reqs = forOrg(d.requirements, actor.orgId).filter((r) => s.requirementIds.includes(r.id));
  consume(actor.orgId, "ai_analyses");
  const user = [
    `SECTION: ${s.title}`, `LANGUAGE: ${language === "el" ? "Greek" : "English"}`,
    `TENDER: ${tender.title} — ${tender.authority}\n${tender.description}`,
    `APPROVED_COMPANY_FACTS:\n${facts.map((f) => `- id=${f.id} | ${f.label}: ${f.text}`).join("\n")}`,
    `TENDER_REQUIREMENTS:\n${reqs.map((r) => `- (p.${r.evidence.page}) ${r.text}`).join("\n") || "none extracted"}`,
    `CURRENT_DRAFT:\n${s.content}`,
  ].join("\n\n");
  const r = await generateJson({ system: PROMPTS.proposal_drafting.system, user, schema: DRAFT_SCHEMA, schemaName: "proposal_section", maxTokens: 8000 });
  const parsed = DraftZ.parse(r.data);
  const factIds = new Set(facts.map((f) => f.id));
  const used = parsed.used_fact_ids.filter((id) => factIds.has(id));
  const grounding = [facts.map((f) => f.text).join(" "), tender.title, tender.description, reqs.map((x) => x.text).join(" ")].join(" ");
  const unsupported = unsupportedClaims(parsed.content, grounding);
  recordAiRun({ orgId: actor.orgId, userId: actor.userId, service: "proposal_drafting", promptVersion: PROMPTS.proposal_drafting.version, provider: r.provider, model: r.model, inputHash: hashInput(user), outputSummary: `${parsed.content.length} chars, ${unsupported.length} unsupported`, latencyMs: r.latencyMs, tokensIn: r.tokensIn, tokensOut: r.tokensOut, costUsd: r.costUsd, status: "success" });
  s.content = parsed.content;
  s.sources = [...used.map((id) => { const f = facts.find((x) => x.id === id)!; return { type: f.type, id: f.id.replace(/^capability:/, ""), label: f.label }; }), ...s.sources.filter((x) => x.type === "tender_requirement")];
  s.missingInputs = [...new Set([...parsed.missing_inputs, ...unsupported.map((u) => `Verify figure "${u}" — not found in approved company data`)])];
  s.status = "draft";
  s.updatedAt = nowIso();
  d.bidVersions.push({ id: newId(), orgId: actor.orgId, bidId: bid.id, sectionId: s.id, content: s.content, note: `AI draft (${r.model}, ${PROMPTS.proposal_drafting.version})`, createdBy: actor.userId, createdAt: nowIso() });
  persist();
  return { unsupported };
}

export function setSectionStatus(actor: Actor & { canApprove: boolean }, sectionId: string, status: BidSection["status"], note?: string) {
  const d = db();
  const s = getOwned(d.bidSections, actor.orgId, sectionId, "Section");
  if ((status === "approved" || status === "changes_requested") && !actor.canApprove) throw new Error("Only owners, administrators and procurement managers can approve sections.");
  if (status === "approved" && s.missingInputs.length) throw new Error(`Resolve ${s.missingInputs.length} missing input(s) before approving.`);
  s.status = status;
  s.updatedAt = nowIso();
  if (status === "approved" || status === "changes_requested") {
    d.bidApprovals.push({ id: newId(), orgId: actor.orgId, bidId: s.bidId, sectionId, userId: actor.userId, decision: status, note, createdAt: nowIso() });
  }
  touchBid(actor.orgId, s.bidId);
  persist();
}

export function setBidStatus(actor: Actor & { canApprove: boolean }, bidId: string, status: "draft" | "in_review" | "approved" | "submitted_externally" | "archived") {
  const d = db();
  const bid = getOwned(d.bids, actor.orgId, bidId, "Bid");
  const sections = forOrg(d.bidSections, actor.orgId).filter((s) => s.bidId === bidId);
  if ((status === "approved" || status === "submitted_externally") && !actor.canApprove) throw new Error("Only approvers can approve a bid.");
  if (status === "approved" && sections.some((s) => s.status !== "approved")) throw new Error("All sections must be approved before the bid can be approved.");
  if (status === "submitted_externally" && bid.status !== "approved") throw new Error("Approve the bid before recording that it was submitted on ΕΣΗΔΗΣ.");
  bid.status = status;
  bid.updatedAt = nowIso();
  if (status === "submitted_externally") {
    d.pipeline = d.pipeline.filter((p) => !(p.orgId === actor.orgId && p.tenderId === bid.tenderId));
    d.pipeline.push({ id: newId(), orgId: actor.orgId, tenderId: bid.tenderId, pipeline: "submitted", updatedAt: nowIso() });
    if (!d.outcomes.some((o) => o.orgId === actor.orgId && o.tenderId === bid.tenderId)) {
      d.outcomes.push({ id: newId(), orgId: actor.orgId, tenderId: bid.tenderId, outcome: "pending", recordedBy: actor.userId, recordedAt: nowIso() });
    }
  }
  persist();
}

function touchBid(orgId: string, bidId: string) {
  const b = db().bids.find((x) => x.id === bidId && x.orgId === orgId);
  if (b) b.updatedAt = nowIso();
}

export function addBidComment(actor: Actor, sectionId: string, text: string) {
  const d = db();
  const s = getOwned(d.bidSections, actor.orgId, sectionId, "Section");
  d.bidComments.push({ id: newId(), orgId: actor.orgId, bidId: s.bidId, sectionId, userId: actor.userId, text: text.slice(0, 4000), resolved: false, createdAt: nowIso() });
  persist();
}

export function resolveBidComment(actor: Actor, commentId: string) {
  const c = getOwned(db().bidComments, actor.orgId, commentId, "Comment");
  c.resolved = true;
  persist();
}

export function assignSection(actor: Actor, sectionId: string, assigneeId: string | null) {
  const d = db();
  const s = getOwned(d.bidSections, actor.orgId, sectionId, "Section");
  if (assigneeId && !d.members.some((m) => m.orgId === actor.orgId && m.userId === assigneeId)) throw new Error("Assignee is not a member of this organisation.");
  s.assigneeId = assigneeId ?? undefined;
  if (assigneeId && assigneeId !== actor.userId) notify(actor.orgId, assigneeId, "assignment", "Proposal section assigned to you", s.title, `/app/bids/${s.bidId}`);
  persist();
}

export function restoreVersion(actor: Actor, versionId: string) {
  const v = getOwned(db().bidVersions, actor.orgId, versionId, "Version");
  return saveSection(actor, v.sectionId, v.content, `Restored version from ${v.createdAt.slice(0, 16).replace("T", " ")}`);
}

export function logTime(actor: Actor, bidId: string, minutes: number, note?: string) {
  getOwned(db().bids, actor.orgId, bidId, "Bid");
  db().timeEntries.push({ id: newId(), orgId: actor.orgId, bidId, userId: actor.userId, minutes, date: nowIso(), note });
  persist();
}

export function recordOutcome(actor: Actor, tenderId: string, outcome: "won" | "lost" | "withdrawn" | "pending", awardedValue?: number) {
  const d = db();
  getVisibleTender(actor.orgId, tenderId);
  d.outcomes = d.outcomes.filter((o) => !(o.orgId === actor.orgId && o.tenderId === tenderId));
  d.outcomes.push({ id: newId(), orgId: actor.orgId, tenderId, outcome, awardedValue, recordedBy: actor.userId, recordedAt: nowIso() });
  persist();
}

// ─── Tasks & notifications ───────────────────────────────────────────
export function createTask(actor: Actor, input: { title: string; tenderId?: string; bidId?: string; assigneeId?: string; dueAt?: string }) {
  const d = db();
  if (input.tenderId) getVisibleTender(actor.orgId, input.tenderId);
  if (input.assigneeId && !d.members.some((m) => m.orgId === actor.orgId && m.userId === input.assigneeId)) throw new Error("Assignee is not a member of this organisation.");
  const t = { id: newId(), orgId: actor.orgId, title: input.title.slice(0, 300), tenderId: input.tenderId, bidId: input.bidId, assigneeId: input.assigneeId, dueAt: input.dueAt ? new Date(input.dueAt).toISOString() : undefined, status: "todo" as const, createdBy: actor.userId, createdAt: nowIso() };
  d.tasks.push(t);
  if (t.assigneeId && t.assigneeId !== actor.userId) notify(actor.orgId, t.assigneeId, "assignment", "New task assigned to you", t.title, "/app/calendar");
  persist();
  return t;
}

export function updateTask(actor: Actor, id: string, status: "todo" | "in_progress" | "done") {
  const t = getOwned(db().tasks, actor.orgId, id, "Task");
  t.status = status;
  persist();
}

export function notify(orgId: string, userId: string, kind: "deadline" | "document_expiry" | "assignment" | "status" | "system", title: string, body: string, link?: string, dedupeKey?: string) {
  const d = db();
  if (dedupeKey && d.notifications.some((n) => n.orgId === orgId && n.userId === userId && n.dedupeKey === dedupeKey)) return;
  d.notifications.push({ id: newId(), orgId, userId, kind, title, body, link, dedupeKey, createdAt: nowIso() });
}

/**
 * Generates deadline and document-expiry reminders (idempotent via dedupe keys).
 * Called lazily on dashboard load and by /api/cron/notifications.
 */
export function generateReminders(orgId: string, now = new Date()) {
  const d = db();
  const members = d.members.filter((m) => m.orgId === orgId && m.status === "active");
  const tracked = forOrg(d.pipeline, orgId).filter((p) => ["watching", "evaluating", "preparing"].includes(p.pipeline));
  for (const p of tracked) {
    const t = d.tenders.find((x) => x.id === p.tenderId);
    if (!t?.deadlineAt) continue;
    const days = Math.ceil((new Date(t.deadlineAt).getTime() - now.getTime()) / 86_400_000);
    for (const m of members) {
      const prefs = d.notificationPrefs.find((x) => x.userId === m.userId && x.orgId === orgId);
      const marks = prefs?.deadlineReminderDays ?? [14, 7, 3, 1];
      const mark = marks.filter((x) => days >= 0 && days <= x).sort((a, b) => a - b)[0];
      if (mark !== undefined) notify(orgId, m.userId, "deadline", `Deadline in ${days} day${days === 1 ? "" : "s"}`, t.title, `/app/tenders/${t.id}`, `deadline:${t.id}:${mark}`);
    }
  }
  for (const doc of forOrg(d.companyDocuments, orgId)) {
    if (!doc.expiresAt) continue;
    const days = Math.ceil((new Date(doc.expiresAt).getTime() - now.getTime()) / 86_400_000);
    if (days <= 30) {
      for (const m of members.filter((x) => ["owner", "admin", "procurement_manager"].includes(x.role))) {
        notify(orgId, m.userId, "document_expiry", days < 0 ? "Company document expired" : `Company document expires in ${days} days`, doc.title, "/app/company/documents", `expiry:${doc.id}:${days < 0 ? "expired" : "30"}`);
      }
    }
  }
  persist();
}
