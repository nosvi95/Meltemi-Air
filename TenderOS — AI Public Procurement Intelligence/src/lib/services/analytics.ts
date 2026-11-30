import "server-only";
import { db } from "@/lib/db/store";
import { forOrg } from "./scope";

/** Organisation analytics. Win rate is only reported when real outcomes exist. */
export function orgAnalytics(orgId: string) {
  const d = db();
  const matches = forOrg(d.matches, orgId);
  const decisions = forOrg(d.decisions, orgId);
  const latestByTender = new Map<string, (typeof decisions)[number]>();
  for (const x of decisions.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) latestByTender.set(x.tenderId, x);
  const finalDecision = (x: (typeof decisions)[number]) => x.override?.decision ?? x.recommendation;
  const outcomes = forOrg(d.outcomes, orgId);
  const decided = outcomes.filter((o) => o.outcome === "won" || o.outcome === "lost");
  const won = decided.filter((o) => o.outcome === "won");
  const compliance = forOrg(d.compliance, orgId);
  const minutes = forOrg(d.timeEntries, orgId).reduce((s, t) => s + t.minutes, 0);
  const now = new Date().toISOString();
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const pipeline = forOrg(d.pipeline, orgId);
  const trackedIds = new Set(pipeline.filter((p) => p.pipeline !== "dismissed").map((p) => p.tenderId));
  const aiRuns = forOrg(d.aiRuns, orgId);
  return {
    opportunitiesDiscovered: d.tenders.filter((t) => t.ownerOrgId === null || t.ownerOrgId === orgId).length,
    sampleOpportunities: d.tenders.filter((t) => t.isSample).length,
    tendersMatched: matches.length,
    strongMatches: matches.filter((m) => m.band === "strong").length,
    matchAccepted: matches.filter((m) => m.feedback === "accepted").length,
    matchDismissed: matches.filter((m) => m.feedback === "dismissed").length,
    decisions: {
      go: [...latestByTender.values()].filter((x) => finalDecision(x) === "go").length,
      no_go: [...latestByTender.values()].filter((x) => finalDecision(x) === "no_go").length,
      investigate: [...latestByTender.values()].filter((x) => finalDecision(x) === "investigate").length,
      overridden: [...latestByTender.values()].filter((x) => x.override).length,
    },
    activeBids: forOrg(d.bids, orgId).filter((b) => b.status !== "archived" && b.status !== "submitted_externally").length,
    submitted: pipeline.filter((p) => p.pipeline === "submitted").length,
    upcomingDeadlines: d.tenders.filter((t) => trackedIds.has(t.id) && t.deadlineAt && t.deadlineAt >= now && t.deadlineAt <= in30).length,
    hoursPreparing: Math.round((minutes / 60) * 10) / 10,
    missingDocs: compliance.filter((c) => c.status === "missing" || c.status === "needs_update").length,
    complianceTotal: compliance.length,
    complianceVerified: compliance.filter((c) => c.status === "verified").length,
    outcomes: { won: won.length, lost: decided.length - won.length, pending: outcomes.filter((o) => o.outcome === "pending").length, withdrawn: outcomes.filter((o) => o.outcome === "withdrawn").length },
    winRate: decided.length >= 1 ? won.length / decided.length : null,
    winRateSample: decided.length,
    awardedValue: won.reduce((s, o) => s + (o.awardedValue ?? 0), 0),
    ai: {
      runs: aiRuns.length,
      llmRuns: aiRuns.filter((r) => r.provider !== "heuristic").length,
      costUsd: aiRuns.reduce((s, r) => s + r.costUsd, 0),
      avgLatencyMs: aiRuns.length ? Math.round(aiRuns.reduce((s, r) => s + r.latencyMs, 0) / aiRuns.length) : 0,
      errors: aiRuns.filter((r) => r.status !== "success").length,
    },
  };
}
