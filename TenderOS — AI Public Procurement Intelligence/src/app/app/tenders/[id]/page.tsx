import Link from "next/link";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg, getVisibleTender } from "@/lib/services/scope";
import { runMatch, latestDecision } from "@/lib/services/workflow";
import { track } from "@/lib/analytics/server";
import { can } from "@/lib/auth/permissions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Button, ButtonLink, Card, CardHeader, Field, Input, ScoreRing, Select, Table, Td, Th } from "@/components/ui/primitives";
import { BandBadge, RecBadge } from "@/components/ui/status";
import { createBidAction, createTaskAction } from "@/app/actions/work";
import { outcomeAction } from "@/app/actions/tenders";
import { cpvLabel } from "@/lib/reference/cpv";
import { fmtDate } from "@/lib/utils";

export default async function TenderOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrg();
  const t = getVisibleTender(ctx.orgId, id);
  const d = db();
  let match = d.matches.find((m) => m.orgId === ctx.orgId && m.tenderId === id);
  if (!match) match = runMatch({ orgId: ctx.orgId, userId: ctx.user.id }, id);
  track(ctx.user.id, "tender_viewed", { sample: t.isSample });
  const decision = latestDecision(ctx.orgId, id);
  const bid = d.bids.find((b) => b.orgId === ctx.orgId && b.tenderId === id && b.status !== "archived");
  const tasks = forOrg(d.tasks, ctx.orgId).filter((x) => x.tenderId === id);
  const members = d.members.filter((m) => m.orgId === ctx.orgId).map((m) => ({ ...m, user: d.users.find((u) => u.id === m.userId)! }));
  const outcome = d.outcomes.find((o) => o.orgId === ctx.orgId && o.tenderId === id);
  const docs = forOrg(d.tenderDocuments, ctx.orgId).filter((x) => x.tenderId === id);
  const comp = forOrg(d.compliance, ctx.orgId).filter((x) => x.tenderId === id);

  const steps = [
    { done: docs.length > 0, label: "Upload tender documents", href: `/app/tenders/${id}/documents` },
    { done: true, label: "Review match analysis", href: `/app/tenders/${id}/match` },
    { done: comp.length > 0, label: "Generate compliance checklist", href: `/app/tenders/${id}/compliance` },
    { done: !!decision, label: "Record Go / No-Go decision", href: `/app/tenders/${id}/decision` },
    { done: !!bid, label: "Prepare the bid", href: bid ? `/app/bids/${bid.id}` : `/app/tenders/${id}/decision` },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-6">
        <Card>
          <CardHeader title="Description" />
          <div className="px-5 py-4 text-sm leading-relaxed whitespace-pre-line">{t.description || <span className="text-muted">No description in the notice. Upload the tender documents for full details.</span>}</div>
          <div className="border-t border-line px-5 py-3 text-xs text-muted">
            {t.cpvCodes.map((c) => <div key={c}><span className="font-mono">{c}</span> — {cpvLabel(c)}</div>)}
            {t.procedureType && <div className="mt-1">Procedure: {t.procedureType}</div>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Tasks for this tender" />
          {tasks.length > 0 && (
            <Table><thead><tr><Th>Task</Th><Th>Assignee</Th><Th>Due</Th><Th>Status</Th></tr></thead><tbody>
              {tasks.map((x) => <tr key={x.id}><Td>{x.title}</Td><Td className="text-muted">{members.find((m) => m.userId === x.assigneeId)?.user.name ?? "—"}</Td><Td className="tabular">{fmtDate(x.dueAt)}</Td><Td className="capitalize">{x.status.replace("_", " ")}</Td></tr>)}
            </tbody></Table>
          )}
          {can(ctx.role, "tasks.edit") && (
            <ActionForm action={createTaskAction} resetOnSuccess className="grid gap-2 border-t border-line px-5 py-4 sm:grid-cols-[1fr_160px_150px_auto] sm:items-end">
              <input type="hidden" name="tenderId" value={id} />
              <Field label="New task"><Input name="title" required placeholder="e.g. Request participation guarantee from bank" /></Field>
              <Field label="Assignee"><Select name="assigneeId" defaultValue={ctx.user.id}>{members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}</Select></Field>
              <Field label="Due"><Input name="dueAt" type="date" /></Field>
              <SubmitButton variant="secondary">Add</SubmitButton>
            </ActionForm>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Match" action={<Link href={`/app/tenders/${id}/match`} className="text-[13px] text-accent-600 hover:underline">Explain</Link>} />
          <div className="flex items-center gap-4 px-5 py-4">
            <ScoreRing score={match.score} size={64} />
            <div><BandBadge band={match.band} /><p className="mt-1.5 text-[13px] text-muted">{match.summary}</p></div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Next steps" />
          <ol className="divide-y divide-line">
            {steps.map((s, i) => (
              <li key={s.label}><Link href={s.href} className="flex items-center gap-3 px-5 py-2.5 text-[13px] hover:bg-paper/60">
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${s.done ? "bg-ok-700 text-white" : "border border-line-strong text-muted"}`}>{s.done ? "✓" : i + 1}</span>
                <span className={s.done ? "text-muted line-through decoration-line-strong" : ""}>{s.label}</span>
              </Link></li>
            ))}
          </ol>
        </Card>
        {decision && (
          <Card className="px-5 py-4">
            <div className="flex items-center justify-between"><span className="text-sm font-semibold">Latest decision</span><RecBadge rec={decision.override?.decision ?? decision.recommendation} /></div>
            <p className="mt-1.5 text-[13px] text-muted">{decision.override ? `Overridden: ${decision.override.reason}` : decision.rationale}</p>
          </Card>
        )}
        {bid ? <ButtonLink href={`/app/bids/${bid.id}`} className="w-full">Open bid workspace</ButtonLink> : can(ctx.role, "bid.edit") && (
          <form action={createBidAction}><input type="hidden" name="tenderId" value={id} /><Button className="w-full">Start bid workspace</Button></form>
        )}
        {can(ctx.role, "outcome.record") && (
          <Card>
            <CardHeader title="Outcome" description="Record the award result to build real win-rate data." />
            <ActionForm action={outcomeAction} className="grid grid-cols-[1fr_1fr] gap-2 px-5 py-4">
              <input type="hidden" name="tenderId" value={id} />
              <Select name="outcome" defaultValue={outcome?.outcome ?? "pending"}><option value="pending">Pending</option><option value="won">Won</option><option value="lost">Lost</option><option value="withdrawn">Withdrawn</option></Select>
              <Input name="awardedValue" type="number" min={0} placeholder="Awarded value €" defaultValue={outcome?.awardedValue} />
              <SubmitButton variant="secondary" className="col-span-2">Save outcome</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </div>
  );
}
