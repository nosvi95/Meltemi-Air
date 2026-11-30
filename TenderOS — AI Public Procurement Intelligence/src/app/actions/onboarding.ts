"use server";

import { requireAuth, getOrgContext } from "@/lib/auth/context";
import { setActiveOrg } from "@/lib/auth/session";
import { createOrganisation, OrgSchema, updateProfile, addCapability, CapabilitySchema } from "@/lib/services/org";
import { parseProfileForm } from "@/lib/services/profile-form";
import { db, persist } from "@/lib/db/store";
import { run, type ActionResult } from "@/lib/actions/result";
import { audit } from "@/lib/security/audit";
import { track } from "@/lib/analytics/server";
import { can } from "@/lib/auth/permissions";


export async function createOrgAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const auth = await requireAuth();
    const existing = await getOrgContext();
    const input = OrgSchema.parse(Object.fromEntries(fd));
    if (existing && existing.org.onboardingStep < 4) {
      // Editing step 1 of an in-progress onboarding.
      Object.assign(existing.org, { ...input, vatNumber: input.vatNumber || undefined, onboardingStep: Math.max(existing.org.onboardingStep, 2) });
      persist();
      return { ok: true, redirect: "/onboarding?step=2" };
    }
    const org = createOrganisation(auth.user.id, input);
    org.onboardingStep = 2;
    persist();
    await setActiveOrg(org.id);
    audit({ orgId: org.id, user: auth.user }, "org.create", "organisation", org.id);
    track(auth.user.id, "onboarding_step_completed", { step: 1 });
    return { ok: true, redirect: "/onboarding?step=2" };
  });
}

export async function onboardingProfileAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await getOrgContext();
    if (!ctx || !can(ctx.role, "profile.edit")) return { ok: false, error: "Not permitted." };
    updateProfile(ctx.orgId, parseProfileForm(fd));
    ctx.org.onboardingStep = Math.max(ctx.org.onboardingStep, 3);
    persist();
    track(ctx.user.id, "onboarding_step_completed", { step: 2 });
    return { ok: true, redirect: "/onboarding?step=3" };
  });
}

export async function onboardingCapabilityAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await getOrgContext();
    if (!ctx || !can(ctx.role, "profile.edit")) return { ok: false, error: "Not permitted." };
    const input = CapabilitySchema.parse(Object.fromEntries([...fd.entries()].filter(([, v]) => v !== "")));
    addCapability(ctx.orgId, ctx.user.id, input);
    return { ok: true, message: `Added “${input.label}”.` };
  });
}

export async function completeOnboardingAction(_: ActionResult, _fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return { ok: false, error: "No organisation." };
    ctx.org.onboardingStep = 4;
    persist();
    audit(ctx, "org.onboarding_completed", "organisation", ctx.orgId);
    track(ctx.user.id, "onboarding_completed", { approvedCapabilities: db().capabilities.filter((c) => c.orgId === ctx.orgId).length });
    return { ok: true, redirect: "/app" };
  });
}
