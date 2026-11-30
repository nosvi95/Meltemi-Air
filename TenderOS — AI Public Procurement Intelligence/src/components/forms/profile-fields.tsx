import { CPV } from "@/lib/reference/cpv";
import { GR_REGIONS, NATIONWIDE } from "@/lib/reference/regions";
import type { CompanyProfile } from "@/lib/types";
import { Field, Input, Textarea } from "@/components/ui/primitives";

/** Shared profile form fields (onboarding + company profile). Server component. */
export function ProfileFields({ profile, sections = ["about", "cpv", "regions", "finance", "prefs"] }: { profile: CompanyProfile; sections?: ("about" | "cpv" | "regions" | "finance" | "prefs")[] }) {
  const has = (s: string) => sections.includes(s as never);
  const extraCpv = profile.cpvCodes.filter((c) => !CPV.some((x) => x.code === c));
  return (
    <div className="space-y-6">
      {has("about") && (
        <div className="grid gap-4">
          <Field label="What does your company do?" hint="Plain description used for matching and as the basis of the company section in proposals.">
            <Textarea name="description" rows={3} defaultValue={profile.description} maxLength={4000} />
          </Field>
          <Field label="Products and services" hint="One per line.">
            <Textarea name="services" rows={4} defaultValue={profile.services.join("\n")} />
          </Field>
        </div>
      )}
      {has("cpv") && (
        <fieldset>
          <legend className="mb-1 text-[13px] font-medium">CPV codes you bid on</legend>
          <p className="mb-2 text-xs text-muted">Common Procurement Vocabulary. Select the closest codes; broader codes also match their sub-codes.</p>
          <div className="grid max-h-64 gap-1 overflow-y-auto rounded-md border border-line p-2 sm:grid-cols-2">
            {CPV.map((c) => (
              <label key={c.code} className="flex items-start gap-2 rounded px-1.5 py-1 text-[13px] hover:bg-paper">
                <input type="checkbox" name="cpvCodes" value={c.code} defaultChecked={profile.cpvCodes.includes(c.code)} className="mt-0.5" />
                <span><span className="font-mono text-xs text-muted">{c.code}</span> {c.en}</span>
              </label>
            ))}
          </div>
          <Field label="Other CPV codes" hint="Comma-separated, format 12345678-9." className="mt-3">
            <Input name="cpvExtra" defaultValue={extraCpv.join(", ")} placeholder="e.g. 71356000-8" />
          </Field>
        </fieldset>
      )}
      {has("regions") && (
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">Where can you deliver?</legend>
          <div className="grid gap-1 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-[13px] font-medium"><input type="checkbox" name="operatingRegions" value={NATIONWIDE} defaultChecked={profile.operatingRegions.includes(NATIONWIDE)} /> All of Greece</label>
            {GR_REGIONS.map((r) => (
              <label key={r.key} className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="operatingRegions" value={r.key} defaultChecked={profile.operatingRegions.includes(r.key)} /> {r.en}</label>
            ))}
          </div>
        </fieldset>
      )}
      {has("finance") && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employees"><Input name="employees" type="number" min={0} defaultValue={profile.employees ?? ""} /></Field>
          <Field label="Latest annual turnover (€)" hint="Used to check financial selection criteria. Approved figures from financial statements update this automatically.">
            <Input name="annualTurnover" type="number" min={0} step="1000" defaultValue={profile.annualTurnover ?? ""} />
          </Field>
          <Field label="Key resources" hint="Equipment, teams, facilities — one per line." className="sm:col-span-2">
            <Textarea name="resources" rows={3} defaultValue={profile.resources.join("\n")} />
          </Field>
        </div>
      )}
      {has("prefs") && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Minimum contract value (€)"><Input name="minBudget" type="number" min={0} defaultValue={profile.preferences.minBudget ?? ""} /></Field>
          <Field label="Maximum contract value (€)"><Input name="maxBudget" type="number" min={0} defaultValue={profile.preferences.maxBudget ?? ""} /></Field>
          <fieldset className="sm:col-span-2">
            <legend className="mb-1.5 text-[13px] font-medium">Contract types</legend>
            <div className="flex gap-4 text-[13px]">
              {(["works", "supplies", "services"] as const).map((t) => (
                <label key={t} className="flex items-center gap-2 capitalize"><input type="checkbox" name="contractTypes" value={t} defaultChecked={profile.preferences.contractTypes.includes(t)} /> {t}</label>
              ))}
            </div>
          </fieldset>
          <Field label="Minimum days to prepare a bid"><Input name="minDaysToDeadline" type="number" min={0} max={120} defaultValue={profile.preferences.minDaysToDeadline} /></Field>
          <Field label="Exclude keywords" hint="Comma-separated."><Input name="excludeKeywords" defaultValue={profile.preferences.excludeKeywords.join(", ")} /></Field>
        </div>
      )}
    </div>
  );
}

/** Hidden inputs to carry over profile values not shown in a partial form. */
export function ProfileHidden({ profile, omit }: { profile: CompanyProfile; omit: string[] }) {
  const out: React.ReactNode[] = [];
  const add = (name: string, v: string | number | undefined) => { if (!omit.includes(name) && v !== undefined) out.push(<input key={`${name}:${v}:${out.length}`} type="hidden" name={name} value={v} />); };
  add("description", profile.description);
  add("services", profile.services.join("\n"));
  profile.cpvCodes.forEach((c) => add("cpvCodes", c));
  profile.operatingRegions.forEach((r) => add("operatingRegions", r));
  add("employees", profile.employees);
  add("annualTurnover", profile.annualTurnover);
  add("resources", profile.resources.join("\n"));
  add("minBudget", profile.preferences.minBudget);
  add("maxBudget", profile.preferences.maxBudget);
  profile.preferences.contractTypes.forEach((t) => add("contractTypes", t));
  add("excludeKeywords", profile.preferences.excludeKeywords.join(", "));
  add("minDaysToDeadline", profile.preferences.minDaysToDeadline);
  return <>{out}</>;
}
