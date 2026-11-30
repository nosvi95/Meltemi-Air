import { Quote } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { profileCompleteness } from "@/lib/services/org";
import { can } from "@/lib/auth/permissions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Card, CardHeader, EmptyState, Input, Notice, PageHeader, Progress, Table, Td, Th } from "@/components/ui/primitives";
import { ProfileFields } from "@/components/forms/profile-fields";
import { CapabilityForm } from "@/components/forms/capability-form";
import { addCapabilityAction, deleteCapabilityAction, reviewCapabilityAction, updateProfileAction } from "@/app/actions/company";
import { daysUntil, fmtDate, fmtEUR } from "@/lib/utils";

export const metadata = { title: "Company profile" };

const KIND_LABEL = { certification: "Certification", project: "Project", financial: "Financial", resource: "Resource", service: "Service", registration: "Registration" } as const;

export default async function CompanyProfilePage() {
  const ctx = await requireOrg();
  const d = db();
  const profile = d.profiles.find((p) => p.orgId === ctx.orgId)!;
  const caps = forOrg(d.capabilities, ctx.orgId);
  const pending = caps.filter((c) => c.status === "pending_review");
  const approved = caps.filter((c) => c.status === "approved");
  const comp = profileCompleteness(ctx.orgId);
  const canEdit = can(ctx.role, "profile.edit");
  const canApprove = can(ctx.role, "capability.approve");

  return (
    <>
      <PageHeader title="Company profile" description="The persistent knowledge profile used for matching, eligibility checks and proposal drafting. Only approved records are ever used."
        actions={<div className="w-56"><div className="mb-1 flex justify-between text-xs"><span className="text-muted">Completeness</span><span className="tabular font-medium">{comp.pct}%</span></div><Progress value={comp.pct} tone={comp.pct >= 80 ? "ok" : "warn"} /></div>} />

      {pending.length > 0 && (
        <Card className="mb-6 border-info-700/30">
          <CardHeader title={`Review extracted information (${pending.length})`} description="Extracted from your uploaded documents. Check each item against its source before approving." />
          <ul className="divide-y divide-line">
            {pending.map((c) => (
              <li key={c.id} className="px-5 py-3.5">
                <div className="flex flex-wrap items-start gap-3">
                  <Badge tone="info">{KIND_LABEL[c.kind]}</Badge>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{c.label}{c.value ? ` · ${fmtEUR(c.value)}` : ""}{c.validUntil ? ` · valid until ${fmtDate(c.validUntil)}` : ""}</div>
                    {c.evidence && <div className="mt-1 flex gap-1.5 text-xs text-muted"><Quote className="h-3 w-3 shrink-0" />“{c.evidence.excerpt}” — {c.evidence.filename}, p.{c.evidence.page}</div>}
                  </div>
                </div>
                {canApprove && (
                  <form action={reviewCapabilityAction} className="mt-2 flex flex-wrap items-end gap-2 pl-0 sm:pl-24">
                    <input type="hidden" name="capabilityId" value={c.id} />
                    <Input name="label" defaultValue={c.label} className="h-8 max-w-xs text-[13px]" aria-label="Label" />
                    {(c.kind === "financial" || c.kind === "project") && <Input name="value" type="number" defaultValue={c.value} className="h-8 w-36 text-[13px]" aria-label="Value" />}
                    {(c.kind === "certification" || c.kind === "registration") && <Input name="validUntil" type="date" defaultValue={c.validUntil?.slice(0, 10)} className="h-8 w-40 text-[13px]" aria-label="Valid until" />}
                    <button name="decision" value="approved" className="h-8 rounded-md bg-navy-900 px-3 text-[13px] font-medium text-white hover:bg-navy-800">Approve</button>
                    <button name="decision" value="rejected" className="h-8 rounded-md border border-line-strong px-3 text-[13px] hover:bg-paper">Reject</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Business profile" description={`Version ${profile.version}`} />
          {canEdit ? (
            <ActionForm action={updateProfileAction} className="px-5 py-5">
              <ProfileFields profile={profile} />
              <div className="mt-6"><SubmitButton pendingText="Saving…">Save profile</SubmitButton></div>
            </ActionForm>
          ) : <p className="px-5 py-4 text-sm text-muted">Your role can view the profile but not edit it.</p>}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={`Approved credentials (${approved.length})`} description="Projects, certifications, registrations and figures that matching and proposals may use." />
            {approved.length === 0 ? <EmptyState title="No approved credentials yet" description="Add them below or upload documents for extraction." /> : (
              <Table>
                <thead><tr><Th>Item</Th><Th>Details</Th><Th></Th></tr></thead>
                <tbody>
                  {approved.map((c) => {
                    const exp = daysUntil(c.validUntil);
                    return (
                      <tr key={c.id}>
                        <Td><Badge tone="neutral">{KIND_LABEL[c.kind]}</Badge><div className="mt-1 font-medium">{c.label}</div></Td>
                        <Td className="text-xs text-muted">
                          {[c.client, c.issuer, c.year, c.value ? fmtEUR(c.value) : null].filter(Boolean).join(" · ")}
                          {c.validUntil && <div className={exp !== null && exp < 60 ? "font-medium text-warn-700" : ""}>Valid until {fmtDate(c.validUntil)}</div>}
                          <div>{c.source === "extracted" ? "Extracted & approved" : "Entered manually"}</div>
                        </Td>
                        <Td>{canEdit && <form action={deleteCapabilityAction}><input type="hidden" name="capabilityId" value={c.id} /><button className="text-xs text-bad-700 hover:underline">Remove</button></form>}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
          {canEdit && (
            <Card>
              <CardHeader title="Add a credential" />
              <div className="px-5 py-4"><CapabilityForm action={addCapabilityAction} /></div>
            </Card>
          )}
          <Notice tone="info">Proposal drafts can only reference approved credentials. If a claim isn’t here, TenderOS will mark it as requiring input rather than invent it.</Notice>
        </div>
      </div>
    </>
  );
}
