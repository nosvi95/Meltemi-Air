import { ListChecks, Quote } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { can } from "@/lib/auth/permissions";
import { hasFeature } from "@/lib/billing/usage";
import { COMPLIANCE_STATUSES } from "@/lib/types";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, ButtonLink, Card, CardHeader, EmptyState, Field, Input, Notice, Progress, Select, Textarea } from "@/components/ui/primitives";
import { COMPLIANCE_LABEL, ComplianceBadge } from "@/components/ui/status";
import { addComplianceAction, generateComplianceAction, updateComplianceAction } from "@/app/actions/work";
import { daysUntil, fmtDate, fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Compliance" };

export default async function CompliancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrg();
  const d = db();
  const items = forOrg(d.compliance, ctx.orgId).filter((x) => x.tenderId === id).sort((a, b) => Number(b.mandatory) - Number(a.mandatory) || a.createdAt.localeCompare(b.createdAt));
  const docs = forOrg(d.companyDocuments, ctx.orgId);
  const members = d.members.filter((m) => m.orgId === ctx.orgId).map((m) => ({ id: m.userId, name: d.users.find((u) => u.id === m.userId)?.name ?? "—" }));
  const reqCount = forOrg(d.requirements, ctx.orgId).filter((r) => r.tenderId === id).length;
  const canEdit = can(ctx.role, "compliance.edit");
  const canVerify = can(ctx.role, "compliance.verify");
  const featureOn = hasFeature(ctx.orgId, "compliance");
  const counts = Object.fromEntries(COMPLIANCE_STATUSES.map((s) => [s, items.filter((i) => i.status === s).length])) as Record<string, number>;
  const ready = counts.available + counts.verified;

  if (!featureOn) return <Card><EmptyState icon={<ListChecks className="h-6 w-6" />} title="Compliance workspace is not in your plan" description="Upgrade to Professional or above to generate checklists." action={<ButtonLink href="/app/settings?tab=subscription">View plans</ButtonLink>} /></Card>;

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center gap-6 px-5 py-4">
          <div className="min-w-[220px] flex-1">
            <div className="flex items-center justify-between text-sm"><span className="font-semibold">Readiness</span><span className="tabular text-muted">{counts.verified} verified · {ready} of {items.length} with documents</span></div>
            <div className="mt-2"><Progress value={items.length ? (ready / items.length) * 100 : 0} tone={counts.missing ? "warn" : "ok"} /></div>
            <div className="mt-2 flex flex-wrap gap-1.5">{COMPLIANCE_STATUSES.map((s) => counts[s] ? <Badge key={s} tone={COMPLIANCE_LABEL[s][1]}>{COMPLIANCE_LABEL[s][0]} {counts[s]}</Badge> : null)}</div>
          </div>
          {canEdit && (
            <ActionForm action={generateComplianceAction}>
              <input type="hidden" name="tenderId" value={id} />
              <SubmitButton pendingText="Generating…">{items.length ? "Update from requirements" : "Generate checklist"}</SubmitButton>
            </ActionForm>
          )}
        </div>
        <div className="border-t border-line px-5 py-3">
          <Notice tone="info">“Available” means a candidate company document was found — it is <b>not</b> a legal validity check. Only owners, administrators and procurement managers can mark an item as <b>Verified</b>, after checking the document.{reqCount === 0 && " No tender requirements have been extracted yet, so only the standard Greek baseline items will be generated."}</Notice>
        </div>
      </Card>

      {items.length === 0 ? (
        <Card><EmptyState icon={<ListChecks className="h-6 w-6" />} title="No checklist yet" description="Generate a checklist from the extracted requirements and the standard Law 4412/2016 documents." /></Card>
      ) : (
        <Card>
          <CardHeader title="Checklist" />
          <ul className="divide-y divide-line">
            {items.map((it) => {
              const doc = docs.find((x) => x.id === it.companyDocumentId);
              const due = daysUntil(it.dueAt);
              return (
                <li key={it.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{it.title}</span>
                        {it.mandatory ? <Badge tone="navy">Mandatory</Badge> : <Badge>Optional</Badge>}
                        <ComplianceBadge status={it.status} />
                      </div>
                      <p className="mt-1 text-[13px] text-muted">{it.description}</p>
                      {it.source?.page && <div className="mt-1.5 flex gap-1.5 text-xs text-muted"><Quote className="h-3 w-3 shrink-0" />Source: {it.source.filename}, p.{it.source.page}{it.source.section ? ` · ${it.source.section.slice(0, 50)}` : ""}</div>}
                      <div className="mt-1.5 text-xs text-muted">
                        Company document: {doc ? <a className="text-accent-600 hover:underline" href={`/api/files/company/${doc.id}`}>{doc.title}</a> : "none linked"}
                        {doc?.expiresAt && <span className={(daysUntil(doc.expiresAt) ?? 0) < 0 ? " font-medium text-bad-700" : ""}> · expires {fmtDate(doc.expiresAt)}</span>}
                        {it.verifiedAt && <> · verified by {members.find((m) => m.id === it.verifiedBy)?.name} on {fmtDate(it.verifiedAt)}</>}
                        {it.dueAt && <span className={due !== null && due <= 3 ? " font-medium text-bad-700" : ""}> · due {fmtDate(it.dueAt)}</span>}
                      </div>
                    </div>
                  </div>
                  {canEdit && (
                    <ActionForm action={updateComplianceAction} className="mt-3 grid gap-2 rounded-md bg-paper/70 p-3 sm:grid-cols-2 lg:grid-cols-[150px_1fr_160px_140px_auto] lg:items-end">
                      <input type="hidden" name="itemId" value={it.id} />
                      <Field label="Status"><Select name="status" defaultValue={it.status} className="h-8 text-[13px]">
                        {COMPLIANCE_STATUSES.map((s) => <option key={s} value={s} disabled={s === "verified" && !canVerify}>{COMPLIANCE_LABEL[s][0]}{s === "verified" && !canVerify ? " (approvers only)" : ""}</option>)}
                      </Select></Field>
                      <Field label="Company document"><Select name="companyDocumentId" defaultValue={it.companyDocumentId ?? ""} className="h-8 text-[13px]"><option value="">— None —</option>{docs.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select></Field>
                      <Field label="Responsible"><Select name="assigneeId" defaultValue={it.assigneeId ?? ""} className="h-8 text-[13px]"><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
                      <Field label="Due"><Input name="dueAt" type="date" defaultValue={it.dueAt?.slice(0, 10)} className="h-8 text-[13px]" /></Field>
                      <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
                      <Field label="Add comment" className="sm:col-span-2 lg:col-span-5"><Input name="comment" placeholder="Optional note for the team" className="h-8 text-[13px]" /></Field>
                    </ActionForm>
                  )}
                  {it.comments.length > 0 && (
                    <ul className="mt-2 space-y-1 border-l-2 border-line pl-3">
                      {it.comments.map((c) => <li key={c.id} className="text-xs"><b>{members.find((m) => m.id === c.userId)?.name ?? "—"}</b> <span className="text-muted">{fmtDateTime(c.createdAt)}</span><div>{c.text}</div></li>)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {canEdit && (
        <Card>
          <CardHeader title="Add a custom item" />
          <ActionForm action={addComplianceAction} resetOnSuccess className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <input type="hidden" name="tenderId" value={id} />
            <Field label="Title"><Input name="title" required /></Field>
            <Field label="Description"><Textarea name="description" rows={1} className="min-h-9" /></Field>
            <label className="flex items-center gap-2 pb-2 text-[13px]"><input type="checkbox" name="mandatory" defaultChecked /> Mandatory <SubmitButton variant="secondary" className="ml-3">Add</SubmitButton></label>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
