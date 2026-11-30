import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db/store";
import type { Organisation, OrganisationMember, Role, User } from "@/lib/types";
import { can, type Permission } from "./permissions";
import { ORG_COOKIE, SESSION_COOKIE, readSessionToken } from "./session";

export interface AuthContext {
  user: User;
  memberships: (OrganisationMember & { org: Organisation })[];
}

export interface OrgContext extends AuthContext {
  org: Organisation;
  member: OrganisationMember;
  role: Role;
  orgId: string;
}

export class PermissionError extends Error {
  constructor(permission: string) {
    super(`You do not have permission to perform this action (${permission}).`);
  }
}

export async function getAuth(): Promise<AuthContext | null> {
  const jar = await cookies();
  const uid = readSessionToken(jar.get(SESSION_COOKIE)?.value);
  if (!uid) return null;
  const d = db();
  const user = d.users.find((u) => u.id === uid);
  if (!user) return null;
  const memberships = d.members
    .filter((m) => m.userId === uid && m.status === "active")
    .map((m) => ({ ...m, org: d.organisations.find((o) => o.id === m.orgId)! }))
    .filter((m) => m.org);
  return { user, memberships };
}

export async function requireAuth(): Promise<AuthContext> {
  const auth = await getAuth();
  if (!auth) redirect("/login");
  return auth;
}

export async function getOrgContext(): Promise<OrgContext | null> {
  const auth = await getAuth();
  if (!auth || auth.memberships.length === 0) return null;
  const jar = await cookies();
  const preferred = jar.get(ORG_COOKIE)?.value;
  const m = auth.memberships.find((x) => x.orgId === preferred) ?? auth.memberships[0];
  return { ...auth, org: m.org, member: m, role: m.role, orgId: m.orgId };
}

/** For pages: redirects to login / onboarding as needed. */
export async function requireOrg(opts: { allowIncompleteOnboarding?: boolean } = {}): Promise<OrgContext> {
  const auth = await requireAuth();
  if (auth.memberships.length === 0) redirect("/onboarding");
  const ctx = (await getOrgContext())!;
  if (!opts.allowIncompleteOnboarding && ctx.org.onboardingStep < 4) redirect("/onboarding");
  return ctx;
}

/** For server actions: throws instead of redirecting so the UI can show the error. */
export async function requirePermission(permission: Permission): Promise<OrgContext> {
  const ctx = await getOrgContext();
  if (!ctx) throw new Error("Not signed in.");
  if (!can(ctx.role, permission)) throw new PermissionError(permission);
  return ctx;
}
