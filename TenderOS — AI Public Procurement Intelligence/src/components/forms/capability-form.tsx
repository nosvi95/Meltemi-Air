import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ActionResult } from "@/lib/actions/result";

export function CapabilityForm({ action }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult> }) {
  return (
    <ActionForm action={action} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <Field label="Type">
        <Select name="kind" defaultValue="project">
          <option value="project">Completed project / contract</option>
          <option value="certification">Certification (e.g. ISO)</option>
          <option value="registration">Registration (ΓΕΜΗ, ΜΕΕΠ, ΜΗΤΕ…)</option>
          <option value="financial">Financial figure</option>
          <option value="resource">Resource / equipment</option>
          <option value="service">Service line</option>
        </Select>
      </Field>
      <Field label="Title"><Input name="label" required placeholder="e.g. e-Permits portal for Region of …" /></Field>
      <Field label="Client / issuer"><Input name="client" placeholder="Client (projects) or issuing body" /></Field>
      <Field label="Value (€)"><Input name="value" type="number" min={0} /></Field>
      <Field label="Year"><Input name="year" type="number" min={1950} max={2100} /></Field>
      <Field label="Valid until" hint="For certifications and registrations."><Input name="validUntil" type="date" /></Field>
      <Field label="CPV codes" hint="Comma-separated, helps relevance." className="sm:col-span-2"><Input name="cpvCodes" placeholder="72212000-4" /></Field>
      <Field label="Description" className="sm:col-span-2"><Textarea name="description" rows={2} /></Field>
      <div className="sm:col-span-2"><SubmitButton variant="secondary" pendingText="Adding…">Add to profile</SubmitButton></div>
    </ActionForm>
  );
}
