import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { can } from "@/lib/auth/permissions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Table, Td, Th } from "@/components/ui/primitives";
import { createTaskAction, taskStatusAction } from "@/app/actions/work";
import { cn, fmtDate } from "@/lib/utils";

export const metadata = { title: "Calendar & tasks" };

type Ev = { date: string; label: string; href: string; kind: "deadline" | "task" | "expiry" | "compliance" };
const KIND_CLS: Record<Ev["kind"], string> = {
  deadline: "bg-navy-900 text-white", task: "bg-accent-100 text-navy-800", expiry: "bg-warn-50 text-warn-700 border border-warn-700/20", compliance: "bg-info-50 text-info-700",
};

const athensDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; filter?: string }> }) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const d = db();
  const now = new Date();
  const [y, mo] = (sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : athensDay(now.toISOString()).slice(0, 7)).split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first
  const monthKey = `${y}-${String(mo).padStart(2, "0")}`;
  const prev = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);

  const tracked = new Set(forOrg(d.pipeline, ctx.orgId).filter((p) => p.pipeline !== "dismissed").map((p) => p.tenderId));
  const events: Ev[] = [];
  for (const t of d.tenders) if (tracked.has(t.id) && t.deadlineAt) events.push({ date: t.deadlineAt, label: `Deadline: ${t.title}`, href: `/app/tenders/${t.id}`, kind: "deadline" });
  const tasks = forOrg(d.tasks, ctx.orgId);
  for (const t of tasks) if (t.dueAt && t.status !== "done") events.push({ date: t.dueAt, label: t.title, href: t.tenderId ? `/app/tenders/${t.tenderId}` : "/app/calendar", kind: "task" });
  for (const x of forOrg(d.companyDocuments, ctx.orgId)) if (x.expiresAt) events.push({ date: x.expiresAt, label: `Expires: ${x.title}`, href: "/app/company/documents", kind: "expiry" });
  for (const c of forOrg(d.compliance, ctx.orgId)) if (c.dueAt && c.status !== "verified" && c.assigneeId) events.push({ date: c.dueAt, label: c.title, href: `/app/tenders/${c.tenderId}/compliance`, kind: "compliance" });
  const byDay = new Map<string, Ev[]>();
  for (const e of events) { const k = athensDay(e.date); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k)!.push(e); }
  const today = athensDay(now.toISOString());

  const members = d.members.filter((m) => m.orgId === ctx.orgId).map((m) => ({ id: m.userId, name: d.users.find((u) => u.id === m.userId)?.name ?? "—" }));
  const filter = sp.filter ?? "mine";
  const shownTasks = tasks.filter((t) => filter === "all" || (filter === "mine" ? t.assigneeId === ctx.user.id : t.status === "done")).filter((t) => filter === "done" || t.status !== "done").sort((a, b) => (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9"));
  const trackedTenders = d.tenders.filter((t) => tracked.has(t.id));
  const canTasks = can(ctx.role, "tasks.edit");

  return (
    <>
      <PageHeader title="Calendar & tasks" description="Submission deadlines of tracked tenders, document expiries, checklist due dates and team tasks (Athens time)." />
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <Link href={`/app/calendar?m=${prev}`} className="rounded p-1 hover:bg-paper" aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Link>
            <div className="text-sm font-semibold">{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(first)}</div>
            <Link href={`/app/calendar?m=${next}`} className="rounded p-1 hover:bg-paper" aria-label="Next month"><ChevronRight className="h-4 w-4" /></Link>
          </div>
          <div className="grid grid-cols-7 border-b border-line text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => <div key={x} className="py-1.5">{x}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: lead }).map((_, i) => <div key={`l${i}`} className="min-h-24 border-b border-r border-line bg-paper/40" />)}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const key = `${monthKey}-${String(i + 1).padStart(2, "0")}`;
              const evs = byDay.get(key) ?? [];
              return (
                <div key={key} className={cn("min-h-24 border-b border-r border-line p-1", key === today && "bg-accent-50")}>
                  <div className={cn("mb-1 text-right text-[11px] tabular", key === today ? "font-bold text-navy-900" : "text-muted")}>{i + 1}</div>
                  <div className="space-y-0.5">
                    {evs.slice(0, 3).map((e, k) => <Link key={k} href={e.href} title={e.label} className={cn("block truncate rounded px-1 py-px text-[10.5px] leading-tight", KIND_CLS[e.kind])}>{e.label}</Link>)}
                    {evs.length > 3 && <div className="px-1 text-[10px] text-muted">+{evs.length - 3} more</div>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-3 px-4 py-2.5 text-[11px] text-muted">
            {(Object.keys(KIND_CLS) as Ev["kind"][]).map((k) => <span key={k} className="flex items-center gap-1"><span className={cn("h-2.5 w-2.5 rounded-sm", KIND_CLS[k])} />{k === "deadline" ? "Submission deadline" : k === "task" ? "Task" : k === "expiry" ? "Document expiry" : "Checklist item"}</span>)}
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Tasks" action={
              <div className="flex gap-1 text-[12px]">{[["mine", "Mine"], ["all", "All open"], ["done", "Done"]].map(([k, l]) => <Link key={k} href={`/app/calendar?filter=${k}${sp.m ? `&m=${sp.m}` : ""}`} className={cn("rounded px-2 py-1", filter === k ? "bg-navy-900 text-white" : "text-muted hover:bg-paper")}>{l}</Link>)}</div>
            } />
            {shownTasks.length === 0 ? <EmptyState title="No tasks here" /> : (
              <Table><thead><tr><Th>Task</Th><Th>Due</Th><Th>Status</Th></tr></thead><tbody>
                {shownTasks.map((t) => (
                  <tr key={t.id}>
                    <Td><div>{t.title}</div><div className="text-xs text-muted">{members.find((m) => m.id === t.assigneeId)?.name ?? "Unassigned"}{t.tenderId && <> · <Link href={`/app/tenders/${t.tenderId}`} className="hover:underline">tender</Link></>}</div></Td>
                    <Td className="whitespace-nowrap tabular">{fmtDate(t.dueAt)}</Td>
                    <Td>
                      {canTasks ? (
                        <form action={taskStatusAction} className="flex gap-1">
                          <input type="hidden" name="taskId" value={t.id} />
                          <select name="status" defaultValue={t.status} className="h-7 rounded border border-line-strong bg-white px-1 text-xs"><option value="todo">To do</option><option value="in_progress">In progress</option><option value="done">Done</option></select>
                          <button className="h-7 rounded border border-line-strong px-1.5 text-xs hover:bg-paper">Set</button>
                        </form>
                      ) : <Badge>{t.status.replace("_", " ")}</Badge>}
                    </Td>
                  </tr>
                ))}
              </tbody></Table>
            )}
          </Card>
          {canTasks && (
            <Card>
              <CardHeader title="New task" />
              <ActionForm action={createTaskAction} resetOnSuccess className="grid gap-3 px-5 py-4">
                <Field label="Title"><Input name="title" required /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Assignee"><Select name="assigneeId" defaultValue={ctx.user.id}>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
                  <Field label="Due date"><Input name="dueAt" type="date" /></Field>
                </div>
                <Field label="Related tender"><Select name="tenderId" defaultValue=""><option value="">None</option>{trackedTenders.map((t) => <option key={t.id} value={t.id}>{t.title.slice(0, 70)}</option>)}</Select></Field>
                <SubmitButton>Create task</SubmitButton>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
