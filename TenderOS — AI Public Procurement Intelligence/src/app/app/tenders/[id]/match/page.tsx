import Link from "next/link";
import { Quote } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { runMatch } from "@/lib/services/workflow";
import { forOrg } from "@/lib/services/scope";
import { MATCH_DISCLAIMER } from "@/lib/engine/matching";
import { can } from "@/lib/auth/permissions";
import { Badge, Button, Card, CardHeader, Notice, Progress, ScoreRing } from "@/components/ui/primitives";
import { BandBadge, CriterionBadge } from "@/components/ui/status";
import { matchFeedbackAction, runMatchAction } from "@/app/actions/tenders";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Match analysis" };

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrg();
  const d = db();
  const profile = d.profiles.find((p) => p.orgId === ctx.orgId)!;
  let m = d.matches.find((x) => x.orgId === ctx.orgId && x.tenderId === id);
  if (!m || m.profileVersion !== profile.version) m = runMatch({ orgId: ctx.orgId, userId: ctx.user.id }, id);
  const elig = d.eligibility.find((e) => e.orgId === ctx.orgId && e.tenderId === id);
  const reqs = new Map(forOrg(d.requirements, ctx.orgId).map((r) => [r.id, r]));
  const canAct = can(ctx.role, "tender.pipeline");

  return (
    <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <div className="space-y-6">
        <Card>
          <div className="flex flex-wrap items-center gap-5 px-5 py-5">
            <ScoreRing score={m.score} size={84} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2"><BandBadge band={m.band} /><span className="text-xs text-muted">Computed {fmtDateTime(m.computedAt)} · profile v{m.profileVersion} · {m.requirementsConsidered} requirements considered</span></div>
              <p className="mt-2 text-[15px]">{m.summary}</p>
            </div>
            <form action={runMatchAction}><input type="hidden" name="tenderId" value={id} /><Button variant="secondary" size="sm">Recompute</Button></form>
          </div>
          <div className="border-t border-line px-5 py-3"><Notice tone="warn">{MATCH_DISCLAIMER}</Notice></div>
        </Card>

        <Card>
          <CardHeader title="Criteria" description="Each criterion is scored independently. Critical criteria cap the overall score when a gap is found." />
          <ul className="divide-y divide-line">
            {m.criteria.map((c) => (
              <li key={c.key} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{c.label}</span>
                  <CriterionBadge status={c.status} />
                  {c.critical && <Badge tone="navy">Critical</Badge>}
                  <span className="ml-auto text-xs text-muted tabular">weight {c.weight} · {Math.round(c.score * 100)}%</span>
                </div>
                <div className="mt-2 max-w-md"><Progress value={c.score * 100} tone={c.status === "met" ? "ok" : c.status === "missing" ? "bad" : c.status === "partial" ? "warn" : "navy"} /></div>
                <p className="mt-2 text-[13px] leading-relaxed">{c.explanation}</p>
                {(c.tenderEvidence?.length || c.companyEvidence?.length) ? (
                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {c.tenderEvidence && c.tenderEvidence.length > 0 && (
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">From the tender</div>
                        {c.tenderEvidence.map((e, i) => (
                          <div key={i} className="mb-1.5 flex gap-2 rounded-md bg-paper px-3 py-2 text-[12.5px]">
                            <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                            <span>“{e.excerpt}” <span className="break-words text-muted">— {e.filename}{e.page ? `, p.${e.page}` : ""}{e.section ? `, ${e.section.slice(0, 40)}` : ""}</span></span>
                          </div>
                        ))}
                      </div>
                    )}
                    {c.companyEvidence && c.companyEvidence.length > 0 && (
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">From your approved profile</div>
                        <ul className="space-y-1 text-[12.5px]">{c.companyEvidence.map((e, i) => <li key={i} className="rounded-md bg-ok-50 px-3 py-1.5 text-ok-700">{e.label}</li>)}</ul>
                      </div>
                    )}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Is this a good opportunity?" description="Your feedback improves future recommendations and is tracked for match quality." />
          <div className="flex gap-2 px-5 py-4">
            <form action={matchFeedbackAction}><input type="hidden" name="tenderId" value={id} /><input type="hidden" name="feedback" value="accepted" /><Button disabled={!canAct} variant={m.feedback === "accepted" ? "primary" : "secondary"} size="sm">Relevant — track it</Button></form>
            <form action={matchFeedbackAction}><input type="hidden" name="tenderId" value={id} /><input type="hidden" name="feedback" value="dismissed" /><Button disabled={!canAct} variant={m.feedback === "dismissed" ? "primary" : "secondary"} size="sm">Not relevant</Button></form>
          </div>
        </Card>
        <Card>
          <CardHeader title="Eligibility indicators" description="Per extracted requirement. Indicators, not legal conclusions." />
          {!elig || elig.items.length === 0 ? (
            <div className="px-5 py-6 text-[13px] text-muted">No eligibility requirements extracted yet. <Link href={`/app/tenders/${id}/documents`} className="text-accent-600 hover:underline">Upload the tender documents</Link> to assess them.</div>
          ) : (
            <ul className="divide-y divide-line">
              {elig.items.map((it) => {
                const r = reqs.get(it.requirementId);
                return (
                  <li key={it.requirementId} className="px-5 py-3 text-[13px]">
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2">{r?.text}</span>
                      <Badge tone={it.status === "likely_met" ? "ok" : it.status === "likely_not_met" ? "bad" : "neutral"}>{it.status === "likely_met" ? "Likely met" : it.status === "likely_not_met" ? "Likely not met" : "Unknown"}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-muted">{it.reason}{r?.evidence.page ? ` · source p.${r.evidence.page}` : ""}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
