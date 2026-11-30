import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { can } from "@/lib/auth/permissions";
import { DEFAULT_ASSUMPTIONS } from "@/lib/engine/decision";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Notice, Progress, Select, Textarea } from "@/components/ui/primitives";
import { RecBadge, REC_LABEL } from "@/components/ui/status";
import { createBidAction, decisionAction, overrideAction } from "@/app/actions/work";
import { fmtDateTime, fmtEUR } from "@/lib/utils";

export const metadata = { title: "Go / No-Go" };

export default async function DecisionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrg();
  const d = db();
  const history = forOrg(d.decisions, ctx.orgId).filter((x) => x.tenderId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = history[0];
  const a = latest?.assumptions ?? DEFAULT_ASSUMPTIONS;
  const userName = (uid: string) => d.users.find((u) => u.id === uid)?.name ?? "—";
  const bid = d.bids.find((b) => b.orgId === ctx.orgId && b.tenderId === id && b.status !== "archived");

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1.5fr]">
      <div className="space-y-6">
        <Card>
          <CardHeader title="Assumptions" description="Adjust to your situation and re-run. Every run is kept in the decision history." />
          {can(ctx.role, "decision.create") ? (
            <ActionForm action={decisionAction} className="grid gap-3 px-5 py-4 sm:grid-cols-2">
              <input type="hidden" name="tenderId" value={id} />
              <Field label="Expected margin (%)"><Input name="estimatedMarginPct" type="number" step="0.5" defaultValue={a.estimatedMarginPct} /></Field>
              <Field label="Win probability (%)" hint="Your own estimate."><Input name="winProbabilityPct" type="number" min={0} max={100} defaultValue={a.winProbabilityPct} /></Field>
              <Field label="Preparation effort (hours)"><Input name="preparationHours" type="number" min={0} defaultValue={a.preparationHours} /></Field>
              <Field label="Internal cost per hour (€)"><Input name="hourlyCost" type="number" min={0} defaultValue={a.hourlyCost} /></Field>
              <Field label="Available team capacity (%)" className="sm:col-span-2"><Input name="availableCapacityPct" type="number" min={0} max={100} defaultValue={a.availableCapacityPct} /></Field>
              <div className="sm:col-span-2"><SubmitButton pendingText="Evaluating…">{latest ? "Re-evaluate" : "Evaluate Go / No-Go"}</SubmitButton></div>
            </ActionForm>
          ) : <p className="px-5 py-4 text-sm text-muted">Your role can view but not create decisions.</p>}
        </Card>
        {history.length > 1 && (
          <Card>
            <CardHeader title="History" />
            <ul className="divide-y divide-line text-[13px]">
              {history.map((h) => (
                <li key={h.id} className="flex items-center justify-between px-5 py-2.5">
                  <span>{fmtDateTime(h.createdAt)} · {userName(h.createdBy)}</span>
                  <span className="flex items-center gap-1.5"><span className="tabular text-muted">{h.score}</span><RecBadge rec={h.override?.decision ?? h.recommendation} />{h.override && <Badge>override</Badge>}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <div className="space-y-6">
        {!latest ? <Card><EmptyState title="No decision yet" description="Set your assumptions and evaluate. TenderOS combines the match analysis, compliance readiness and your economics into an explained recommendation." /></Card> : (
          <>
            <Card>
              <div className="flex flex-wrap items-center gap-4 px-5 py-5">
                <div>
                  <div className="text-xs font-medium uppercase tracking-wider text-muted">{latest.override ? "Final decision (overridden)" : "Recommendation"}</div>
                  <div className="mt-1.5 flex items-center gap-2"><span className="text-2xl font-semibold">{REC_LABEL[latest.override?.decision ?? latest.recommendation][0]}</span>{latest.override && <span className="text-sm text-muted">(system: {REC_LABEL[latest.recommendation][0]})</span>}</div>
                </div>
                <div className="ml-auto text-right"><div className="tabular text-2xl font-semibold">{latest.score}<span className="text-sm text-muted">/100</span></div><div className="text-xs text-muted">{fmtDateTime(latest.createdAt)}</div></div>
              </div>
              <p className="border-t border-line px-5 py-3 text-sm">{latest.rationale}</p>
              {latest.override && <p className="border-t border-line bg-paper/60 px-5 py-3 text-[13px]"><b>Override by {userName(latest.override.by)}:</b> {latest.override.reason}</p>}
              <div className="grid grid-cols-2 gap-px border-t border-line bg-line text-[13px]">
                <div className="bg-white px-5 py-2.5"><div className="text-xs text-muted">Expected value</div><div className="tabular font-semibold">{latest.expectedValue === undefined ? "—" : fmtEUR(latest.expectedValue)}</div></div>
                <div className="bg-white px-5 py-2.5"><div className="text-xs text-muted">Preparation cost</div><div className="tabular font-semibold">{fmtEUR(latest.preparationCost)}</div></div>
              </div>
            </Card>
            <Card>
              <CardHeader title="Factors" />
              <ul className="divide-y divide-line">
                {latest.factors.map((f) => (
                  <li key={f.key} className="px-5 py-3">
                    <div className="flex items-center gap-2 text-sm"><span className="font-medium">{f.label}</span>{f.blocking && <Badge tone="bad">Blocking</Badge>}<span className="ml-auto tabular text-xs text-muted">weight {f.weight} · {Math.round(f.score * 100)}%</span></div>
                    <div className="mt-1.5 max-w-sm"><Progress value={f.score * 100} tone={f.blocking ? "bad" : f.score >= 0.65 ? "ok" : f.score >= 0.4 ? "warn" : "bad"} /></div>
                    <p className="mt-1.5 text-[13px] text-muted">{f.explanation}</p>
                  </li>
                ))}
              </ul>
            </Card>
            {can(ctx.role, "decision.override") && (
              <Card>
                <CardHeader title="Override the recommendation" description="Your decision is final. The reason is recorded in the audit log." />
                <ActionForm action={overrideAction} className="grid gap-3 px-5 py-4 sm:grid-cols-[180px_1fr]">
                  <input type="hidden" name="decisionId" value={latest.id} />
                  <Field label="Decision"><Select name="decision" defaultValue={latest.override?.decision ?? latest.recommendation}><option value="go">Go</option><option value="no_go">No-Go</option><option value="investigate">Investigate further</option></Select></Field>
                  <Field label="Reason"><Textarea name="reason" rows={2} required minLength={10} placeholder="e.g. We will bid in a consortium with a partner who meets the turnover criterion." /></Field>
                  <div className="sm:col-span-2"><SubmitButton variant="secondary">Record override</SubmitButton></div>
                </ActionForm>
              </Card>
            )}
            {(latest.override?.decision ?? latest.recommendation) === "go" && !bid && can(ctx.role, "bid.edit") && (
              <form action={createBidAction}><input type="hidden" name="tenderId" value={id} /><Button className="w-full">Start bid workspace</Button></form>
            )}
            <Notice tone="info">Competition indicators will use award history (Διαύγεια / TED award notices) once those sources are validated. Until then this factor is neutral and labelled as having no reliable data.</Notice>
          </>
        )}
      </div>
    </div>
  );
}
