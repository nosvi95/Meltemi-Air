import { requireOrg } from "@/lib/auth/context";
import { orgAnalytics } from "@/lib/services/analytics";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { hasFeature } from "@/lib/billing/usage";
import { Card, CardHeader, Notice, PageHeader, Stat, Table, Td, Th } from "@/components/ui/primitives";
import { fmtEUR } from "@/lib/utils";

export const metadata = { title: "Analytics" };

export default async function Analytics() {
  const ctx = await requireOrg();
  const a = orgAnalytics(ctx.orgId);
  const d = db();
  const advanced = hasFeature(ctx.orgId, "advancedAnalytics");
  const funnel = [
    ["Opportunities available", a.opportunitiesDiscovered],
    ["Scored against profile", a.tendersMatched],
    ["Strong fit", a.strongMatches],
    ["Go decisions", a.decisions.go],
    ["Bids in preparation", a.activeBids],
    ["Submitted", a.submitted],
  ] as const;
  const max = Math.max(1, ...funnel.map((f) => f[1]));
  const byMonth = new Map<string, { won: number; lost: number }>();
  for (const o of forOrg(d.outcomes, ctx.orgId)) {
    if (o.outcome !== "won" && o.outcome !== "lost") continue;
    const k = o.recordedAt.slice(0, 7);
    const row = byMonth.get(k) ?? { won: 0, lost: 0 };
    row[o.outcome]++;
    byMonth.set(k, row);
  }
  const fb = a.matchAccepted + a.matchDismissed;

  return (
    <>
      <PageHeader title="Analytics" description="Pipeline and performance, computed from your own activity. Nothing here is estimated or modelled." />
      {a.sampleOpportunities > 0 && <Notice tone="sample" className="mb-4">Opportunity counts include {a.sampleOpportunities} fictional sample tenders.</Notice>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Opportunities discovered" value={a.opportunitiesDiscovered} hint={`${a.tendersMatched} scored`} />
        <Stat label="Go / No-Go / Investigate" value={`${a.decisions.go} / ${a.decisions.no_go} / ${a.decisions.investigate}`} hint={`${a.decisions.overridden} overridden by a person`} />
        <Stat label="Active submissions" value={a.activeBids} hint={`${a.submitted} submitted`} />
        <Stat label="Upcoming deadlines (30d)" value={a.upcomingDeadlines} />
        <Stat label="Hours preparing bids" value={a.hoursPreparing} hint="From logged time" />
        <Stat label="Missing / outdated documents" value={a.missingDocs} tone={a.missingDocs ? "bad" : undefined} hint={`${a.complianceVerified} of ${a.complianceTotal} items verified`} />
        <Stat label="Win rate" value={a.winRate === null ? "Not enough data" : `${Math.round(a.winRate * 100)}%`} hint={a.winRate === null ? "Record won / lost outcomes on tenders to calculate" : `Based on ${a.winRateSample} decided tender(s)`} />
        <Stat label="Awarded value" value={a.outcomes.won ? fmtEUR(a.awardedValue) : "—"} hint={`${a.outcomes.won} won · ${a.outcomes.lost} lost · ${a.outcomes.pending} pending`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Pipeline funnel" />
          <div className="space-y-2.5 px-5 py-4">
            {funnel.map(([label, v]) => (
              <div key={label} className="grid grid-cols-[150px_1fr_40px] items-center gap-3 text-[13px] sm:grid-cols-[170px_1fr_48px]">
                <span className="text-muted">{label}</span>
                <div className="h-5 rounded bg-black/[.04]"><div className="h-5 rounded bg-navy-700" style={{ width: `${(v / max) * 100}%`, minWidth: v ? 4 : 0 }} /></div>
                <span className="tabular text-right font-medium">{v}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Match feedback" description="How often recommendations were accepted — the primary match-quality signal." />
          <div className="grid grid-cols-3 gap-px bg-line">
            <div className="bg-white px-5 py-4"><div className="text-xs text-muted">Accepted</div><div className="tabular text-xl font-semibold">{a.matchAccepted}</div></div>
            <div className="bg-white px-5 py-4"><div className="text-xs text-muted">Dismissed</div><div className="tabular text-xl font-semibold">{a.matchDismissed}</div></div>
            <div className="bg-white px-5 py-4"><div className="text-xs text-muted">Acceptance rate</div><div className="tabular text-xl font-semibold">{fb ? `${Math.round((a.matchAccepted / fb) * 100)}%` : "—"}</div></div>
          </div>
        </Card>
        {advanced ? (
          <>
            <Card>
              <CardHeader title="Historical outcomes by month" />
              {byMonth.size === 0 ? <p className="px-5 py-6 text-[13px] text-muted">No won/lost outcomes recorded yet. Win-rate statistics are never estimated.</p> : (
                <Table><thead><tr><Th>Month</Th><Th className="text-right">Won</Th><Th className="text-right">Lost</Th></tr></thead><tbody>
                  {[...byMonth.entries()].sort().map(([k, v]) => <tr key={k}><Td>{k}</Td><Td className="text-right tabular">{v.won}</Td><Td className="text-right tabular">{v.lost}</Td></tr>)}
                </tbody></Table>
              )}
            </Card>
            <Card>
              <CardHeader title="AI usage" />
              <div className="grid grid-cols-2 gap-px bg-line text-[13px]">
                {([["Analyses run", a.ai.runs], ["LLM calls", a.ai.llmRuns], ["AI cost (USD)", `$${a.ai.costUsd.toFixed(4)}`], ["Avg. latency", `${a.ai.avgLatencyMs} ms`]] as const).map(([k, v]) => (
                  <div key={k} className="bg-white px-5 py-3"><div className="text-xs text-muted">{k}</div><div className="tabular font-semibold">{v}</div></div>
                ))}
              </div>
            </Card>
          </>
        ) : <Notice tone="info">Outcome history and AI usage breakdowns are available on the Business plan.</Notice>}
      </div>
    </>
  );
}
