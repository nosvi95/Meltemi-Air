import Link from "next/link";
import { SearchX } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { SearchSchema, searchTenders } from "@/lib/services/tenders";
import { CPV } from "@/lib/reference/cpv";
import { GR_REGIONS, regionLabel } from "@/lib/reference/regions";
import { SOURCES, getSource } from "@/lib/sources/registry";
import { consume } from "@/lib/billing/usage";
import { track } from "@/lib/analytics/server";
import { Badge, Button, ButtonLink, Card, EmptyState, Input, Label, PageHeader, SampleBadge, Select, Table, Td, Th } from "@/components/ui/primitives";
import { TenderStatusBadge } from "@/components/ui/status";
import { PipelineSelect } from "@/components/tenders/pipeline-select";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { scoreAllAction } from "@/app/actions/tenders";
import { can } from "@/lib/auth/permissions";
import { cn, fmtDate, fmtEUR, relativeDays, daysUntil } from "@/lib/utils";

export const metadata = { title: "Tender discovery" };

export default async function Discovery({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requireOrg();
  const raw = await searchParams;
  const parsed = SearchSchema.safeParse(Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== "")));
  const p = parsed.success ? parsed.data : {};
  let limitHit: string | null = null;
  if (Object.keys(p).some((k) => k !== "page" && k !== "sort")) {
    try { consume(ctx.orgId, "tender_searches"); track(ctx.user.id, "tender_search", { filters: Object.keys(p).length }); }
    catch (e) { limitHit = e instanceof Error ? e.message : "Search limit reached."; }
  }
  const res = limitHit ? { total: 0, page: 1, pages: 1, rows: [] } : searchTenders(ctx.orgId, p);
  const qs = (patch: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams(Object.entries({ ...raw, ...patch }).filter(([, v]) => v !== undefined && v !== "") as [string, string][]);
    return `/app/tenders?${u.toString()}`;
  };
  const canPipeline = can(ctx.role, "tender.pipeline");
  const advancedOpen = ["authority", "minDuration", "maxDuration", "publishedFrom", "status", "source", "country"].some((k) => raw[k]);

  return (
    <>
      <PageHeader title="Tender discovery" description="Search public procurement notices from connected sources and your own imports."
        actions={<>
          {canPipeline && <ActionForm action={scoreAllAction}><SubmitButton variant="secondary" pendingText="Scoring…">Score all open tenders</SubmitButton></ActionForm>}
          {can(ctx.role, "tender.import") && <ButtonLink href="/app/tenders/import">Import from ΕΣΗΔΗΣ / ΚΗΜΔΗΣ</ButtonLink>}
        </>} />

      <Card className="mb-4 p-4">
        <form className="grid gap-3 md:grid-cols-2 lg:grid-cols-6" method="get">
          <div className="lg:col-span-2"><Label htmlFor="q">Keywords</Label><Input id="q" name="q" defaultValue={raw.q} placeholder="e.g. λογισμικό, platform, ΑΔΑΜ…" /></div>
          <div><Label>CPV</Label>
            <Select name="cpv" defaultValue={raw.cpv ?? ""}><option value="">Any</option>
              {CPV.map((c) => <option key={c.code} value={c.code}>{c.code.slice(0, 8)} · {c.en.slice(0, 40)}</option>)}
            </Select>
          </div>
          <div><Label>Region</Label>
            <Select name="region" defaultValue={raw.region ?? ""}><option value="">All regions</option>{GR_REGIONS.map((r) => <option key={r.key} value={r.key}>{r.en}</option>)}</Select>
          </div>
          <div><Label>Contract type</Label>
            <Select name="contractType" defaultValue={raw.contractType ?? ""}><option value="">Any</option><option value="works">Works</option><option value="supplies">Supplies</option><option value="services">Services</option></Select>
          </div>
          <div><Label>Sort by</Label>
            <Select name="sort" defaultValue={raw.sort ?? "deadline"}><option value="deadline">Deadline (soonest)</option><option value="match">Match score</option><option value="published">Newest</option><option value="value">Value (highest)</option></Select>
          </div>
          <div><Label>Min value (€)</Label><Input name="minValue" type="number" min={0} defaultValue={raw.minValue} /></div>
          <div><Label>Max value (€)</Label><Input name="maxValue" type="number" min={0} defaultValue={raw.maxValue} /></div>
          <div><Label>Deadline from</Label><Input name="deadlineFrom" type="date" defaultValue={raw.deadlineFrom} /></div>
          <div><Label>Deadline to</Label><Input name="deadlineTo" type="date" defaultValue={raw.deadlineTo} /></div>
          <div><Label>Sample data</Label>
            <Select name="includeSamples" defaultValue={raw.includeSamples ?? "1"}><option value="1">Show (badged)</option><option value="0">Hide</option></Select>
          </div>
          <details className="md:col-span-2 lg:col-span-6" open={advancedOpen}>
            <summary className="cursor-pointer text-[13px] font-medium text-accent-600">Advanced filters</summary>
            <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-6">
              <div className="lg:col-span-2"><Label>Contracting authority</Label><Input name="authority" defaultValue={raw.authority} /></div>
              <div><Label>Status</Label><Select name="status" defaultValue={raw.status ?? ""}><option value="">Any</option><option value="open">Open</option><option value="closed">Closed</option><option value="awarded">Awarded</option><option value="cancelled">Cancelled</option></Select></div>
              <div><Label>Source</Label><Select name="source" defaultValue={raw.source ?? ""}><option value="">All</option>{SOURCES.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</Select></div>
              <div><Label>Country</Label><Select name="country" defaultValue={raw.country ?? ""}><option value="">Any</option><option value="GR">Greece</option></Select></div>
              <div><Label>Published from</Label><Input name="publishedFrom" type="date" defaultValue={raw.publishedFrom} /></div>
              <div><Label>Min duration (months)</Label><Input name="minDuration" type="number" min={0} defaultValue={raw.minDuration} /></div>
              <div><Label>Max duration (months)</Label><Input name="maxDuration" type="number" min={0} defaultValue={raw.maxDuration} /></div>
            </div>
          </details>
          <div className="flex items-center gap-2 md:col-span-2 lg:col-span-6">
            <Button type="submit">Search</Button>
            <ButtonLink href="/app/tenders" variant="ghost">Reset</ButtonLink>
            <span className="ml-auto text-[13px] text-muted tabular">{res.total} result{res.total === 1 ? "" : "s"}</span>
          </div>
        </form>
      </Card>

      {limitHit && <div className="mb-4 rounded-md border border-warn-700/25 bg-warn-50 px-3.5 py-2.5 text-[13px] text-warn-700">{limitHit}</div>}

      <Card>
        {res.rows.length === 0 ? (
          <EmptyState icon={<SearchX className="h-6 w-6" />} title="No tenders match these filters" description="Widen the filters, or import a tender you found on ΕΣΗΔΗΣ, ΚΗΜΔΗΣ or Διαύγεια." action={<ButtonLink href="/app/tenders" variant="secondary">Clear filters</ButtonLink>} />
        ) : (
          <Table>
            <thead><tr><Th>Tender</Th><Th>Authority</Th><Th className="text-right">Value</Th><Th>Deadline</Th><Th className="text-center">Match</Th><Th>Pipeline</Th></tr></thead>
            <tbody>
              {res.rows.map(({ tender: t, match, pipeline }) => {
                const days = daysUntil(t.deadlineAt);
                return (
                  <tr key={t.id} className="hover:bg-paper/50">
                    <Td className="min-w-[280px] max-w-[440px]">
                      <Link href={`/app/tenders/${t.id}`} className="font-medium text-ink hover:underline">{t.title}</Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        {t.isSample && <SampleBadge />}
                        <Badge tone="neutral">{getSource(t.sourceKey).name.split(" —")[0]}</Badge>
                        <TenderStatusBadge status={t.status} />
                        <span className="capitalize">{t.contractType}</span>·<span>{regionLabel(t.region)}</span>·<span className="font-mono">{t.cpvCodes[0]}</span>
                      </div>
                    </Td>
                    <Td className="max-w-[220px] text-muted">{t.authority}</Td>
                    <Td className="whitespace-nowrap text-right tabular">{fmtEUR(t.estimatedValue)}</Td>
                    <Td className="whitespace-nowrap">
                      <div className="tabular">{fmtDate(t.deadlineAt)}</div>
                      <div className={cn("text-xs", days !== null && days >= 0 && days <= 7 ? "font-medium text-bad-700" : "text-muted")}>{relativeDays(t.deadlineAt)}</div>
                    </Td>
                    <Td className="text-center">
                      {match ? <Link href={`/app/tenders/${t.id}/match`} className={cn("tabular inline-block min-w-10 rounded px-1.5 py-0.5 text-sm font-semibold", match.band === "strong" ? "bg-ok-50 text-ok-700" : match.band === "moderate" ? "bg-warn-50 text-warn-700" : "bg-black/[.04] text-muted")}>{match.score}</Link> : <span className="text-xs text-muted">—</span>}
                    </Td>
                    <Td><PipelineSelect tenderId={t.id} value={pipeline} disabled={!canPipeline} /></Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        {res.pages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[13px]">
            <span className="text-muted">Page {res.page} of {res.pages}</span>
            <div className="flex gap-2">
              {res.page > 1 && <ButtonLink size="sm" variant="secondary" href={qs({ page: res.page - 1 })}>Previous</ButtonLink>}
              {res.page < res.pages && <ButtonLink size="sm" variant="secondary" href={qs({ page: res.page + 1 })}>Next</ButtonLink>}
            </div>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-muted">Match scores appear once a tender has been scored against your profile (open a tender or use “Score all open tenders”). Sample records are fictional and never represent real opportunities.</p>
    </>
  );
}
