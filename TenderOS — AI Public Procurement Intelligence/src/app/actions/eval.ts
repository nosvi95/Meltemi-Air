"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/context";
import { run, type ActionResult } from "@/lib/actions/result";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { runHeuristicEval, scoreExtraction } from "@/lib/eval/run";
import { SAMPLE_DOC_PAGES } from "@/lib/seed/sample-document";
import { llmAvailable } from "@/lib/ai/config";
import { llmExtract } from "@/lib/services/analysis";
import { detectContradictions } from "@/lib/engine/extract";
import { audit } from "@/lib/security/audit";

/** Runs the evaluation suite. The AI engine is only evaluated on explicit request because it costs tokens. */
export async function runEvalAction(_: ActionResult, _fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("org.manage");
    enforceRateLimit(`eval:${ctx.orgId}`, 5, 60 * 60_000);
    const h = runHeuristicEval();
    db().aiEvaluations.push({ id: newId(), dataset: "sample-tender-v1", service: "document_extraction", engine: "heuristic", metrics: h.metrics, cases: h.cases, createdAt: nowIso() });
    let llmNote = "AI engine not evaluated (no provider configured).";
    if (llmAvailable()) {
      const pages = SAMPLE_DOC_PAGES.map((text, i) => ({ page: i + 1, text }));
      const started = Date.now();
      const before = db().aiRuns.length;
      const r = await llmExtract({ orgId: ctx.orgId, userId: ctx.user.id }, pages, { id: "eval", filename: "sample" });
      const s = scoreExtraction(pages, r.drafts, detectContradictions(r.drafts));
      const runs = db().aiRuns.slice(before);
      const { missed, ...metrics } = s;
      db().aiEvaluations.push({
        id: newId(), dataset: "sample-tender-v1", service: "document_extraction", engine: runs[0]?.model ?? "llm",
        metrics: { ...metrics, ungrounded_discarded: r.ungrounded, latency_ms: Date.now() - started, cost_usd: Math.round(runs.reduce((a, x) => a + x.costUsd, 0) * 10000) / 10000 },
        cases: pages.length, createdAt: nowIso(),
      });
      llmNote = `AI engine F1 ${s.extraction_f1}, ${r.ungrounded} ungrounded item(s) discarded${missed.length ? `, missed: ${missed.join(", ")}` : ""}.`;
    }
    persist();
    audit(ctx, "ai.evaluation_run", "ai_evaluations");
    revalidatePath("/app/settings");
    return { ok: true, message: `Deterministic engine F1 ${h.metrics.extraction_f1}, retrieval hit@3 ${h.metrics.retrieval_hit_at_3}. ${llmNote}` };
  });
}
