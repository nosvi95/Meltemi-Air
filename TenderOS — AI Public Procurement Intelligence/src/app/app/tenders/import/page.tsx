import { requireOrg } from "@/lib/auth/context";
import { can } from "@/lib/auth/permissions";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Card, Field, Input, Notice, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { GR_REGIONS } from "@/lib/reference/regions";
import { importTenderAction } from "@/app/actions/tenders";

export const metadata = { title: "Import tender" };

export default async function ImportTender() {
  const ctx = await requireOrg();
  if (!can(ctx.role, "tender.import")) redirect("/app/tenders");
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader title="Import a tender" description="Add a tender you found on ΕΣΗΔΗΣ, ΚΗΜΔΗΣ or elsewhere. Imported tenders are private to your organisation." />
      <Notice tone="info" className="mb-5 max-w-3xl">ΕΣΗΔΗΣ and ΚΗΜΔΗΣ do not offer a public API we can use, so TenderOS supports compliant manual import: enter the notice details and upload the documents you downloaded from the official portal. On the next step you can upload the διακήρυξη and annexes for analysis.</Notice>
      <Card className="max-w-3xl p-6">
        <ActionForm action={importTenderAction} className="grid gap-4 sm:grid-cols-2" onSuccessRefresh={false}>
          <Field label="Source">
            <Select name="sourceKey" defaultValue="esidis"><option value="esidis">ΕΣΗΔΗΣ (system number)</option><option value="khmdhs">ΚΗΜΔΗΣ (ΑΔΑΜ)</option><option value="manual">Other / direct invitation</option></Select>
          </Field>
          <Field label="Reference" hint="ΕΣΗΔΗΣ system no. or ΑΔΑΜ (e.g. 26PROC012345678)."><Input name="externalId" required maxLength={80} /></Field>
          <Field label="Title" className="sm:col-span-2"><Input name="title" required minLength={5} /></Field>
          <Field label="Contracting authority" className="sm:col-span-2"><Input name="authority" required /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea name="description" rows={3} /></Field>
          <Field label="Official URL"><Input name="sourceUrl" type="url" placeholder="https://" /></Field>
          <Field label="CPV codes" hint="Comma-separated."><Input name="cpvCodes" placeholder="72212000-4, 72267000-4" /></Field>
          <Field label="Estimated value excl. VAT (€)"><Input name="estimatedValue" type="number" min={0} step="0.01" /></Field>
          <Field label="Contract type"><Select name="contractType" defaultValue="services"><option value="works">Works</option><option value="supplies">Supplies</option><option value="services">Services</option></Select></Field>
          <Field label="Procedure"><Select name="procedureType" defaultValue="Open procedure"><option>Open procedure</option><option>Simplified procedure</option><option>Restricted procedure</option><option>Negotiated procedure</option><option>Competitive dialogue</option><option>Direct award</option></Select></Field>
          <Field label="Duration (months)"><Input name="durationMonths" type="number" min={1} max={240} /></Field>
          <Field label="Region"><Select name="region" defaultValue=""><option value="">Not specified</option>{GR_REGIONS.map((r) => <option key={r.key} value={r.key}>{r.en}</option>)}</Select></Field>
          <Field label="City"><Input name="city" /></Field>
          <Field label="Publication date"><Input name="publishedAt" type="date" defaultValue={today} required /></Field>
          <Field label="Submission deadline" hint="Local time (Athens)."><Input name="deadlineAt" type="datetime-local" /></Field>
          <div className="flex justify-end sm:col-span-2"><SubmitButton pendingText="Importing…">Import and continue to documents</SubmitButton></div>
        </ActionForm>
      </Card>
    </>
  );
}
