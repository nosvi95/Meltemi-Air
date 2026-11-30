"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/context";
import { can } from "@/lib/auth/permissions";
import { run, type ActionResult } from "@/lib/actions/result";
import * as W from "@/lib/services/workflow";
import { getOwned } from "@/lib/services/scope";
import { db, persist, nowIso } from "@/lib/db/store";
import { COMPLIANCE_STATUSES } from "@/lib/types";
import { audit } from "@/lib/security/audit";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { track } from "@/lib/analytics/server";
import { requireFeature } from "@/lib/billing/usage";

const str = (fd: FormData, k: string) => z.string().min(1).max(200).parse(fd.get(k));
const opt = (fd: FormData, k: string) => { const v = fd.get(k); return v === null || v === "" ? undefined : String(v); };
const actorOf = (ctx: { orgId: string; user: { id: string } }) => ({ orgId: ctx.orgId, userId: ctx.user.id });

// ─── Compliance ──────────────────────────────────────────────────────
export async function generateComplianceAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("compliance.edit");
    requireFeature(ctx.orgId, "compliance");
    const tenderId = str(fd, "tenderId");
    const r = W.generateCompliance(actorOf(ctx), tenderId);
    audit(ctx, "compliance.generate", "tender", tenderId, r);
    track(ctx.user.id, "compliance_generated", { items: r.total });
    revalidatePath(`/app/tenders/${tenderId}`, "layout");
    return { ok: true, message: `${r.added} item(s) added · ${r.total} total. Items already edited by your team were left unchanged.` };
  });
}

export async function updateComplianceAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("compliance.edit");
    const id = str(fd, "itemId");
    const status = opt(fd, "status");
    const item = W.updateComplianceItem({ ...actorOf(ctx), canVerify: can(ctx.role, "compliance.verify") }, id, {
      status: status ? z.enum(COMPLIANCE_STATUSES).parse(status) : undefined,
      assigneeId: fd.has("assigneeId") ? opt(fd, "assigneeId") ?? null : undefined,
      dueAt: fd.has("dueAt") ? opt(fd, "dueAt") ?? null : undefined,
      companyDocumentId: fd.has("companyDocumentId") ? opt(fd, "companyDocumentId") ?? null : undefined,
      comment: opt(fd, "comment"),
    });
    if (status === "verified") track(ctx.user.id, "compliance_item_verified");
    audit(ctx, "compliance.update", "compliance_item", id, { status });
    revalidatePath(`/app/tenders/${item.tenderId}/compliance`);
    return { ok: true, message: "Saved." };
  });
}

export async function addComplianceAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("compliance.edit");
    const tenderId = str(fd, "tenderId");
    const title = z.string().trim().min(3).max(200).parse(fd.get("title"));
    W.addComplianceItem(actorOf(ctx), tenderId, title, String(fd.get("description") ?? "").slice(0, 2000), fd.get("mandatory") === "on");
    revalidatePath(`/app/tenders/${tenderId}/compliance`);
    return { ok: true, message: "Item added." };
  });
}

// ─── Decisions ───────────────────────────────────────────────────────
const AssumptionsSchema = z.object({
  estimatedMarginPct: z.coerce.number().min(-50).max(100),
  preparationHours: z.coerce.number().min(0).max(5000),
  hourlyCost: z.coerce.number().min(0).max(1000),
  winProbabilityPct: z.coerce.number().min(0).max(100),
  availableCapacityPct: z.coerce.number().min(0).max(100),
});

export async function decisionAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("decision.create");
    const tenderId = str(fd, "tenderId");
    const a = AssumptionsSchema.parse(Object.fromEntries(fd));
    const dec = W.createDecision(actorOf(ctx), tenderId, a);
    audit(ctx, "decision.create", "tender", tenderId, { recommendation: dec.recommendation, score: dec.score });
    track(ctx.user.id, "decision_recorded", { recommendation: dec.recommendation });
    revalidatePath(`/app/tenders/${tenderId}`, "layout");
    return { ok: true, message: `Recommendation: ${dec.recommendation.replace("_", "-").toUpperCase()} (${dec.score}/100).` };
  });
}

export async function overrideAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("decision.override");
    const id = str(fd, "decisionId");
    const decision = z.enum(["go", "no_go", "investigate"]).parse(fd.get("decision"));
    const reason = z.string().trim().min(10, "Explain the reason for the override (min. 10 characters)").max(2000).parse(fd.get("reason"));
    const dec = W.overrideDecision(actorOf(ctx), id, decision, reason);
    audit(ctx, "decision.override", "decision", id, { decision, from: dec.recommendation });
    revalidatePath(`/app/tenders/${dec.tenderId}`, "layout");
    return { ok: true, message: "Override recorded." };
  });
}

// ─── Bids ────────────────────────────────────────────────────────────
export async function createBidAction(fd: FormData) {
  const ctx = await requirePermission("bid.edit");
  requireFeature(ctx.orgId, "bidWorkspace");
  const tenderId = str(fd, "tenderId");
  const bid = W.createBid(actorOf(ctx), tenderId);
  audit(ctx, "bid.create", "bid", bid.id);
  track(ctx.user.id, "bid_workspace_created");
  const { setPipeline } = await import("@/lib/services/tenders");
  setPipeline(ctx.orgId, tenderId, "preparing");
  const { redirect } = await import("next/navigation");
  redirect(`/app/bids/${bid.id}`);
}

export async function saveSectionAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("bid.edit");
    const s = W.saveSection(actorOf(ctx), str(fd, "sectionId"), String(fd.get("content") ?? ""), String(fd.get("note") ?? "").slice(0, 200));
    audit(ctx, "bid_section.save", "bid_section", s.id);
    revalidatePath(`/app/bids/${s.bidId}`);
    return { ok: true, message: "Saved as a new version." };
  });
}

export async function aiDraftAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("bid.edit");
    enforceRateLimit(`draft:${ctx.user.id}`, 20, 60 * 60_000);
    const sectionId = str(fd, "sectionId");
    const lang = z.enum(["el", "en"]).parse(fd.get("language") ?? "el");
    const r = await W.aiDraftSection(actorOf(ctx), sectionId, lang);
    const s = getOwned(db().bidSections, ctx.orgId, sectionId);
    audit(ctx, "bid_section.ai_draft", "bid_section", sectionId, { unsupported: r.unsupported.length });
    track(ctx.user.id, "ai_analysis_run", { service: "proposal_drafting" });
    revalidatePath(`/app/bids/${s.bidId}`);
    return { ok: true, message: r.unsupported.length ? `Draft generated. ${r.unsupported.length} figure(s) could not be traced to approved data and are flagged for review.` : "Draft generated from approved company data. Review before approval." };
  });
}

export async function sectionStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("bid.edit");
    const sectionId = str(fd, "sectionId");
    const status = z.enum(["draft", "in_review", "changes_requested", "approved"]).parse(fd.get("status"));
    W.setSectionStatus({ ...actorOf(ctx), canApprove: can(ctx.role, "bid.approve") }, sectionId, status, opt(fd, "note"));
    const s = getOwned(db().bidSections, ctx.orgId, sectionId);
    audit(ctx, "bid_section.status", "bid_section", sectionId, { status });
    revalidatePath(`/app/bids/${s.bidId}`);
    return { ok: true };
  });
}

export async function bidStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("bid.edit");
    const bidId = str(fd, "bidId");
    const status = z.enum(["draft", "in_review", "approved", "submitted_externally", "archived"]).parse(fd.get("status"));
    W.setBidStatus({ ...actorOf(ctx), canApprove: can(ctx.role, "bid.approve") }, bidId, status);
    audit(ctx, "bid.status", "bid", bidId, { status });
    revalidatePath("/app", "layout");
    return { ok: true, message: `Bid status: ${status.replace("_", " ")}.` };
  });
}

export async function commentAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("bid.edit");
    const sectionId = str(fd, "sectionId");
    W.addBidComment(actorOf(ctx), sectionId, z.string().trim().min(1).max(4000).parse(fd.get("text")));
    revalidatePath(`/app/bids/${getOwned(db().bidSections, ctx.orgId, sectionId).bidId}`);
    return { ok: true };
  });
}

export async function resolveCommentAction(fd: FormData) {
  const ctx = await requirePermission("bid.edit");
  const id = str(fd, "commentId");
  W.resolveBidComment(actorOf(ctx), id);
  revalidatePath(`/app/bids/${getOwned(db().bidComments, ctx.orgId, id).bidId}`);
}

export async function assignSectionAction(fd: FormData) {
  const ctx = await requirePermission("bid.edit");
  const sectionId = str(fd, "sectionId");
  W.assignSection(actorOf(ctx), sectionId, opt(fd, "assigneeId") ?? null);
  revalidatePath(`/app/bids/${getOwned(db().bidSections, ctx.orgId, sectionId).bidId}`);
}

export async function restoreVersionAction(fd: FormData) {
  const ctx = await requirePermission("bid.edit");
  const s = W.restoreVersion(actorOf(ctx), str(fd, "versionId"));
  revalidatePath(`/app/bids/${s.bidId}`);
}

export async function logTimeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("bid.edit");
    const bidId = str(fd, "bidId");
    const hours = z.coerce.number().min(0.25).max(24).parse(fd.get("hours"));
    W.logTime(actorOf(ctx), bidId, Math.round(hours * 60), opt(fd, "note"));
    revalidatePath(`/app/bids/${bidId}`);
    return { ok: true, message: `Logged ${hours}h.` };
  });
}

// ─── Tasks & notifications ───────────────────────────────────────────
export async function createTaskAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("tasks.edit");
    W.createTask(actorOf(ctx), {
      title: z.string().trim().min(2).max(300).parse(fd.get("title")),
      tenderId: opt(fd, "tenderId"), bidId: opt(fd, "bidId"), assigneeId: opt(fd, "assigneeId"), dueAt: opt(fd, "dueAt"),
    });
    revalidatePath("/app", "layout");
    return { ok: true, message: "Task created." };
  });
}

export async function taskStatusAction(fd: FormData) {
  const ctx = await requirePermission("tasks.edit");
  W.updateTask(actorOf(ctx), str(fd, "taskId"), z.enum(["todo", "in_progress", "done"]).parse(fd.get("status")));
  revalidatePath("/app", "layout");
}

export async function markNotificationsReadAction() {
  const { getOrgContext } = await import("@/lib/auth/context");
  const ctx = await getOrgContext();
  if (!ctx) return;
  for (const n of db().notifications) if (n.orgId === ctx.orgId && n.userId === ctx.user.id && !n.readAt) n.readAt = nowIso();
  persist();
  revalidatePath("/app", "layout");
}
