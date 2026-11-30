import { NextResponse } from "next/server";
import { getOrgContext } from "@/lib/auth/context";
import { can } from "@/lib/auth/permissions";
import { exportOrgData } from "@/lib/services/org";
import { audit } from "@/lib/security/audit";

/** GDPR data export for the active organisation (owners and admins). */
export async function GET() {
  const ctx = await getOrgContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  if (!can(ctx.role, "org.manage")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  audit(ctx, "org.export", "organisation", ctx.orgId);
  return new NextResponse(JSON.stringify(exportOrgData(ctx.orgId), null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="tenderos-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
