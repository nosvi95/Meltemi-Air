import { NextResponse } from "next/server";
import { getOrgContext } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { readFile } from "@/lib/db/files";
import { audit } from "@/lib/security/audit";

/** Authenticated, organisation-scoped file download. Never serves another org's file. */
export async function GET(_req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const ctx = await getOrgContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const d = db();
  const doc = kind === "tender"
    ? d.tenderDocuments.find((x) => x.id === id && x.orgId === ctx.orgId)
    : kind === "company" ? d.companyDocuments.find((x) => x.id === id && x.orgId === ctx.orgId) : undefined;
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const buf = readFile(ctx.orgId, doc.storageKey);
  audit(ctx, "file.download", `${kind}_document`, id);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": doc.mime,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
