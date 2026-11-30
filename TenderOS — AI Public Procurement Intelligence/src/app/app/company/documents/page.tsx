import { FileStack } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { can } from "@/lib/auth/permissions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Table, Td, Th } from "@/components/ui/primitives";
import { deleteCompanyDocAction, uploadCompanyDocAction } from "@/app/actions/company";
import { daysUntil, fmtDate } from "@/lib/utils";

export const metadata = { title: "Company documents" };

const CATS = [
  ["company_profile", "Company profile"], ["financial", "Financial statements"], ["certification", "Certification"], ["contract", "Previous contract / completion certificate"],
  ["technical", "Technical capability"], ["registration", "Registration (ΓΕΜΗ, ΜΕΕΠ…)"], ["tax_clearance", "Tax clearance"], ["social_security", "Social security clearance"], ["other", "Other"],
] as const;
const CAT_LABEL = Object.fromEntries(CATS);

export default async function CompanyDocuments() {
  const ctx = await requireOrg();
  const d = db();
  const docs = forOrg(d.companyDocuments, ctx.orgId).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const usedIn = (id: string) => forOrg(d.compliance, ctx.orgId).filter((c) => c.companyDocumentId === id).length;

  return (
    <>
      <PageHeader title="Company documents" description="Your organisation’s private document library. Files are stored privately and only accessible to members of this organisation." />
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          {docs.length === 0 ? <EmptyState icon={<FileStack className="h-6 w-6" />} title="No documents yet" description="Upload certificates, clearances, financial statements and completion certificates. TenderOS tracks expiry dates and links them to checklists." /> : (
            <Table>
              <thead><tr><Th>Document</Th><Th>Category</Th><Th>Expires</Th><Th>Used in</Th><Th></Th></tr></thead>
              <tbody>
                {docs.map((x) => {
                  const exp = daysUntil(x.expiresAt);
                  return (
                    <tr key={x.id}>
                      <Td><a href={`/api/files/company/${x.id}`} className="font-medium hover:underline">{x.title}</a><div className="text-xs text-muted">{x.filename} · {(x.size / 1024).toFixed(0)} KB · uploaded {fmtDate(x.uploadedAt)}</div>{x.extractionError && <div className="text-xs text-warn-700">{x.extractionError}</div>}</Td>
                      <Td className="text-muted">{CAT_LABEL[x.category]}</Td>
                      <Td className="whitespace-nowrap">{x.expiresAt ? <><span className="tabular">{fmtDate(x.expiresAt)}</span><div>{exp! < 0 ? <Badge tone="bad">Expired</Badge> : exp! <= 30 ? <Badge tone="warn">{exp}d left</Badge> : <Badge tone="ok">Valid</Badge>}</div></> : <span className="text-muted">—</span>}</Td>
                      <Td className="tabular text-muted">{usedIn(x.id)} checklist item(s)</Td>
                      <Td>{can(ctx.role, "documents.delete") && <form action={deleteCompanyDocAction}><input type="hidden" name="documentId" value={x.id} /><button className="text-xs text-bad-700 hover:underline">Delete</button></form>}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
        {can(ctx.role, "documents.upload") && (
          <Card className="h-fit">
            <CardHeader title="Upload a document" description="Certifications and financial figures are extracted for your review." />
            <ActionForm action={uploadCompanyDocAction} resetOnSuccess className="grid gap-3 px-5 py-4">
              <Field label="File" hint="PDF, DOCX, XLSX or TXT · max 25 MB"><input type="file" name="file" required accept=".pdf,.docx,.xlsx,.txt,.md" className="block w-full text-sm" /></Field>
              <Field label="Title"><Input name="title" required placeholder="e.g. Φορολογική ενημερότητα Νοέμβριος 2026" /></Field>
              <Field label="Category"><Select name="category" defaultValue="certification">{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Issued"><Input name="issuedAt" type="date" /></Field>
                <Field label="Expires" hint="Enables reminders."><Input name="expiresAt" type="date" /></Field>
              </div>
              <SubmitButton pendingText="Uploading…">Upload</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
