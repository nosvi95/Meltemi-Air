import "server-only";
import crypto from "node:crypto";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import type { AiRun, AiService } from "@/lib/types";

export function hashInput(s: string) {
  return crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
}

/** Append-only AI audit trail (ai_runs). */
export function recordAiRun(run: Omit<AiRun, "id" | "createdAt">): AiRun {
  const full: AiRun = { ...run, id: newId(), createdAt: nowIso() };
  db().aiRuns.push(full);
  persist();
  return full;
}

export function heuristicRun(orgId: string, userId: string | undefined, service: AiService, input: string, summary: string, latencyMs: number, status: AiRun["status"] = "success", error?: string) {
  return recordAiRun({
    orgId, userId, service,
    promptVersion: "heuristic@1",
    provider: "heuristic",
    model: "tenderos-rules",
    inputHash: hashInput(input),
    outputSummary: summary,
    latencyMs, tokensIn: 0, tokensOut: 0, costUsd: 0,
    status, error,
  });
}
