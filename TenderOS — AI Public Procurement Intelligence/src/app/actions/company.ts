"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import crypto from "node:crypto";
import { requirePermission } from "@/lib/auth/context";
import { run, type ActionResult } from "@/lib/actions/result";
import { addCapability, applyRetention, CapabilitySchema, changeRole, deleteCapability, inviteMember, OrgSchema, removeMember, reviewCapability, updateProfile } from "@/lib/services/org";
import { CompanyDocInput, deleteCompanyDocument, uploadCompanyDocument } from "@/lib/services/documents";
import { db, persist } from "@/lib/db/store";
import { ROLES } from "@/lib/types";
import { audit } from "@/lib/security/audit";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { track } from "@/lib/analytics/server";
import { plans } from "@/lib/billing/plans";
import { parseProfileForm } from "@/lib/services/profile-form";

export async function updateProfileAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("profile.edit");
    const p = updateProfile(ctx.orgId, parseProfileForm(fd));
    audit(ctx, "profile.update", "company_profile", ctx.orgId, { version: p.version });
    track(ctx.user.id, "profile_completion_updated");
    revalidatePath("/app", "layout");
    return { ok: true, message: `Profile saved (version ${p.version}). Matches will use the updated profile next time they are computed.` };
  });
}

export async function addCapabilityAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("profile.edit");
    const input = CapabilitySchema.parse(Object.fromEntries([...fd.entries()].filter(([, v]) => v !== "")));
    const c = addCapability(ctx.orgId, ctx.user.id, input);
    audit(ctx, "capability.add", "company_capability", c.id);
    revalidatePath("/app/company");
    return { ok: true, message: `Added “${c.label}”.` };
  });
}

export async function reviewCapabilityAction(fd: FormData) {
  const ctx = await requirePermission("capability.approve");
  const id = z.string().parse(fd.get("capabilityId"));
  const decision = z.enum(["approved", "rejected"]).parse(fd.get("decision"));
  const edits = { label: fd.get("label") ? String(fd.get("label")).slice(0, 200) : undefined, value: fd.get("value") ? Number(fd.get("value")) : undefined, validUntil: fd.has("validUntil") ? String(fd.get("validUntil")) : undefined };
  reviewCapability(ctx.orgId, ctx.user.id, id, decision, edits);
  audit(ctx, `capability.${decision}`, "company_capability", id);
  revalidatePath("/app/company");
}

export async function deleteCapabilityAction(fd: FormData) {
  const ctx = await requirePermission("profile.edit");
  const id = z.string().parse(fd.get("capabilityId"));
  deleteCapability(ctx.orgId, id);
  audit(ctx, "capability.delete", "company_capability", id);
  revalidatePath("/app/company");
}

export async function uploadCompanyDocAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("documents.upload");
    enforceRateLimit(`upload:${ctx.user.id}`, 30, 60 * 60_000);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a file." };
    const input = CompanyDocInput.parse(Object.fromEntries([...fd.entries()].filter(([k, v]) => k !== "file" && v !== "")));
    const { doc, extracted } = await uploadCompanyDocument({ orgId: ctx.orgId, userId: ctx.user.id }, file, input);
    audit(ctx, "company_document.upload", "company_document", doc.id, { category: doc.category });
    track(ctx.user.id, "document_uploaded", { kind: "company", category: doc.category });
    revalidatePath("/app", "layout");
    if (doc.extractionError) return { ok: true, message: `Uploaded. ${doc.extractionError}` };
    return { ok: true, message: extracted ? `Uploaded. ${extracted} item(s) extracted and waiting for your review in Company profile.` : "Uploaded. No structured items were found to extract." };
  });
}

export async function deleteCompanyDocAction(fd: FormData) {
  const ctx = await requirePermission("documents.delete");
  const id = z.string().parse(fd.get("documentId"));
  deleteCompanyDocument({ orgId: ctx.orgId, userId: ctx.user.id }, id);
  audit(ctx, "company_document.delete", "company_document", id);
  revalidatePath("/app", "layout");
}

// ─── Team ────────────────────────────────────────────────────────────
export async function inviteAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("members.manage");
    const input = z.object({ email: z.string().trim().email(), name: z.string().trim().max(100).optional(), role: z.enum(ROLES) }).parse(Object.fromEntries(fd));
    const temp = crypto.randomBytes(9).toString("base64url");
    const existed = db().users.some((u) => u.email === input.email.toLowerCase());
    const user = inviteMember(ctx.orgId, ctx.user.id, input.email, input.role, input.name ?? "", temp);
    audit(ctx, "member.invite", "organisation_member", user.id, { role: input.role });
    revalidatePath("/app/team");
    const emailConfigured = Boolean(process.env.RESEND_API_KEY);
    return {
      ok: true,
      message: existed
        ? `${input.email} already had a TenderOS account and now has access to this workspace.`
        : `Account created for ${input.email}. Temporary password: ${temp} — share it securely; it is shown only once.${emailConfigured ? "" : " (Email delivery is not configured, so no invitation email was sent.)"}`,
    };
  });
}

export async function changeRoleAction(fd: FormData) {
  const ctx = await requirePermission("members.manage");
  const memberId = z.string().parse(fd.get("memberId"));
  const role = z.enum(ROLES).parse(fd.get("role"));
  changeRole(ctx.orgId, ctx.role, memberId, role);
  audit(ctx, "member.role_change", "organisation_member", memberId, { role });
  revalidatePath("/app/team");
}

export async function removeMemberAction(fd: FormData) {
  const ctx = await requirePermission("members.manage");
  const memberId = z.string().parse(fd.get("memberId"));
  removeMember(ctx.orgId, memberId);
  audit(ctx, "member.remove", "organisation_member", memberId);
  revalidatePath("/app/team");
}

// ─── Settings ────────────────────────────────────────────────────────
export async function updateOrgAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("org.manage");
    const input = OrgSchema.parse(Object.fromEntries(fd));
    Object.assign(ctx.org, { ...input, vatNumber: input.vatNumber || undefined });
    persist();
    audit(ctx, "org.update", "organisation", ctx.orgId);
    revalidatePath("/app", "layout");
    return { ok: true, message: "Organisation details saved." };
  });
}

export async function notificationPrefsAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const { getOrgContext } = await import("@/lib/auth/context");
    const ctx = await getOrgContext();
    if (!ctx) return { ok: false, error: "Not signed in." };
    const d = db();
    let p = d.notificationPrefs.find((x) => x.userId === ctx.user.id && x.orgId === ctx.orgId);
    if (!p) { p = { userId: ctx.user.id, orgId: ctx.orgId, emailDeadlines: true, emailAssignments: true, emailDocumentExpiry: true, deadlineReminderDays: [14, 7, 3, 1] }; d.notificationPrefs.push(p); }
    p.emailDeadlines = fd.get("emailDeadlines") === "on";
    p.emailAssignments = fd.get("emailAssignments") === "on";
    p.emailDocumentExpiry = fd.get("emailDocumentExpiry") === "on";
    p.deadlineReminderDays = String(fd.get("deadlineReminderDays") ?? "").split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 90).slice(0, 6);
    persist();
    return { ok: true, message: `Preferences saved.${process.env.RESEND_API_KEY ? "" : " Email delivery is not configured yet; in-app notifications are active."}` };
  });
}

export async function changePlanAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("billing.manage");
    const key = z.enum(["starter", "professional", "business", "enterprise"]).parse(fd.get("plan"));
    const sub = db().subscriptions.find((s) => s.orgId === ctx.orgId)!;
    const from = sub.plan;
    sub.plan = key;
    persist();
    audit(ctx, "subscription.change", "subscription", ctx.orgId, { from, to: key, paymentCollected: false });
    track(ctx.user.id, "subscription_changed", { from, to: key });
    revalidatePath("/app", "layout");
    const p = plans().find((x) => x.key === key)!;
    return { ok: true, message: `Plan limits switched to ${p.name}. No payment was taken: a billing provider is not connected in this deployment.` };
  });
}

export async function retentionAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await requirePermission("retention.manage");
    const days = z.coerce.number().int().min(30).max(3650).parse(fd.get("days"));
    ctx.org.dataRetentionDays = days;
    persist();
    const removed = fd.get("applyNow") === "on" ? applyRetention(ctx.orgId) : 0;
    audit(ctx, "retention.update", "organisation", ctx.orgId, { days, removed });
    return { ok: true, message: `Retention set to ${days} days.${removed ? ` ${removed} old log record(s) removed.` : ""}` };
  });
}
