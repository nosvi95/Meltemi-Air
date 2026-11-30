import Link from "next/link";
import { FolderKanban } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Progress, SampleBadge, Table, Td, Th } from "@/components/ui/primitives";
import { fmtDate, relativeDays } from "@/lib/utils";

export const metadata = { title: "Bids" };

const STATUS_TONE = { draft: "neutral", in_review: "warn", approved: "ok", submitted_externally: "info", archived: "neutral" } as const;

export default async function Bids() {
  const ctx = await requireOrg();
  const d = db();
  const bids = forOrg(d.bids, ctx.orgId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <>
      <PageHeader title="Bids" description="Proposal workspaces for tenders you decided to pursue. TenderOS prepares drafts — submission always happens on ΕΣΗΔΗΣ by your team." />
      <Card>
        {bids.length === 0 ? <EmptyState icon={<FolderKanban className="h-6 w-6" />} title="No bids yet" description="Start a bid workspace from a tender’s Overview or Go / No-Go tab." action={<ButtonLink href="/app/tenders">Find a tender</ButtonLink>} /> : (
          <Table>
            <thead><tr><Th>Bid</Th><Th>Status</Th><Th>Sections approved</Th><Th>Open inputs</Th><Th>Deadline</Th><Th>Updated</Th></tr></thead>
            <tbody>
              {bids.map((b) => {
                const t = d.tenders.find((x) => x.id === b.tenderId)!;
                const secs = forOrg(d.bidSections, ctx.orgId).filter((s) => s.bidId === b.id);
                const approved = secs.filter((s) => s.status === "approved").length;
                const missing = secs.reduce((n, s) => n + s.missingInputs.length, 0);
                return (
                  <tr key={b.id} className="hover:bg-paper/50">
                    <Td><Link href={`/app/bids/${b.id}`} className="font-medium hover:underline">{t.title}</Link><div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">{t.isSample && <SampleBadge />}{t.authority}</div></Td>
                    <Td><Badge tone={STATUS_TONE[b.status]}>{b.status.replace("_", " ")}</Badge></Td>
                    <Td className="min-w-36"><div className="tabular text-xs text-muted">{approved}/{secs.length}</div><Progress value={secs.length ? (approved / secs.length) * 100 : 0} tone="ok" /></Td>
                    <Td className="tabular">{missing ? <Badge tone="warn">{missing}</Badge> : <Badge tone="ok">0</Badge>}</Td>
                    <Td className="whitespace-nowrap">{fmtDate(t.deadlineAt)}<div className="text-xs text-muted">{relativeDays(t.deadlineAt)}</div></Td>
                    <Td className="whitespace-nowrap text-muted">{fmtDate(b.updatedAt)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
