import "server-only";
import { db, newId, nowIso, persist } from "@/lib/db/store";

export function audit(
  ctx: { orgId?: string | null; user?: { id: string } | null },
  action: string,
  entity: string,
  entityId?: string,
  meta?: Record<string, unknown>,
) {
  db().auditLogs.push({
    id: newId(),
    orgId: ctx.orgId ?? null,
    userId: ctx.user?.id ?? null,
    action,
    entity,
    entityId,
    meta,
    createdAt: nowIso(),
  });
  persist();
}
