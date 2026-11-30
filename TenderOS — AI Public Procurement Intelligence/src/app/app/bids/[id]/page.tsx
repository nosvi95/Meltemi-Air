import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, History, MessageSquare, Sparkles } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { can } from "@/lib/auth/permissions";
import { llmAvailable } from "@/lib/ai/config";
import { renderMarkdown } from "@/lib/markdown";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Card, CardHeader, Field, Input, Notice, PageHeader, SampleBadge, Select, Textarea } from "@/components/ui/primitives";
import { aiDraftAction, assignSectionAction, bidStatusAction, commentAction, logTimeAction, resolveCommentAction, restoreVersionAction, saveSectionAction, sectionStatusAction } from "@/app/actions/work";
import { cn, fmtDateTime, relativeDays } from "@/lib/utils";

export const metadata = { title: "Bid workspace" };

const SEC_TONE = { draft: "neutral", in_review: "warn", changes_requested: "bad", approved: "ok" } as const;

export default async function BidWorkspace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string; mode?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireOrg();
  const d = db();
  const bid = d.bids.find((b) => b.id === id && b.orgId === ctx.orgId);
  if (!bid) notFound();
  const tender = d.tenders.find((t) => t.id === bid.tenderId)!;
  const sections = forOrg(d.bidSections, ctx.orgId).filter((s) => s.bidId === id).sort((a, b) => a.order - b.order);
  const sec = sections.find((s) => s.id === sp.s) ?? sections[0];
  const versions = forOrg(d.bidVersions, ctx.orgId).filter((v) => v.sectionId === sec.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const comments = forOrg(d.bidComments, ctx.orgId).filter((c) => c.sectionId === sec.id);
  const approvals = forOrg(d.bidApprovals, ctx.orgId).filter((a) => a.sectionId === sec.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const members = d.members.filter((m) => m.orgId === ctx.orgId).map((m) => ({ id: m.userId, name: d.users.find((u) => u.id === m.userId)?.name ?? "—" }));
  const nameOf = (uid?: string) => members.find((m) => m.id === uid)?.name ?? "—";
  const hours = forOrg(d.timeEntries, ctx.orgId).filter((t) => t.bidId === id).reduce((s, t) => s + t.minutes, 0) / 60;
  const canEdit = can(ctx.role, "bid.edit") && bid.status !== "submitted_externally" && bid.status !== "archived";
  const canApprove = can(ctx.role, "bid.approve");
  const editing = sp.mode === "edit" && canEdit;
  const allApproved = sections.every((s) => s.status === "approved");
  const totalMissing = sections.reduce((n, s) => n + s.missingInputs.length, 0);

  return (
    <>
      <div className="mb-1 text-[13px] text-muted"><Link href="/app/bids" className="hover:underline">Bids</Link> / <Link href={`/app/tenders/${tender.id}`} className="hover:underline">{tender.externalId}</Link></div>
      <PageHeader title={tender.title} eyebrow={<span className="flex items-center gap-2">{tender.isSample && <SampleBadge />}Bid workspace · {relativeDays(tender.deadlineAt)}</span>}
        actions={<>
          <a href={`/api/bids/${id}/export`} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-white px-3.5 text-sm font-medium hover:bg-paper"><Download className="h-4 w-4" />Export draft (.md)</a>
          {canEdit && bid.status === "draft" && <ActionForm action={bidStatusAction} showMessage={false}><input type="hidden" name="bidId" value={id} /><input type="hidden" name="status" value="in_review" /><SubmitButton variant="secondary">Send for review</SubmitButton></ActionForm>}
          {canApprove && bid.status !== "approved" && bid.status !== "submitted_externally" && <ActionForm action={bidStatusAction}><input type="hidden" name="bidId" value={id} /><input type="hidden" name="status" value="approved" /><SubmitButton disabled={!allApproved} title={allApproved ? "" : "All sections must be approved first"}>Approve bid</SubmitButton></ActionForm>}
          {canApprove && bid.status === "approved" && <ActionForm action={bidStatusAction}><input type="hidden" name="bidId" value={id} /><input type="hidden" name="status" value="submitted_externally" /><SubmitButton confirm="Confirm that your team has submitted this bid on ΕΣΗΔΗΣ. TenderOS does not submit bids.">Record as submitted on ΕΣΗΔΗΣ</SubmitButton></ActionForm>}
        </>} />

      <div className="mb-5 flex flex-wrap items-center gap-2 text-[13px]">
        <Badge tone={bid.status === "approved" ? "ok" : bid.status === "in_review" ? "warn" : bid.status === "submitted_externally" ? "info" : "neutral"}>{bid.status.replace("_", " ")}</Badge>
        <span className="text-muted">{sections.filter((s) => s.status === "approved").length}/{sections.length} sections approved · {totalMissing} open input{totalMissing === 1 ? "" : "s"} · {hours.toFixed(1)}h logged</span>
      </div>
      <Notice tone="warn" className="mb-5">All content is a <b>draft for human review</b>. Text is generated only from approved company records and extracted tender requirements; anything missing is marked <mark className="rounded bg-[#fdecc8] px-1">⚠ INPUT REQUIRED</mark>. TenderOS never submits bids.</Notice>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr] xl:grid-cols-[260px_1fr_320px]">
        <Card className="h-fit">
          <ul className="py-1">
            {sections.map((s) => (
              <li key={s.id}><Link href={`/app/bids/${id}?s=${s.id}`} className={cn("flex items-center justify-between gap-2 px-4 py-2 text-[13px] hover:bg-paper", s.id === sec.id && "bg-accent-50 font-medium")}>
                <span className="truncate">{s.title}</span>
                <span className="flex shrink-0 items-center gap-1">{s.missingInputs.length > 0 && <span className="tabular rounded bg-warn-50 px-1 text-[11px] text-warn-700">{s.missingInputs.length}</span>}<span className={cn("h-2 w-2 rounded-full", { draft: "bg-line-strong", in_review: "bg-warn-700", changes_requested: "bg-bad-700", approved: "bg-ok-700" }[s.status])} /></span>
              </Link></li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title={sec.title} description={<span>Assigned to {nameOf(sec.assigneeId)} · updated {fmtDateTime(sec.updatedAt)}</span>}
            action={<div className="flex items-center gap-2"><Badge tone={SEC_TONE[sec.status]}>{sec.status.replace("_", " ")}</Badge>
              {canEdit && (editing ? <Link href={`/app/bids/${id}?s=${sec.id}`} className="text-[13px] text-accent-600 hover:underline">Preview</Link> : <Link href={`/app/bids/${id}?s=${sec.id}&mode=edit`} className="text-[13px] text-accent-600 hover:underline">Edit</Link>)}</div>} />
          {editing ? (
            <ActionForm action={saveSectionAction} className="px-5 py-4" onSuccessRefresh>
              <input type="hidden" name="sectionId" value={sec.id} />
              <Textarea name="content" defaultValue={sec.content} rows={22} className="font-mono text-[12.5px] leading-relaxed" />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Input name="note" placeholder="Version note (optional)" className="max-w-xs" />
                <SubmitButton pendingText="Saving…">Save version</SubmitButton>
                <span className="text-xs text-muted">Markdown supported. Keep [[INPUT REQUIRED: …]] markers until the information is provided.</span>
              </div>
            </ActionForm>
          ) : (
            <div className="prose-draft px-5 py-4 text-[14px] leading-relaxed" dangerouslySetInnerHTML={{ __html: renderMarkdown(sec.content) }} />
          )}
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
            {canEdit && (
              <ActionForm action={aiDraftAction} className="flex items-center gap-2">
                <input type="hidden" name="sectionId" value={sec.id} />
                <Select name="language" defaultValue="el" className="h-8 w-28 text-[13px]"><option value="el">Greek</option><option value="en">English</option></Select>
                <SubmitButton variant="accent" size="sm" pendingText="Drafting…" ><Sparkles className="h-3.5 w-3.5" />{llmAvailable() ? "Redraft with AI" : "AI drafting (not configured)"}</SubmitButton>
              </ActionForm>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              {canEdit && sec.status !== "in_review" && sec.status !== "approved" && <ActionForm action={sectionStatusAction} showMessage={false}><input type="hidden" name="sectionId" value={sec.id} /><input type="hidden" name="status" value="in_review" /><SubmitButton size="sm" variant="secondary">Request review</SubmitButton></ActionForm>}
              {canApprove && sec.status !== "approved" && (
                <>
                  <ActionForm action={sectionStatusAction}><input type="hidden" name="sectionId" value={sec.id} /><input type="hidden" name="status" value="changes_requested" /><SubmitButton size="sm" variant="danger">Request changes</SubmitButton></ActionForm>
                  <ActionForm action={sectionStatusAction}><input type="hidden" name="sectionId" value={sec.id} /><input type="hidden" name="status" value="approved" /><SubmitButton size="sm">Approve section</SubmitButton></ActionForm>
                </>
              )}
            </div>
          </div>
        </Card>

        <div className="space-y-5 lg:col-span-2 xl:col-span-1">
          <Card>
            <CardHeader title="Missing inputs" description="Must be resolved before approval." />
            {sec.missingInputs.length === 0 ? <p className="px-5 py-3 text-[13px] text-ok-700">None — every statement is backed by an approved source.</p> : (
              <ul className="space-y-1.5 px-5 py-3 text-[13px]">{sec.missingInputs.map((m, i) => <li key={i} className="rounded bg-warn-50 px-2 py-1 text-warn-700">{m}</li>)}</ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Sources used" description="Traceability for every claim." />
            {sec.sources.length === 0 ? <p className="px-5 py-3 text-[13px] text-muted">No sources.</p> : (
              <ul className="space-y-1 px-5 py-3 text-[12.5px]">
                {sec.sources.map((s, i) => (
                  <li key={i} className="flex items-start gap-2"><Badge tone={s.type === "tender_requirement" ? "info" : "ok"}>{s.type === "tender_requirement" ? "Tender" : s.type === "capability" ? "Record" : "Profile"}</Badge><span className="min-w-0 break-words">{s.label}</span></li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><MessageSquare className="h-4 w-4" />Review comments</span>} />
            <ul className="divide-y divide-line">
              {comments.map((c) => (
                <li key={c.id} className={cn("px-5 py-2.5 text-[13px]", c.resolved && "opacity-50")}>
                  <div className="flex items-center justify-between"><b>{nameOf(c.userId)}</b><span className="text-[11px] text-muted">{fmtDateTime(c.createdAt)}</span></div>
                  <p className="mt-0.5">{c.text}</p>
                  {!c.resolved && canEdit && <form action={resolveCommentAction}><input type="hidden" name="commentId" value={c.id} /><button className="mt-1 text-xs text-accent-600 hover:underline">Resolve</button></form>}
                </li>
              ))}
              {approvals.map((a) => <li key={a.id} className="px-5 py-2 text-xs text-muted">{a.decision === "approved" ? "✓ Approved" : "✗ Changes requested"} by {nameOf(a.userId)} · {fmtDateTime(a.createdAt)}</li>)}
            </ul>
            {can(ctx.role, "bid.edit") && (
              <ActionForm action={commentAction} resetOnSuccess className="border-t border-line px-5 py-3">
                <input type="hidden" name="sectionId" value={sec.id} />
                <Textarea name="text" rows={2} required placeholder="Add a comment" />
                <SubmitButton size="sm" variant="secondary" className="mt-2">Comment</SubmitButton>
              </ActionForm>
            )}
          </Card>
          {canEdit && (
            <Card className="px-5 py-4">
              <form action={assignSectionAction} className="flex items-end gap-2">
                <input type="hidden" name="sectionId" value={sec.id} />
                <Field label="Section owner" className="flex-1"><Select name="assigneeId" defaultValue={sec.assigneeId ?? ""} className="h-8 text-[13px]"><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
                <button className="h-8 rounded-md border border-line-strong px-2.5 text-[13px] hover:bg-paper">Assign</button>
              </form>
              <ActionForm action={logTimeAction} resetOnSuccess className="mt-3 flex items-end gap-2">
                <input type="hidden" name="bidId" value={id} />
                <Field label="Log time (hours)" className="flex-1"><Input name="hours" type="number" step="0.25" min="0.25" max="24" required className="h-8" /></Field>
                <SubmitButton size="sm" variant="secondary">Log</SubmitButton>
              </ActionForm>
            </Card>
          )}
          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><History className="h-4 w-4" />Version history</span>} />
            <ul className="max-h-72 divide-y divide-line overflow-y-auto">
              {versions.map((v, i) => (
                <li key={v.id} className="flex items-start justify-between gap-2 px-5 py-2 text-xs">
                  <div><div className="font-medium">{v.note}</div><div className="text-muted">{nameOf(v.createdBy)} · {fmtDateTime(v.createdAt)}</div></div>
                  {i > 0 && canEdit && <form action={restoreVersionAction}><input type="hidden" name="versionId" value={v.id} /><button className="text-accent-600 hover:underline">Restore</button></form>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
