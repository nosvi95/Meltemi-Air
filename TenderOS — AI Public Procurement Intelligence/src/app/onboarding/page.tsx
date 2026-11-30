import { redirect } from "next/navigation";
import { Check } from "lucide-react";
import { getOrgContext, requireAuth } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { Logo } from "@/components/brand/logo";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Card, Field, Input, Select } from "@/components/ui/primitives";
import { ProfileFields } from "@/components/forms/profile-fields";
import { CapabilityForm } from "@/components/forms/capability-form";
import { GR_REGIONS, SECTORS } from "@/lib/reference/regions";
import { completeOnboardingAction, createOrgAction, onboardingCapabilityAction, onboardingProfileAction } from "@/app/actions/onboarding";
import { logoutAction } from "@/app/actions/auth";
import { cn } from "@/lib/utils";

export const metadata = { title: "Set up your workspace" };

const STEPS = ["Company", "What you do", "Credentials", "Ready"];

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const auth = await requireAuth();
  const ctx = await getOrgContext();
  if (ctx && ctx.org.onboardingStep >= 4) redirect("/app");
  const sp = await searchParams;
  const maxStep = ctx ? ctx.org.onboardingStep : 1;
  const step = Math.min(Math.max(Number(sp.step) || maxStep, 1), maxStep);
  const profile = ctx ? db().profiles.find((p) => p.orgId === ctx.orgId)! : null;
  const caps = ctx ? db().capabilities.filter((c) => c.orgId === ctx.orgId) : [];

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-line bg-white px-6 py-3">
        <Logo />
        <form action={logoutAction}><button className="text-sm text-muted hover:text-ink">Sign out ({auth.user.email})</button></form>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <ol className="mb-8 flex items-center gap-2 text-[13px]">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span className={cn("flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold", i + 1 < step ? "border-ok-700 bg-ok-700 text-white" : i + 1 === step ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong text-muted")}>
                {i + 1 < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className={cn(i + 1 === step ? "font-medium" : "text-muted", "hidden sm:inline")}>{s}</span>
              {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-line-strong sm:w-10" />}
            </li>
          ))}
        </ol>

        {step === 1 && (
          <Card className="p-6">
            <h1 className="text-xl font-semibold">Tell us about your company</h1>
            <p className="mt-1 text-sm text-muted">This creates your organisation workspace. You can invite colleagues later.</p>
            <ActionForm action={createOrgAction} className="mt-6 grid gap-4 sm:grid-cols-2" onSuccessRefresh={false}>
              <Field label="Trading name"><Input name="name" required defaultValue={ctx?.org.name} /></Field>
              <Field label="Legal name"><Input name="legalName" required defaultValue={ctx?.org.legalName} /></Field>
              <Field label="VAT number (ΑΦΜ)" hint="9 digits; optional during trial."><Input name="vatNumber" inputMode="numeric" defaultValue={ctx?.org.vatNumber} /></Field>
              <Field label="ΓΕΜΗ number"><Input name="registryNumber" defaultValue={ctx?.org.registryNumber} /></Field>
              <Field label="Legal form">
                <Select name="legalForm" defaultValue={ctx?.org.legalForm ?? "S.A."}>
                  {["S.A.", "Ltd (ΕΠΕ)", "P.C. (ΙΚΕ)", "General Partnership (ΟΕ)", "Limited Partnership (ΕΕ)", "Sole proprietor", "Other"].map((x) => <option key={x}>{x}</option>)}
                </Select>
              </Field>
              <Field label="Sector">
                <Select name="sector" defaultValue={ctx?.org.sector ?? "IT services"}>{SECTORS.map((s) => <option key={s}>{s}</option>)}</Select>
              </Field>
              <Field label="City"><Input name="city" defaultValue={ctx?.org.city} /></Field>
              <Field label="Region">
                <Select name="region" defaultValue={ctx?.org.region ?? "attica"}>{GR_REGIONS.map((r) => <option key={r.key} value={r.key}>{r.en}</option>)}</Select>
              </Field>
              <Field label="Company size">
                <Select name="size" defaultValue={ctx?.org.size ?? "small"}>
                  <option value="micro">Micro (&lt;10 employees)</option><option value="small">Small (10–49)</option><option value="medium">Medium (50–249)</option><option value="large">Large (250+)</option>
                </Select>
              </Field>
              <input type="hidden" name="country" value="GR" />
              <div className="flex items-end justify-end sm:col-span-2"><SubmitButton pendingText="Saving…">Continue</SubmitButton></div>
            </ActionForm>
          </Card>
        )}

        {step === 2 && profile && (
          <Card className="p-6">
            <h1 className="text-xl font-semibold">What do you deliver, and where?</h1>
            <p className="mt-1 text-sm text-muted">This drives tender matching. Be specific — you can refine it anytime.</p>
            <ActionForm action={onboardingProfileAction} className="mt-6" onSuccessRefresh={false}>
              <ProfileFields profile={profile} />
              <div className="mt-6 flex justify-between">
                <a href="/onboarding?step=1" className="text-sm text-muted hover:text-ink">← Back</a>
                <SubmitButton pendingText="Saving…">Continue</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        )}

        {step === 3 && (
          <Card className="p-6">
            <h1 className="text-xl font-semibold">Add your credentials</h1>
            <p className="mt-1 text-sm text-muted">Past contracts and certifications are what qualify you. Add a few now, or upload documents later and review what TenderOS extracts.</p>
            {caps.length > 0 && (
              <ul className="mt-5 divide-y divide-line rounded-md border border-line">
                {caps.map((c) => (
                  <li key={c.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span>{c.label}{c.value ? ` · €${c.value.toLocaleString("en")}` : ""}</span>
                    <Badge tone="ok">{c.kind}</Badge>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-5 rounded-md border border-dashed border-line-strong p-4">
              <CapabilityForm action={onboardingCapabilityAction} />
            </div>
            <ActionForm action={completeOnboardingAction} className="mt-6 flex items-center justify-between" onSuccessRefresh={false}>
              <a href="/onboarding?step=2" className="text-sm text-muted hover:text-ink">← Back</a>
              <SubmitButton pendingText="Finishing…">{caps.length ? "Finish setup" : "Skip for now"}</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </div>
  );
}
