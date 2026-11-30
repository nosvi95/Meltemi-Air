import "server-only";
import { db } from "@/lib/db/store";
import type { Tender } from "@/lib/types";

export class NotFoundError extends Error {
  constructor(what = "Record") { super(`${what} not found.`); }
}

/** Tenant filter. All tenant-owned reads go through this (mirrors Postgres RLS). */
export function forOrg<T extends { orgId: string }>(items: T[], orgId: string): T[] {
  return items.filter((i) => i.orgId === orgId);
}

export function getOwned<T extends { id: string; orgId: string }>(items: T[], orgId: string, id: string, what?: string): T {
  const x = items.find((i) => i.id === id && i.orgId === orgId);
  if (!x) throw new NotFoundError(what);
  return x;
}

/** Public notices are visible to all; manual imports only to the importing org. */
export function visibleTenders(orgId: string): Tender[] {
  return db().tenders.filter((t) => t.ownerOrgId === null || t.ownerOrgId === orgId);
}

export function getVisibleTender(orgId: string, id: string): Tender {
  const t = db().tenders.find((x) => x.id === id && (x.ownerOrgId === null || x.ownerOrgId === orgId));
  if (!t) throw new NotFoundError("Tender");
  return t;
}
