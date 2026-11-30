import type { Role } from "@/lib/types";

/** Role-based permission matrix. Enforced server-side on every mutation. */
export const PERMISSIONS = {
  "org.manage": ["owner", "admin"],
  "billing.manage": ["owner"],
  "members.manage": ["owner", "admin"],
  "retention.manage": ["owner"],
  "audit.view": ["owner", "admin"],
  "profile.edit": ["owner", "admin", "procurement_manager"],
  "capability.approve": ["owner", "admin", "procurement_manager"],
  "documents.upload": ["owner", "admin", "procurement_manager", "bid_specialist", "member"],
  "documents.delete": ["owner", "admin", "procurement_manager"],
  "tender.import": ["owner", "admin", "procurement_manager", "bid_specialist"],
  "tender.analyse": ["owner", "admin", "procurement_manager", "bid_specialist"],
  "tender.pipeline": ["owner", "admin", "procurement_manager", "bid_specialist", "member"],
  "compliance.edit": ["owner", "admin", "procurement_manager", "bid_specialist", "member"],
  "compliance.verify": ["owner", "admin", "procurement_manager"],
  "decision.create": ["owner", "admin", "procurement_manager", "bid_specialist"],
  "decision.override": ["owner", "admin", "procurement_manager"],
  "bid.edit": ["owner", "admin", "procurement_manager", "bid_specialist", "member"],
  "bid.approve": ["owner", "admin", "procurement_manager"],
  "tasks.edit": ["owner", "admin", "procurement_manager", "bid_specialist", "member"],
  "outcome.record": ["owner", "admin", "procurement_manager"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Company Owner",
  admin: "Administrator",
  procurement_manager: "Procurement Manager",
  bid_specialist: "Bid Specialist",
  member: "Team Member",
  viewer: "Read-only",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: "Full control including billing, data retention and ownership transfer.",
  admin: "Manages team, settings and all procurement work. No billing.",
  procurement_manager: "Owns the company profile, approvals, verification and Go/No-Go overrides.",
  bid_specialist: "Analyses tenders, drafts proposals and prepares compliance packs.",
  member: "Contributes to assigned tasks, documents and proposal sections.",
  viewer: "Read-only access to the workspace.",
};
