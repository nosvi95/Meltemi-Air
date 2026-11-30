"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/context";
import { run, type ActionResult } from "@/lib/actions/result";
import { importManualTender, ManualTenderSchema, setPipeline, syncSources } from "@/lib/services/tenders";
import { deleteTenderDocument, uploadTenderDocument } from "@/lib/services/documents";
import { analyseTenderDocument, answerQuestion } from "@/lib/services/analysis";
import { matchFeedback, recordOutcome, runMatch } from "@/lib/services/workflow";
import { getOwned, getVisibleTender } from "@/lib/services/scope";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import { audit } from "@/lib/security/audit";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { track } from "@/lib/analytics/server";
import type { QaAnswer } from "@/lib/types";

const idOf = (fd: FormData, k = "tenderId") => z.string().min(1).max(100).parse(fd.get(k));

export async function importTenderAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("tender.import");
    const input = ManualTenderSchema.parse(Object.fromEntries([...fd.entries()].filter(([, v]) => v !== "")));
    const t = importManualTender(ctx.orgId, input);
    setPipeline(ctx.orgId, t.id, "evaluating");
    runMatch({ orgId: ctx.orgId, userId: ctx.user.id }, t.id);
    audit(ctx, "tender.import", "tender", t.id, { source: input.sourceKey, ref: input.externalId });
    return { ok: true, redirect: `/app/tenders/${t.id}/documents` };
  });
}

export async function pipelineAction(fd: FormData) {
  const ctx = await requirePermission("tender.pipeline");
  const tenderId = idOf(fd);
  const stage = z.enum(["watching", "evaluating", "preparing", "submitted", "dismissed", "none"]).parse(fd.get("pipeline"));
  setPipeline(ctx.orgId, tenderId, stage === "none" ? null : stage);
  audit(ctx, "tender.pipeline", "tender", tenderId, { stage });
  revalidatePath("/app", "layout");
}

export async function uploadTenderDocAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("documents.upload");
    enforceRateLimit(`upload:${ctx.user.id}`, 30, 60 * 60_000);
    const tenderId = idOf(fd);
    const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return { ok: false, error: "Choose at least one file." };
    const actor = { orgId: ctx.orgId, userId: ctx.user.id };
    const results: string[] = [];
    for (const f of files.slice(0, 10)) {
      const doc = await uploadTenderDocument(actor, tenderId, f);
      audit(ctx, "tender_document.upload", "tender_document", doc.id, { filename: doc.filename });
      track(ctx.user.id, "document_uploaded", { kind: "tender", mime: doc.mime });
      if (doc.status === "failed") { results.push(`${doc.filename}: ${doc.error}`); continue; }
      const a = await analyseTenderDocument(actor, doc.id);
      track(ctx.user.id, "ai_analysis_run", { service: "document_extraction", engine: a.engine });
      results.push(`${doc.filename}: ${a.requirements} requirements, ${a.issues} issue(s) flagged (${a.engine === "llm" ? "AI" : "deterministic"} engine)${a.ungrounded ? `, ${a.ungrounded} unverifiable AI item(s) discarded` : ""}${a.note ? `. ${a.note}` : ""}`);
    }
    runMatch(actor, tenderId);
    revalidatePath(`/app/tenders/${tenderId}`, "layout");
    return { ok: true, message: results.join(" · ") };
  });
}

export async function reanalyseDocAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("tender.analyse");
    enforceRateLimit(`analyse:${ctx.user.id}`, 20, 60 * 60_000);
    const docId = idOf(fd, "documentId");
    const actor = { orgId: ctx.orgId, userId: ctx.user.id };
    const a = await analyseTenderDocument(actor, docId);
    const doc = getOwned(db().tenderDocuments, ctx.orgId, docId);
    runMatch(actor, doc.tenderId);
    audit(ctx, "tender_document.analyse", "tender_document", docId, { engine: a.engine });
    revalidatePath(`/app/tenders/${doc.tenderId}`, "layout");
    return { ok: true, message: `Re-analysed: ${a.requirements} requirements (${a.engine === "llm" ? "AI" : "deterministic"} engine).${a.note ? ` ${a.note}` : ""}` };
  });
}

export async function deleteDocAction(fd: FormData) {
  const ctx = await requirePermission("documents.delete");
  const docId = idOf(fd, "documentId");
  const doc = getOwned(db().tenderDocuments, ctx.orgId, docId);
  deleteTenderDocument({ orgId: ctx.orgId, userId: ctx.user.id }, docId);
  audit(ctx, "tender_document.delete", "tender_document", docId);
  revalidatePath(`/app/tenders/${doc.tenderId}`, "layout");
}

export async function runMatchAction(fd: FormData) {
  const ctx = await requirePermission("tender.pipeline");
  const tenderId = idOf(fd);
  const m = runMatch({ orgId: ctx.orgId, userId: ctx.user.id }, tenderId);
  track(ctx.user.id, "match_computed", { score: m.score });
  revalidatePath(`/app/tenders/${tenderId}`, "layout");
}

export async function matchFeedbackAction(fd: FormData) {
  const ctx = await requirePermission("tender.pipeline");
  const tenderId = idOf(fd);
  const fb = z.enum(["accepted", "dismissed"]).parse(fd.get("feedback"));
  matchFeedback({ orgId: ctx.orgId, userId: ctx.user.id }, tenderId, fb);
  if (fb === "accepted") setPipeline(ctx.orgId, tenderId, "evaluating");
  track(ctx.user.id, "match_feedback", { feedback: fb });
  audit(ctx, "match.feedback", "tender", tenderId, { feedback: fb });
  revalidatePath("/app", "layout");
}

export async function askAction(_: { answer?: QaAnswer; error?: string; question?: string }, fd: FormData): Promise<{ answer?: QaAnswer; error?: string; question?: string }> {
  const r = await run(async () => {
    const ctx = await requirePermission("tender.pipeline");
    enforceRateLimit(`qa:${ctx.user.id}`, 40, 60 * 60_000);
    const tenderId = idOf(fd);
    const q = z.string().trim().min(3).max(500).parse(fd.get("question"));
    const answer = await answerQuestion({ orgId: ctx.orgId, userId: ctx.user.id }, tenderId, q);
    return { ok: true, data: { answer, question: q } };
  });
  return r.ok ? (r.data as { answer: QaAnswer; question: string }) : { error: r.error };
}

export async function reviewRequirementAction(fd: FormData) {
  const ctx = await requirePermission("tender.analyse");
  const id = idOf(fd, "requirementId");
  const decision = z.enum(["confirmed", "rejected", "unverified"]).parse(fd.get("verification"));
  const r = getOwned(db().requirements, ctx.orgId, id, "Requirement");
  r.verification = decision;
  persist();
  runMatch({ orgId: ctx.orgId, userId: ctx.user.id }, r.tenderId);
  audit(ctx, "requirement.review", "requirement", id, { decision });
  revalidatePath(`/app/tenders/${r.tenderId}`, "layout");
}

export async function addRequirementAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("tender.analyse");
    const tenderId = idOf(fd);
    getVisibleTender(ctx.orgId, tenderId);
    const input = z.object({
      text: z.string().trim().min(5).max(1000),
      category: z.enum(["eligibility", "financial", "technical", "experience", "certification", "guarantee", "submission", "deadline", "other"]),
      mandatory: z.string().optional(),
      page: z.coerce.number().int().min(1).optional(),
      reference: z.string().max(200).optional(),
    }).parse(Object.fromEntries(fd));
    db().requirements.push({
      id: newId(), orgId: ctx.orgId, tenderId, category: input.category, text: input.text, mandatory: input.mandatory === "on",
      evidence: { page: input.page, section: input.reference, excerpt: input.text, filename: "Added manually" },
      confidence: 1, verification: "confirmed", extractedBy: "manual", createdAt: nowIso(),
    });
    persist();
    runMatch({ orgId: ctx.orgId, userId: ctx.user.id }, tenderId);
    audit(ctx, "requirement.add", "tender", tenderId);
    revalidatePath(`/app/tenders/${tenderId}`, "layout");
    return { ok: true, message: "Requirement added." };
  });
}

export async function syncSourcesAction(_: ActionResult, _fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("org.manage");
    enforceRateLimit(`sync:${ctx.orgId}`, 6, 60 * 60_000);
    const results = await syncSources();
    audit(ctx, "sources.sync", "tender_sources", undefined, { results });
    revalidatePath("/app", "layout");
    return { ok: true, message: results.map((r) => `${r.source}: ${r.status} — ${r.message}`).join(" · ") || "No live adapters configured." };
  });
}

export async function outcomeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("outcome.record");
    const tenderId = idOf(fd);
    const outcome = z.enum(["won", "lost", "withdrawn", "pending"]).parse(fd.get("outcome"));
    const value = fd.get("awardedValue") ? z.coerce.number().min(0).parse(fd.get("awardedValue")) : undefined;
    recordOutcome({ orgId: ctx.orgId, userId: ctx.user.id }, tenderId, outcome, value);
    audit(ctx, "outcome.record", "tender", tenderId, { outcome });
    revalidatePath("/app", "layout");
    return { ok: true, message: "Outcome recorded." };
  });
}

export async function scoreAllAction(_: ActionResult, _fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("tender.pipeline");
    enforceRateLimit(`scoreall:${ctx.orgId}`, 10, 60 * 60_000);
    const { visibleTenders } = await import("@/lib/services/scope");
    const { matchAllVisible } = await import("@/lib/services/workflow");
    const ids = visibleTenders(ctx.orgId).filter((t) => t.status === "open").map((t) => t.id);
    matchAllVisible({ orgId: ctx.orgId, userId: ctx.user.id }, ids);
    revalidatePath("/app", "layout");
    return { ok: true, message: `Scored ${ids.length} open tenders against your current profile.` };
  });
}
