import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg, getVisibleTender, NotFoundError } from "@/lib/services/scope";
import { getSource } from "@/lib/sources/registry";
import { cpvLabel } from "@/lib/reference/cpv";
import { regionLabel } from "@/lib/reference/regions";
import { Badge, Notice, SampleBadge } from "@/components/ui/primitives";
import { TenderStatusBadge } from "@/components/ui/status";
import { PipelineSelect } from "@/components/tenders/pipeline-select";
import { TenderTabs } from "@/components/tenders/tabs";
import { can } from "@/lib/auth/permissions";
import { fmtDate, fmtDateTime, fmtEUR, relativeDays } from "@/lib/utils";

export default async function TenderLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrg();
  let t;
  try { t = getVisibleTender(ctx.orgId, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  const d = db();
  const pipeline = d.pipeline.find((p) => p.orgId === ctx.orgId && p.tenderId === id)?.pipeline;
  const docs = forOrg(d.tenderDocuments, ctx.orgId).filter((x) => x.tenderId === id).length;
  const reqs = forOrg(d.requirements, ctx.orgId).filter((x) => x.tenderId === id && x.verification !== "rejected").length;
  const comp = forOrg(d.compliance, ctx.orgId).filter((x) => x.tenderId === id).length;
  const bid = d.bids.find((b) => b.orgId === ctx.orgId && b.tenderId === id && b.status !== "archived");
  const src = getSource(t.sourceKey);

  return (
    <>
      <div className="mb-1 text-[13px] text-muted"><Link href="/app/tenders" className="hover:underline">Tender discovery</Link> / <span className="font-mono">{t.externalId}</span></div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-4xl">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {t.isSample && <SampleBadge />}
            <TenderStatusBadge status={t.status} />
            <Badge tone="neutral">{src.name.split(" —")[0]}</Badge>
            {t.ownerOrgId && <Badge tone="info">Private import</Badge>}
          </div>
          <h1 className="text-[22px] font-semibold leading-snug tracking-tight">{t.title}</h1>
          <div className="mt-1 text-sm text-muted">{t.authority}</div>
        </div>
        <div className="flex items-center gap-2">
          {t.sourceUrl && <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border border-line-strong bg-white px-2.5 text-[13px] hover:bg-paper">Official notice <ExternalLink className="h-3.5 w-3.5" /></a>}
          <PipelineSelect tenderId={t.id} value={pipeline} disabled={!can(ctx.role, "tender.pipeline")} />
        </div>
      </div>

      {t.isSample && <Notice tone="sample" className="mb-4">This is a <b>fictional sample tender</b> for demonstration. It is not a real procurement opportunity.</Notice>}

      <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-[13px] sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Estimated value", fmtEUR(t.estimatedValue)],
          ["Submission deadline", <span key="d">{fmtDateTime(t.deadlineAt)}<br /><span className="text-xs text-muted">{relativeDays(t.deadlineAt)}</span></span>],
          ["Published", fmtDate(t.publishedAt)],
          ["Contract", <span key="c" className="capitalize">{t.contractType}{t.durationMonths ? ` · ${t.durationMonths} months` : ""}</span>],
          ["Place of performance", regionLabel(t.region) + (t.city ? `, ${t.city}` : "")],
          ["CPV", <span key="cpv" title={t.cpvCodes.map(cpvLabel).join("; ")} className="font-mono text-xs">{t.cpvCodes.join(", ") || "—"}</span>],
        ].map(([k, v]) => (
          <div key={k as string} className="bg-white px-3.5 py-2.5"><dt className="text-[11px] font-medium uppercase tracking-wider text-muted">{k}</dt><dd className="mt-0.5 font-medium tabular">{v}</dd></div>
        ))}
      </dl>

      <TenderTabs id={t.id} counts={{ docs, reqs, comp }} bidId={bid?.id} />
      <div className="mt-6">{children}</div>
    </>
  );
}
