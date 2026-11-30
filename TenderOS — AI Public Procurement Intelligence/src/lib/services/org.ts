import "server-only";
import { z } from "zod";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import { hashPassword } from "@/lib/auth/password";
import type { CompanyProfile, Organisation, Role } from "@/lib/types";
import { ROLES } from "@/lib/types";
import { plan } from "@/lib/billing/plans";
import { getOwned, NotFoundError } from "./scope";

export const OrgSchema = z.object({
  name: z.string().trim().min(2).max(120),
  legalName: z.string().trim().min(2).max(200),
  vatNumber: z.string().trim().regex(/^(EL)?\d{9}$/i, "Greek VAT numbers (ΑΦΜ) have 9 digits").optional().or(z.literal("")),
  registryNumber: z.string().trim().max(30).optional(),
  legalForm: z.string().trim().max(40).optional(),
  country: z.string().length(2).default("GR"),
  city: z.string().trim().max(80).optional(),
  region: z.string().max(40).optional(),
  sector: z.string().min(2).max(60),
  size: z.enum(["micro", "small", "medium", "large"]),
});

export function emptyProfile(orgId: string): CompanyProfile {
  return {
    orgId, description: "", services: [], cpvCodes: [], operatingRegions: [], turnoverHistory: [], resources: [],
    preferences: { contractTypes: ["works", "supplies", "services"], excludeKeywords: [], minDaysToDeadline: 10 },
    version: 1, updatedAt: nowIso(),
  };
}

export function createOrganisation(userId: string, input: z.infer<typeof OrgSchema>, isDemo = false): Organisation {
  const d = db();
  const org: Organisation = {
    id: newId(), name: input.name, legalName: input.legalName, vatNumber: input.vatNumber || undefined,
    registryNumber: input.registryNumber || undefined, legalForm: input.legalForm || undefined,
    country: input.country, city: input.city || undefined, region: input.region || undefined,
    sector: input.sector, size: input.size, onboardingStep: 1, isDemo, createdAt: nowIso(), dataRetentionDays: 730,
  };
  d.organisations.push(org);
  d.members.push({ id: newId(), orgId: org.id, userId, role: "owner", status: "active", createdAt: nowIso() });
  d.profiles.push(emptyProfile(org.id));
  const start = new Date();
  const end = new Date(start); end.setDate(end.getDate() + 14);
  d.subscriptions.push({ orgId: org.id, plan: "professional", status: "trialing", periodStart: start.toISOString(), periodEnd: end.toISOString() });
  d.notificationPrefs.push({ userId, orgId: org.id, emailDeadlines: true, emailAssignments: true, emailDocumentExpiry: true, deadlineReminderDays: [14, 7, 3, 1] });
  persist();
  return org;
}

export const ProfileSchema = z.object({
  description: z.string().max(4000).default(""),
  services: z.array(z.string().trim().min(1).max(120)).max(50),
  cpvCodes: z.array(z.string().regex(/^\d{8}-\d$/)).max(50),
  operatingRegions: z.array(z.string().max(40)).max(20),
  employees: z.coerce.number().int().min(0).max(100000).optional(),
  annualTurnover: z.coerce.number().min(0).optional(),
  resources: z.array(z.string().trim().min(1).max(200)).max(50),
  minBudget: z.coerce.number().min(0).optional(),
  maxBudget: z.coerce.number().min(0).optional(),
  contractTypes: z.array(z.enum(["works", "supplies", "services"])).min(1),
  excludeKeywords: z.array(z.string().max(60)).max(30),
  minDaysToDeadline: z.coerce.number().int().min(0).max(120),
});

export function updateProfile(orgId: string, input: z.infer<typeof ProfileSchema>) {
  const p = db().profiles.find((x) => x.orgId === orgId);
  if (!p) throw new NotFoundError("Profile");
  Object.assign(p, {
    description: input.description, services: input.services, cpvCodes: input.cpvCodes, operatingRegions: input.operatingRegions,
    employees: input.employees, annualTurnover: input.annualTurnover, resources: input.resources,
    preferences: { minBudget: input.minBudget, maxBudget: input.maxBudget, contractTypes: input.contractTypes, excludeKeywords: input.excludeKeywords, minDaysToDeadline: input.minDaysToDeadline },
    version: p.version + 1, updatedAt: nowIso(),
  });
  persist();
  return p;
}

export function profileCompleteness(orgId: string): { pct: number; missing: string[] } {
  const d = db();
  const p = d.profiles.find((x) => x.orgId === orgId)!;
  const caps = d.capabilities.filter((c) => c.orgId === orgId && c.status === "approved");
  const checks: [boolean, string][] = [
    [p.description.length > 40, "Company description"],
    [p.services.length > 0, "Services"],
    [p.cpvCodes.length > 0, "CPV codes"],
    [p.operatingRegions.length > 0, "Operating regions"],
    [p.annualTurnover !== undefined, "Annual turnover"],
    [p.employees !== undefined, "Employees"],
    [caps.some((c) => c.kind === "certification"), "At least one certification"],
    [caps.some((c) => c.kind === "project"), "At least one past project"],
    [d.companyDocuments.some((c) => c.orgId === orgId), "Company documents"],
  ];
  return { pct: Math.round((checks.filter((c) => c[0]).length / checks.length) * 100), missing: checks.filter((c) => !c[0]).map((c) => c[1]) };
}

export const CapabilitySchema = z.object({
  kind: z.enum(["certification", "project", "financial", "resource", "service", "registration"]),
  label: z.string().trim().min(2).max(200),
  description: z.string().max(2000).optional(),
  issuer: z.string().max(200).optional(),
  client: z.string().max(200).optional(),
  value: z.coerce.number().min(0).optional(),
  year: z.coerce.number().int().min(1950).max(2100).optional(),
  validUntil: z.string().optional(),
  cpvCodes: z.string().max(300).optional(),
});

export function addCapability(orgId: string, userId: string, input: z.infer<typeof CapabilitySchema>) {
  const cap = {
    id: newId(), orgId, kind: input.kind, label: input.label, description: input.description || undefined, issuer: input.issuer || undefined,
    client: input.client || undefined, value: input.value || undefined, year: input.year || undefined,
    validUntil: input.validUntil ? new Date(input.validUntil).toISOString() : undefined,
    cpvCodes: (input.cpvCodes ?? "").split(/[,\s]+/).filter((c) => /^\d{8}-\d$/.test(c)),
    // Manually entered by an authorised user = approved by that user.
    status: "approved" as const, source: "manual" as const, reviewedBy: userId, reviewedAt: nowIso(), createdAt: nowIso(),
  };
  db().capabilities.push(cap);
  bumpProfile(orgId);
  persist();
  return cap;
}

export function reviewCapability(orgId: string, userId: string, id: string, decision: "approved" | "rejected", edits?: Partial<z.infer<typeof CapabilitySchema>>) {
  const d = db();
  const cap = getOwned(d.capabilities, orgId, id, "Capability");
  if (edits?.label) cap.label = edits.label;
  if (edits?.value !== undefined) cap.value = edits.value || undefined;
  if (edits?.validUntil !== undefined) cap.validUntil = edits.validUntil ? new Date(edits.validUntil).toISOString() : undefined;
  cap.status = decision;
  cap.reviewedBy = userId;
  cap.reviewedAt = nowIso();
  // An approved turnover figure updates the profile's turnover history.
  if (decision === "approved" && cap.kind === "financial" && cap.value && cap.year) {
    const p = d.profiles.find((x) => x.orgId === orgId)!;
    p.turnoverHistory = [...p.turnoverHistory.filter((t) => t.year !== cap.year), { year: cap.year, amount: cap.value }].sort((a, b) => b.year - a.year);
    p.annualTurnover = p.turnoverHistory[0].amount;
  }
  bumpProfile(orgId);
  persist();
}

export function deleteCapability(orgId: string, id: string) {
  const d = db();
  getOwned(d.capabilities, orgId, id, "Capability");
  d.capabilities = d.capabilities.filter((c) => c.id !== id);
  bumpProfile(orgId);
  persist();
}

function bumpProfile(orgId: string) {
  const p = db().profiles.find((x) => x.orgId === orgId);
  if (p) { p.version++; p.updatedAt = nowIso(); }
}

// ─── Team ────────────────────────────────────────────────────────────
export function inviteMember(orgId: string, invitedBy: string, email: string, role: Role, name: string, tempPassword: string) {
  const d = db();
  const sub = d.subscriptions.find((s) => s.orgId === orgId);
  const limit = plan(sub?.plan ?? "starter").limits.members;
  const count = d.members.filter((m) => m.orgId === orgId).length;
  if (count >= limit) throw new Error(`Your plan allows ${limit} members. Upgrade to add more.`);
  if (role === "owner") throw new Error("Ownership can only be transferred, not granted by invitation.");
  const normalized = email.trim().toLowerCase();
  let user = d.users.find((u) => u.email === normalized);
  if (user && d.members.some((m) => m.orgId === orgId && m.userId === user!.id)) throw new Error("This person is already a member.");
  if (!user) {
    user = { id: newId(), email: normalized, name: name || normalized.split("@")[0], passwordHash: hashPassword(tempPassword), createdAt: nowIso() };
    d.users.push(user);
  }
  d.members.push({ id: newId(), orgId, userId: user.id, role, status: "active", invitedEmail: normalized, invitedBy, createdAt: nowIso() });
  d.notificationPrefs.push({ userId: user.id, orgId, emailDeadlines: true, emailAssignments: true, emailDocumentExpiry: false, deadlineReminderDays: [7, 3, 1] });
  persist();
  return user;
}

export function changeRole(orgId: string, actorRole: Role, memberId: string, role: Role) {
  const d = db();
  const m = getOwned(d.members, orgId, memberId, "Member");
  if (!ROLES.includes(role)) throw new Error("Invalid role.");
  if (m.role === "owner") throw new Error("The owner's role cannot be changed. Transfer ownership first.");
  if (role === "owner" && actorRole !== "owner") throw new Error("Only the owner can transfer ownership.");
  if (role === "owner") {
    const current = d.members.find((x) => x.orgId === orgId && x.role === "owner");
    if (current) current.role = "admin";
  }
  m.role = role;
  persist();
}

export function removeMember(orgId: string, memberId: string) {
  const d = db();
  const m = getOwned(d.members, orgId, memberId, "Member");
  if (m.role === "owner") throw new Error("The owner cannot be removed.");
  d.members = d.members.filter((x) => x.id !== memberId);
  persist();
}

/** GDPR: export everything the organisation owns as JSON. */
export function exportOrgData(orgId: string) {
  const d = db();
  const own = <T extends { orgId: string }>(xs: T[]) => xs.filter((x) => x.orgId === orgId);
  const memberIds = new Set(own(d.members).map((m) => m.userId));
  return {
    exportedAt: nowIso(),
    organisation: d.organisations.find((o) => o.id === orgId),
    members: own(d.members).map((m) => ({ ...m, user: (({ passwordHash: _ph, ...u }) => u)(d.users.find((u) => u.id === m.userId)!) })),
    profile: d.profiles.find((p) => p.orgId === orgId),
    capabilities: own(d.capabilities),
    companyDocuments: own(d.companyDocuments).map(({ pages: _p, ...x }) => x),
    importedTenders: d.tenders.filter((t) => t.ownerOrgId === orgId),
    tenderDocuments: own(d.tenderDocuments).map(({ pages: _p, ...x }) => x),
    requirements: own(d.requirements), matches: own(d.matches), compliance: own(d.compliance), decisions: own(d.decisions),
    bids: own(d.bids), bidSections: own(d.bidSections), bidVersions: own(d.bidVersions), tasks: own(d.tasks),
    outcomes: own(d.outcomes), auditLogs: d.auditLogs.filter((a) => a.orgId === orgId), aiRuns: own(d.aiRuns),
    _note: `${memberIds.size} member(s). Original files are available from the Company Documents screen.`,
  };
}

/** Data retention: removes AI run logs and audit entries older than the org's retention window. */
export function applyRetention(orgId: string) {
  const d = db();
  const org = d.organisations.find((o) => o.id === orgId)!;
  const cutoff = new Date(Date.now() - org.dataRetentionDays * 86_400_000).toISOString();
  const before = d.aiRuns.length + d.auditLogs.length + d.notifications.length;
  d.aiRuns = d.aiRuns.filter((r) => r.orgId !== orgId || r.createdAt >= cutoff);
  d.auditLogs = d.auditLogs.filter((r) => r.orgId !== orgId || r.createdAt >= cutoff);
  d.notifications = d.notifications.filter((r) => r.orgId !== orgId || r.createdAt >= cutoff);
  persist();
  return before - (d.aiRuns.length + d.auditLogs.length + d.notifications.length);
}
