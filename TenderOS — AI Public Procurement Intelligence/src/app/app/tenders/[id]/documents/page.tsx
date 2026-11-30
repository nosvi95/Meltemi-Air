import { AlertTriangle, FileText, Quote } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { can } from "@/lib/auth/permissions";
import { llmAvailable } from "@/lib/ai/config";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Card, CardHeader, EmptyState, Field, Input, Notice, Select, Table, Td, Th, Textarea } from "@/components/ui/primitives";
import { TenderQA } from "@/components/tenders/qa";
import { addRequirementAction, askAction, deleteDocAction, reanalyseDocAction, reviewRequirementAction, uploadTenderDocAction } from "@/app/actions/tenders";
import type { RequirementCategory } from "@/lib/types";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Documents & requirements" };

const CAT_LABEL: Record<RequirementCategory, string> = {
  eligibility: "Eligibility / exclusion", financial: "Financial standing", technical: "Technical", experience: "Experience",
  certification: "Certifications", guarantee: "Guarantees", submission: "Submission", deadline: "Deadlines", other: "Other obligations",
};
const ORDER: RequirementCategory[] = ["deadline", "eligibility", "financial", "experience", "certification", "guarantee", "technical", "submission", "other"];

export default async function DocumentsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cat?: string; show?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireOrg();
  const d = db();
  const docs = forOrg(d.tenderDocuments, ctx.orgId).filter((x) => x.tenderId === id);
  const all = forOrg(d.requirements, ctx.orgId).filter((x) => x.tenderId === id);
  const reqs = all.filter((r) => (sp.show === "rejected" ? r.verification === "rejected" : r.verification !== "rejected")).filter((r) => !sp.cat || r.category === sp.cat);
  const issues = forOrg(d.issues, ctx.orgId).filter((x) => x.tenderId === id);
  const canUpload = can(ctx.role, "documents.upload");
  const canReview = can(ctx.role, "tender.analyse");
  const ai = llmAvailable();

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader title="Tender documents" description="Διακήρυξη, annexes, technical specifications, clarifications." />
          {docs.length === 0 ? <EmptyState icon={<FileText className="h-6 w-6" />} title="No documents yet" description="Upload the tender documents to extract requirements, deadlines and eligibility criteria with page references." /> : (
            <ul className="divide-y divide-line">
              {docs.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <FileText className="h-4 w-4 text-muted" />
                  <div className="min-w-0 flex-1">
                    <a href={`/api/files/tender/${doc.id}`} className="block truncate text-sm font-medium hover:underline">{doc.filename}</a>
                    <div className="text-xs text-muted">{doc.pages.length} {doc.mime.includes("pdf") ? "pages" : doc.mime.includes("sheet") ? "sheets" : "parts"} · {(doc.size / 1024).toFixed(0)} KB · {fmtDateTime(doc.uploadedAt)}{doc.analysisEngine ? ` · analysed with ${doc.analysisEngine === "llm" ? "AI" : "deterministic"} engine` : ""}</div>
                    {doc.error && <div className="mt-1 text-xs text-bad-700">{doc.error}</div>}
                  </div>
                  <Badge tone={doc.status === "ready" ? "ok" : doc.status === "failed" ? "bad" : "warn"}>{doc.status}</Badge>
                  {canReview && doc.status !== "failed" && (
                    <ActionForm action={reanalyseDocAction} showMessage={false}><input type="hidden" name="documentId" value={doc.id} /><SubmitButton size="sm" variant="ghost" pendingText="Analysing…">Re-analyse</SubmitButton></ActionForm>
                  )}
                  {can(ctx.role, "documents.delete") && (
                    <form action={deleteDocAction}><input type="hidden" name="documentId" value={doc.id} /><button className="text-xs text-bad-700 hover:underline">Delete</button></form>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canUpload && (
            <ActionForm action={uploadTenderDocAction} resetOnSuccess className="border-t border-line px-5 py-4">
              <input type="hidden" name="tenderId" value={id} />
              <label className="block rounded-md border border-dashed border-line-strong bg-paper/50 px-4 py-5 text-center text-[13px] text-muted">
                <span className="font-medium text-ink">Choose files</span> — PDF, DOCX, XLSX, TXT · max 25 MB each, up to 10 files
                <input type="file" name="files" multiple accept=".pdf,.docx,.xlsx,.txt,.md" className="mt-3 block w-full text-xs" required />
              </label>
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-xs text-muted">{ai ? "AI extraction with quote verification; deterministic fallback." : "Deterministic extraction (no AI provider configured)."}</span>
                <SubmitButton pendingText="Uploading & analysing…">Upload & analyse</SubmitButton>
              </div>
            </ActionForm>
          )}
        </Card>

        <Card>
          <CardHeader title="Ask the documents" description="Answers are grounded in your uploaded documents for this tender only, with citations." />
          <div className="px-5 py-4">
            <TenderQA tenderId={id} action={askAction} suggestions={["Ποιος είναι ο ελάχιστος κύκλος εργασιών;", "Τι εγγυητική επιστολή απαιτείται;", "Ποια πιστοποιητικά ISO απαιτούνται;", "Πώς υποβάλλεται η προσφορά;"]} />
          </div>
        </Card>
      </div>

      {issues.length > 0 && (
        <Card className="border-bad-700/30">
          <CardHeader title={<span className="flex items-center gap-2 text-bad-700"><AlertTriangle className="h-4 w-4" />Potential contradictions</span>} description="Detected automatically. Seek clarification from the contracting authority (via ΕΣΗΔΗΣ) before relying on either value." />
          <ul className="divide-y divide-line">
            {issues.map((i) => (
              <li key={i.id} className="px-5 py-3.5">
                <p className="text-sm font-medium">{i.description}</p>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  {i.evidence.map((e, k) => <div key={k} className="flex gap-2 rounded-md bg-bad-50/60 px-3 py-2 text-[12.5px]"><Quote className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>“{e.excerpt}” <span className="text-muted">— {e.filename}, p.{e.page}</span></span></div>)}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader title={`Extracted requirements (${reqs.length})`} description="Every item cites its source page. Confirm or reject items — rejected items are excluded from matching and checklists."
          action={
            <form className="flex flex-wrap gap-2" method="get">
              <Select name="cat" defaultValue={sp.cat ?? ""} className="h-8 w-44 text-[13px]"><option value="">All categories</option>{ORDER.map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}</Select>
              <Select name="show" defaultValue={sp.show ?? ""} className="h-8 w-32 text-[13px]"><option value="">Active</option><option value="rejected">Rejected</option></Select>
              <button className="h-8 rounded-md border border-line-strong px-2.5 text-[13px] hover:bg-paper">Filter</button>
            </form>
          } />
        {all.length === 0 ? <EmptyState title="No requirements yet" description="Upload documents above. Requirements will appear here grouped by category." /> : reqs.length === 0 ? <EmptyState title="No requirements in this view" /> : (
          <Table>
            <thead><tr><Th>Requirement</Th><Th>Category</Th><Th>Source</Th><Th>Confidence</Th><Th>Review</Th></tr></thead>
            <tbody>
              {ORDER.flatMap((cat) => reqs.filter((r) => r.category === cat)).map((r) => (
                <tr key={r.id}>
                  <Td className="min-w-[320px] max-w-[560px]">
                    <div className="flex items-start gap-2">{r.mandatory ? <Badge tone="navy">Mandatory</Badge> : <Badge>Optional</Badge>}<span>{r.text}</span></div>
                    {r.threshold && <div className="mt-1 text-xs text-muted">Threshold: <b className="tabular">{r.threshold.kind === "guarantee_pct" ? `${r.threshold.value}%` : r.threshold.kind === "years" ? `${r.threshold.value} years` : `€${r.threshold.value.toLocaleString("en")}`}</b> ({r.threshold.kind.replace("_", " ")})</div>}
                    {r.dueAt && <div className="mt-1 text-xs text-muted">Date: <b>{fmtDateTime(r.dueAt)}</b></div>}
                    {r.extractedBy !== "manual" && r.evidence.excerpt !== r.text && <details className="mt-1"><summary className="cursor-pointer text-xs text-accent-600">Show source excerpt</summary><p className="mt-1 rounded bg-paper px-2 py-1.5 text-xs">“{r.evidence.excerpt}”</p></details>}
                  </Td>
                  <Td className="whitespace-nowrap text-muted">{CAT_LABEL[r.category]}</Td>
                  <Td className="whitespace-nowrap text-xs"><div>{r.evidence.filename}</div><div className="text-muted">{r.evidence.page ? `p.${r.evidence.page}` : ""}{r.evidence.section ? ` · ${r.evidence.section.slice(0, 32)}` : ""}</div></Td>
                  <Td className="whitespace-nowrap text-xs"><span className="tabular">{Math.round(r.confidence * 100)}%</span><div className="text-muted">{r.extractedBy === "llm" ? "AI, quote-verified" : r.extractedBy === "manual" ? "Added by user" : "Rule-based"}</div></Td>
                  <Td className="whitespace-nowrap">
                    {r.verification === "confirmed" ? <Badge tone="ok">Confirmed</Badge> : r.verification === "rejected" ? <Badge tone="bad">Rejected</Badge> : <Badge tone="warn">Unreviewed</Badge>}
                    {canReview && (
                      <div className="mt-1.5 flex gap-1">
                        {r.verification !== "confirmed" && <form action={reviewRequirementAction}><input type="hidden" name="requirementId" value={r.id} /><input type="hidden" name="verification" value="confirmed" /><button className="rounded border border-line px-1.5 py-0.5 text-[11px] hover:bg-ok-50">Confirm</button></form>}
                        {r.verification !== "rejected" && <form action={reviewRequirementAction}><input type="hidden" name="requirementId" value={r.id} /><input type="hidden" name="verification" value="rejected" /><button className="rounded border border-line px-1.5 py-0.5 text-[11px] hover:bg-bad-50">Reject</button></form>}
                        {r.verification === "rejected" && <form action={reviewRequirementAction}><input type="hidden" name="requirementId" value={r.id} /><input type="hidden" name="verification" value="unverified" /><button className="rounded border border-line px-1.5 py-0.5 text-[11px] hover:bg-paper">Restore</button></form>}
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {canReview && (
          <details className="border-t border-line px-5 py-3">
            <summary className="cursor-pointer text-[13px] font-medium text-accent-600">Add a requirement manually</summary>
            <ActionForm action={addRequirementAction} resetOnSuccess className="mt-3 grid gap-3 sm:grid-cols-4">
              <input type="hidden" name="tenderId" value={id} />
              <Field label="Requirement" className="sm:col-span-4"><Textarea name="text" rows={2} required /></Field>
              <Field label="Category"><Select name="category">{ORDER.map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}</Select></Field>
              <Field label="Page"><Input name="page" type="number" min={1} /></Field>
              <Field label="Section / reference"><Input name="reference" /></Field>
              <label className="flex items-end gap-2 pb-2 text-[13px]"><input type="checkbox" name="mandatory" defaultChecked /> Mandatory</label>
              <div className="sm:col-span-4"><SubmitButton variant="secondary">Add requirement</SubmitButton></div>
            </ActionForm>
          </details>
        )}
      </Card>
      <Notice tone="info">Extraction quality is measured continuously (see Settings → AI quality). Always check requirements against the official documents before submitting.</Notice>
    </div>
  );
}
