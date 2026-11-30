import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, FileWarning } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { profileCompleteness } from "@/lib/services/org";
import { orgAnalytics } from "@/lib/services/analytics";
import { Badge, ButtonLink, Card, CardHeader, EmptyState, PageHeader, Progress, SampleBadge, ScoreRing, Stat, Table, Td, Th } from "@/components/ui/primitives";
import { BandBadge } from "@/components/ui/status";
import { daysUntil, fmtDate, fmtEUR, relativeDays } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const ctx = await requireOrg();
  const d = db();
  const a = orgAnalytics(ctx.orgId);
  const completeness = profileCompleteness(ctx.orgId);
  const tenders = new Map(d.tenders.map((t) => [t.id, t]));
  const pipeline = forOrg(d.pipeline, ctx.orgId).filter((p) => p.pipeline !== "dismissed");
  const now = new Date().toISOString();

  const topMatches = forOrg(d.matches, ctx.orgId)
    .filter((m) => { const t = tenders.get(m.tenderId); return t && t.status === "open" && (!t.deadlineAt || t.deadlineAt > now) && m.feedback !== "dismissed"; })
    .sort((x, y) => y.score - x.score).slice(0, 6);
  const deadlines = pipeline.map((p) => ({ p, t: tenders.get(p.tenderId)! })).filter(({ t }) => t?.deadlineAt && t.deadlineAt >= now && ["watching", "evaluating", "preparing"].includes(pipelineOf(pipeline, t.id)))
    .sort((x, y) => x.t.deadlineAt!.localeCompare(y.t.deadlineAt!)).slice(0, 6);
  const myTasks = forOrg(d.tasks, ctx.orgId).filter((t) => t.assigneeId === ctx.user.id && t.status !== "done").sort((x, y) => (x.dueAt ?? "9").localeCompare(y.dueAt ?? "9")).slice(0, 6);
  const expiring = forOrg(d.companyDocuments, ctx.orgId).filter((x) => x.expiresAt && (daysUntil(x.expiresAt) ?? 99) <= 30);
  const issues = forOrg(d.issues, ctx.orgId);
  const pendingCaps = forOrg(d.capabilities, ctx.orgId).filter((c) => c.status === "pending_review").length;

  return (
    <>
      <PageHeader title={`Good ${greeting()}, ${ctx.user.name.split(" ")[0]}`} description="Your procurement pipeline at a glance."
        actions={<><ButtonLink href="/app/tenders/import" variant="secondary">Import tender</ButtonLink><ButtonLink href="/app/tenders">Discover tenders</ButtonLink></>} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Tracked opportunities" value={pipeline.length} hint={`${a.activeBids} bid${a.activeBids === 1 ? "" : "s"} in preparation`} />
        <Stat label="Deadlines in next 30 days" value={a.upcomingDeadlines} tone={a.upcomingDeadlines ? "warn" : undefined} hint="Tracked tenders only" />
        <Stat label="Strong matches" value={a.strongMatches} hint={`of ${a.tendersMatched} tenders scored`} />
        <Stat label="Checklist items missing / outdated" value={a.missingDocs} tone={a.missingDocs ? "bad" : "ok"} hint={`${a.complianceVerified} verified of ${a.complianceTotal}`} />
      </div>

      {(expiring.length > 0 || issues.length > 0 || pendingCaps > 0) && (
        <div className="mt-4 grid gap-2 [&>*]:min-w-0">
          {expiring.map((x) => (
            <Link key={x.id} href="/app/company/documents" className="flex items-center gap-2 rounded-md border border-warn-700/25 bg-warn-50 px-3.5 py-2 text-[13px] text-warn-700 hover:underline">
              <FileWarning className="h-4 w-4" /><b>{x.title}</b> {(daysUntil(x.expiresAt) ?? 0) < 0 ? "has expired" : `expires ${fmtDate(x.expiresAt)}`} — renew before your next submission.
            </Link>
          ))}
          {issues.slice(0, 3).map((i) => (
            <Link key={i.id} href={`/app/tenders/${i.tenderId}/documents`} className="flex items-center gap-2 rounded-md border border-bad-700/25 bg-bad-50 px-3.5 py-2 text-[13px] text-bad-700 hover:underline">
              <AlertTriangle className="h-4 w-4 shrink-0" /><span className="truncate"><b>Conflict in tender documents:</b> {i.description}</span>
            </Link>
          ))}
          {pendingCaps > 0 && (
            <Link href="/app/company" className="flex items-center gap-2 rounded-md border border-info-700/20 bg-info-50 px-3.5 py-2 text-[13px] text-info-700 hover:underline">
              {pendingCaps} item(s) extracted from your documents are waiting for review before they can be used in matching or proposals.
            </Link>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Best-matching open tenders" description="Fit estimates against your approved profile — not eligibility decisions." action={<Link href="/app/tenders?sort=match" className="text-[13px] text-accent-600 hover:underline">View all</Link>} />
          {topMatches.length === 0 ? (
            <EmptyState title="No scored tenders yet" description="Complete your company profile and open a tender to compute a match." action={<ButtonLink href="/app/tenders" variant="secondary">Browse tenders</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-line">
              {topMatches.map((m) => {
                const t = tenders.get(m.tenderId)!;
                return (
                  <li key={m.id}>
                    <Link href={`/app/tenders/${t.id}/match`} className="flex items-center gap-4 px-5 py-3 hover:bg-paper/60">
                      <ScoreRing score={m.score} size={44} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">{t.isSample && <SampleBadge />}<span className="truncate text-sm font-medium">{t.title}</span></div>
                        <div className="truncate text-xs text-muted">{t.authority} · {fmtEUR(t.estimatedValue)} · {relativeDays(t.deadlineAt)}</div>
                      </div>
                      <BandBadge band={m.band} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Profile strength" description="Better data means more reliable matching." />
            <div className="px-5 py-4">
              <div className="flex items-center justify-between text-sm"><span className="font-medium tabular">{completeness.pct}% complete</span><Link href="/app/company" className="text-[13px] text-accent-600 hover:underline">Improve</Link></div>
              <div className="mt-2"><Progress value={completeness.pct} tone={completeness.pct >= 80 ? "ok" : "warn"} /></div>
              {completeness.missing.length > 0 && <p className="mt-2 text-xs text-muted">Missing: {completeness.missing.join(", ")}</p>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Upcoming deadlines" action={<Link href="/app/calendar" className="text-[13px] text-accent-600 hover:underline">Calendar</Link>} />
            {deadlines.length === 0 ? <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="Nothing due" description="Track a tender to see its submission deadline here." /> : (
              <ul className="divide-y divide-line">
                {deadlines.map(({ t }) => {
                  const days = daysUntil(t.deadlineAt)!;
                  return (
                    <li key={t.id}><Link href={`/app/tenders/${t.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-paper/60">
                      <span className="min-w-0 truncate text-[13px]">{t.title}</span>
                      <Badge tone={days <= 7 ? "bad" : days <= 14 ? "warn" : "neutral"}>{days}d</Badge>
                    </Link></li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="My open tasks" />
            {myTasks.length === 0 ? <EmptyState title="No open tasks assigned to you" /> : (
              <Table><tbody>{myTasks.map((t) => (
                <tr key={t.id}><Td>{t.title}</Td><Td className="whitespace-nowrap text-right text-muted">{fmtDate(t.dueAt)}</Td></tr>
              ))}</tbody></Table>
            )}
          </Card>
        </div>
      </div>
      <p className="mt-8 flex items-center gap-1 text-xs text-muted">Need help getting started? <Link href="/app/tenders/import" className="inline-flex items-center gap-0.5 text-accent-600 hover:underline">Import a tender from ΕΣΗΔΗΣ or ΚΗΜΔΗΣ <ArrowRight className="h-3 w-3" /></Link></p>
    </>
  );
}

function pipelineOf(p: { tenderId: string; pipeline: string }[], id: string) {
  return p.find((x) => x.tenderId === id)?.pipeline ?? "";
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Athens" }).format(new Date()));
  return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
}
