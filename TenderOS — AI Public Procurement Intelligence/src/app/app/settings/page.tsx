import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { forOrg } from "@/lib/services/scope";
import { can } from "@/lib/auth/permissions";
import { activeModelLabel, aiConfig, llmAvailable, providerChain } from "@/lib/ai/config";
import { PROMPTS } from "@/lib/ai/prompts";
import { plans } from "@/lib/billing/plans";
import { limitFor, subscriptionFor, usage } from "@/lib/billing/usage";
import { SOURCES } from "@/lib/sources/registry";
import { GR_REGIONS, SECTORS } from "@/lib/reference/regions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Card, CardHeader, EmptyState, Field, Input, Notice, PageHeader, Progress, Select, Table, Tabs, Td, Th } from "@/components/ui/primitives";
import { changePlanAction, notificationPrefsAction, retentionAction, updateOrgAction } from "@/app/actions/company";
import { runEvalAction } from "@/app/actions/eval";
import { syncSourcesAction } from "@/app/actions/tenders";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Settings" };

const TABS = [
  ["organisation", "Organisation"], ["notifications", "Notifications"], ["subscription", "Subscription"],
  ["sources", "Data sources"], ["ai", "AI & quality"], ["privacy", "Data & privacy"], ["audit", "Audit log"],
] as const;

export default async function Settings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireOrg();
  const tab = (await searchParams).tab ?? "organisation";
  const d = db();

  return (
    <>
      <PageHeader title="Settings" />
      <Tabs items={TABS.map(([k, l]) => ({ href: `/app/settings?tab=${k}`, label: l }))} active={`/app/settings?tab=${tab}`} />
      <div className="mt-6">
        {tab === "organisation" && <Organisation ctx={ctx} />}
        {tab === "notifications" && <Notifications ctx={ctx} />}
        {tab === "subscription" && <Subscription ctx={ctx} />}
        {tab === "sources" && <Sources ctx={ctx} />}
        {tab === "ai" && <Ai ctx={ctx} />}
        {tab === "privacy" && <Privacy ctx={ctx} />}
        {tab === "audit" && (can(ctx.role, "audit.view") ? <Audit orgId={ctx.orgId} users={d.users} /> : <Card><EmptyState title="Only owners and administrators can view the audit log." /></Card>)}
      </div>
    </>
  );
}

type Ctx = Awaited<ReturnType<typeof requireOrg>>;

function Organisation({ ctx }: { ctx: Ctx }) {
  const o = ctx.org;
  const editable = can(ctx.role, "org.manage");
  return (
    <Card className="max-w-3xl">
      <CardHeader title="Organisation details" description="Legal entity information used in proposals and declarations." />
      <ActionForm action={updateOrgAction} className="grid gap-4 px-5 py-5 sm:grid-cols-2">
        <fieldset disabled={!editable} className="contents">
          <Field label="Trading name"><Input name="name" defaultValue={o.name} required /></Field>
          <Field label="Legal name"><Input name="legalName" defaultValue={o.legalName} required /></Field>
          <Field label="VAT number (ΑΦΜ)"><Input name="vatNumber" defaultValue={o.vatNumber} /></Field>
          <Field label="ΓΕΜΗ number"><Input name="registryNumber" defaultValue={o.registryNumber} /></Field>
          <Field label="Legal form"><Input name="legalForm" defaultValue={o.legalForm} /></Field>
          <Field label="Sector"><Select name="sector" defaultValue={o.sector}>{SECTORS.map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="City"><Input name="city" defaultValue={o.city} /></Field>
          <Field label="Region"><Select name="region" defaultValue={o.region}>{GR_REGIONS.map((r) => <option key={r.key} value={r.key}>{r.en}</option>)}</Select></Field>
          <Field label="Size"><Select name="size" defaultValue={o.size}><option value="micro">Micro</option><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></Select></Field>
          <input type="hidden" name="country" value={o.country} />
          {editable && <div className="sm:col-span-2"><SubmitButton>Save</SubmitButton></div>}
        </fieldset>
      </ActionForm>
    </Card>
  );
}

function Notifications({ ctx }: { ctx: Ctx }) {
  const p = db().notificationPrefs.find((x) => x.userId === ctx.user.id && x.orgId === ctx.orgId);
  return (
    <Card className="max-w-2xl">
      <CardHeader title="Notification preferences" description="In-app notifications are always on. Email delivery requires an email provider (RESEND_API_KEY)." />
      <ActionForm action={notificationPrefsAction} className="space-y-3 px-5 py-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="emailDeadlines" defaultChecked={p?.emailDeadlines ?? true} /> Email me submission deadline reminders</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="emailAssignments" defaultChecked={p?.emailAssignments ?? true} /> Email me when something is assigned to me</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="emailDocumentExpiry" defaultChecked={p?.emailDocumentExpiry ?? true} /> Email me about expiring company documents</label>
        <Field label="Deadline reminders (days before)" hint="Comma-separated, e.g. 14, 7, 3, 1"><Input name="deadlineReminderDays" defaultValue={(p?.deadlineReminderDays ?? [14, 7, 3, 1]).join(", ")} className="max-w-xs" /></Field>
        <SubmitButton>Save preferences</SubmitButton>
      </ActionForm>
    </Card>
  );
}

function Subscription({ ctx }: { ctx: Ctx }) {
  const sub = subscriptionFor(ctx.orgId)!;
  const metrics = [["AI analyses", "ai_analyses"], ["Tender searches", "tender_searches"], ["Documents uploaded", "documents_uploaded"]] as const;
  const billing = can(ctx.role, "billing.manage");
  return (
    <div className="space-y-6">
      <Notice tone="warn"><b>Billing provider not connected.</b> Plan changes here switch usage limits and features only; no payment is collected. Prices are not set yet and are configurable (PLANS_CONFIG_JSON) while pricing is validated with customers.</Notice>
      <Card>
        <CardHeader title="Usage this month" description={`Plan: ${plans().find((x) => x.key === sub.plan)!.name} · ${sub.status}${sub.status === "trialing" ? ` until ${fmtDate(sub.periodEnd)}` : ""}`} />
        <div className="grid gap-5 px-5 py-5 sm:grid-cols-3">
          {metrics.map(([label, key]) => {
            const used = usage(ctx.orgId, key), lim = limitFor(ctx.orgId, key);
            return <div key={key}><div className="flex justify-between text-[13px]"><span>{label}</span><span className="tabular text-muted">{used} / {lim.toLocaleString("en")}</span></div><div className="mt-1.5"><Progress value={(used / lim) * 100} tone={used / lim > 0.9 ? "bad" : used / lim > 0.7 ? "warn" : "navy"} /></div></div>;
          })}
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans().map((p) => (
          <Card key={p.key} className={p.key === sub.plan ? "border-navy-900 ring-1 ring-navy-900" : ""}>
            <div className="px-5 py-4">
              <div className="flex items-center justify-between"><span className="font-semibold">{p.name}</span>{p.key === sub.plan && <Badge tone="navy">Current</Badge>}</div>
              <p className="mt-0.5 text-[13px] text-muted">{p.tagline}</p>
              <div className="mt-3 text-sm font-medium">{p.monthlyPriceEur === null ? "Pricing in validation" : `€${p.monthlyPriceEur} / month`}</div>
              <ul className="mt-3 space-y-1 text-[13px] text-muted">
                <li>{p.limits.members >= 1000 ? "Unlimited" : p.limits.members} members</li>
                <li>{p.limits.aiAnalysesPerMonth.toLocaleString("en")} AI analyses / mo</li>
                {Object.entries(p.limits.features).map(([f, on]) => <li key={f} className={on ? "" : "line-through opacity-50"}>{f.replace(/([A-Z])/g, " $1").toLowerCase()}</li>)}
              </ul>
              {billing && p.key !== sub.plan && (
                <ActionForm action={changePlanAction} className="mt-4"><input type="hidden" name="plan" value={p.key} /><SubmitButton variant="secondary" size="sm" className="w-full">Switch to {p.name}</SubmitButton></ActionForm>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function Sources({ ctx }: { ctx: Ctx }) {
  const runs = db().syncRuns.slice(-10).reverse();
  const STATUS = { verified: ["Verified", "ok"], documented_unverified: ["Documented API — not yet verified live", "warn"], manual_only: ["Manual import only", "neutral"], sample: ["Sample data", "sample"] } as const;
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Procurement data sources" description="Integration status is reported as it is — no source is shown as live until it has been verified." action={can(ctx.role, "org.manage") && <ActionForm action={syncSourcesAction}><SubmitButton variant="secondary" size="sm" pendingText="Syncing…">Sync now</SubmitButton></ActionForm>} />
        <ul className="divide-y divide-line">
          {SOURCES.map((s) => (
            <li key={s.key} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{s.name}</span><Badge tone={STATUS[s.status][1]}>{STATUS[s.status][0]}</Badge><Badge>{s.integration}</Badge>{s.liveEnabled() && <Badge tone="ok">Live fetch enabled</Badge>}</div>
              <p className="mt-1 text-[13px] text-muted">{s.accessNotes}</p>
              <p className="mt-1 text-xs text-muted">Data use: {s.dataUse} · Update frequency: {s.updateFrequency}{s.officialUrl && <> · <a href={s.officialUrl} target="_blank" rel="noopener noreferrer" className="text-accent-600 hover:underline">{s.officialUrl.replace("https://", "")}</a></>}</p>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <CardHeader title="Recent sync runs" />
        {runs.length === 0 ? <EmptyState title="No sync runs yet" /> : (
          <Table><thead><tr><Th>When</Th><Th>Source</Th><Th>Status</Th><Th>Fetched</Th><Th>Message</Th></tr></thead><tbody>
            {runs.map((r) => <tr key={r.id}><Td className="whitespace-nowrap">{fmtDateTime(r.startedAt)}</Td><Td>{r.sourceKey}</Td><Td><Badge tone={r.status === "success" ? "ok" : r.status === "failed" ? "bad" : "neutral"}>{r.status}</Badge></Td><Td className="tabular">{r.fetched}</Td><Td className="max-w-md text-xs text-muted">{r.message}</Td></tr>)}
          </tbody></Table>
        )}
      </Card>
    </div>
  );
}

function Ai({ ctx }: { ctx: Ctx }) {
  const c = aiConfig();
  const d = db();
  const runs = forOrg(d.aiRuns, ctx.orgId).slice(-25).reverse();
  const evals = d.aiEvaluations.slice(-8).reverse();
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="AI configuration" description="Keys are server-side environment variables and are never sent to the browser." />
        <div className="grid gap-px bg-line text-[13px] sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Status", llmAvailable() ? "Provider connected" : "Deterministic engine (no key)"],
            ["Primary", activeModelLabel()],
            ["Fallback", providerChain().length > 1 ? `${providerChain().slice(1).join(", ")}, then deterministic engine` : "Deterministic engine"],
            ["Embeddings", c.embeddingProvider === "none" ? "Off — lexical BM25 retrieval" : c.embeddingProvider === "ollama" ? `Local · ${c.ollamaEmbedModel} + BM25 hybrid` : `${c.embeddingModel} + BM25 hybrid`],
          ].map(([k, v]) => <div key={k} className="bg-white px-5 py-3"><div className="text-xs text-muted">{k}</div><div className="font-medium">{v}</div></div>)}
        </div>
        {c.compat && providerChain()[0] === "compatible" && (
          <div className="border-t border-line px-5 py-3"><Notice tone="warn">Using a free / open model ({c.compat.label}). Quality is usually lower than frontier models — expect fewer extracted requirements (unverifiable items are still discarded). Run the evaluation below to measure it. Check your provider’s data-use terms before uploading confidential company documents{c.compat.label.startsWith("Ollama") ? " (Ollama runs locally: documents never leave your server)" : ""}.</Notice></div>
        )}
        <div className="border-t border-line px-5 py-3 text-xs text-muted">Prompt versions: {Object.values(PROMPTS).map((p) => p.version).join(" · ")}</div>
      </Card>
      <Card>
        <CardHeader title="Evaluation" description="Gold-labelled sample dataset. Measures extraction accuracy, groundedness, hallucination rate, retrieval relevance, latency and cost." action={can(ctx.role, "org.manage") && <ActionForm action={runEvalAction}><SubmitButton variant="secondary" size="sm" pendingText="Running…">Run evaluation</SubmitButton></ActionForm>} />
        {evals.length === 0 ? <EmptyState title="No evaluation runs yet" description="Run the suite to record baseline metrics. CLI: npm run eval" /> : (
          <Table><thead><tr><Th>When</Th><Th>Engine</Th><Th>F1</Th><Th>Thresholds</Th><Th>Grounded</Th><Th>Hallucination</Th><Th>Retrieval hit@3</Th><Th>Latency</Th><Th>Cost</Th></tr></thead><tbody>
            {evals.map((e) => (
              <tr key={e.id}><Td className="whitespace-nowrap">{fmtDateTime(e.createdAt)}</Td><Td>{e.engine}</Td><Td className="tabular">{e.metrics.extraction_f1}</Td><Td className="tabular">{e.metrics.threshold_accuracy}</Td><Td className="tabular">{e.metrics.groundedness}</Td><Td className="tabular">{e.metrics.hallucination_rate}</Td><Td className="tabular">{e.metrics.retrieval_hit_at_3 ?? "—"}</Td><Td className="tabular">{Math.round(e.metrics.latency_ms)} ms</Td><Td className="tabular">${e.metrics.cost_usd}</Td></tr>
            ))}
          </tbody></Table>
        )}
        <div className="border-t border-line px-5 py-3"><Notice tone="info">The deterministic engine was developed against this sample document, so its scores here are in-sample and overstate real-world accuracy. A held-out set of real, anonymised tender documents is required before quoting accuracy to customers (see docs/AI_EVALUATION.md).</Notice></div>
      </Card>
      <Card>
        <CardHeader title="AI audit trail" description="Every analysis is logged with prompt version, model, latency and cost. Inputs are stored as hashes only." />
        {runs.length === 0 ? <EmptyState title="No AI runs yet" /> : (
          <Table><thead><tr><Th>When</Th><Th>Service</Th><Th>Engine</Th><Th>Prompt</Th><Th>Status</Th><Th>Latency</Th><Th>Tokens</Th><Th>Cost</Th><Th>Output</Th></tr></thead><tbody>
            {runs.map((r) => (
              <tr key={r.id}><Td className="whitespace-nowrap">{fmtDateTime(r.createdAt)}</Td><Td>{r.service.replace("_", " ")}</Td><Td className="text-xs">{r.provider === "heuristic" ? "deterministic" : `${r.provider} · ${r.model}`}</Td><Td className="font-mono text-xs">{r.promptVersion}</Td><Td><Badge tone={r.status === "success" ? "ok" : r.status === "fallback" ? "warn" : "bad"}>{r.status}</Badge></Td><Td className="tabular">{r.latencyMs} ms</Td><Td className="tabular">{r.tokensIn + r.tokensOut}</Td><Td className="tabular">${r.costUsd.toFixed(4)}</Td><Td className="max-w-xs text-xs text-muted">{r.outputSummary}{r.error && <div className="text-warn-700">{r.error}</div>}</Td></tr>
            ))}
          </tbody></Table>
        )}
      </Card>
    </div>
  );
}

function Privacy({ ctx }: { ctx: Ctx }) {
  const owner = can(ctx.role, "retention.manage");
  return (
    <div className="grid max-w-4xl gap-6 md:grid-cols-2">
      <Card>
        <CardHeader title="Export your data" description="Download everything your organisation owns as JSON (GDPR art. 20)." />
        <div className="px-5 py-4">{can(ctx.role, "org.manage") ? <a href="/api/export" className="inline-flex h-9 items-center rounded-md bg-navy-900 px-3.5 text-sm font-medium text-white hover:bg-navy-800">Download export</a> : <p className="text-sm text-muted">Owners and administrators can export data.</p>}</div>
      </Card>
      <Card>
        <CardHeader title="Retention" description="AI run logs, audit entries and notifications older than this are deleted." />
        <ActionForm action={retentionAction} className="space-y-3 px-5 py-4">
          <fieldset disabled={!owner} className="space-y-3">
            <Field label="Retention period (days)"><Input name="days" type="number" min={30} max={3650} defaultValue={ctx.org.dataRetentionDays} className="max-w-[140px]" /></Field>
            <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="applyNow" /> Apply now</label>
            {owner ? <SubmitButton variant="secondary">Save</SubmitButton> : <p className="text-xs text-muted">Only the owner can change retention.</p>}
          </fieldset>
        </ActionForm>
      </Card>
      <Card className="md:col-span-2">
        <CardHeader title="How your data is protected" />
        <ul className="list-disc space-y-1.5 px-9 py-4 text-[13px] text-muted">
          <li>Every record is scoped to your organisation; queries and retrieval never cross organisations (enforced in the data layer and by Postgres row-level security in production).</li>
          <li>Files are stored privately and served only to signed-in members of your organisation.</li>
          <li>When AI is enabled, only the relevant document text is sent to the configured provider under its API terms. Prompts and outputs are not used to answer other organisations’ questions.</li>
          <li>All significant actions are recorded in the audit log.</li>
        </ul>
      </Card>
    </div>
  );
}

function Audit({ orgId, users }: { orgId: string; users: { id: string; name: string }[] }) {
  const logs = db().auditLogs.filter((a) => a.orgId === orgId).slice(-100).reverse();
  return (
    <Card>
      <CardHeader title="Audit log" description="Last 100 events." />
      {logs.length === 0 ? <EmptyState title="No events yet" /> : (
        <Table><thead><tr><Th>When</Th><Th>User</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr></thead><tbody>
          {logs.map((l) => <tr key={l.id}><Td className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</Td><Td>{users.find((u) => u.id === l.userId)?.name ?? "system"}</Td><Td className="font-mono text-xs">{l.action}</Td><Td className="text-xs text-muted">{l.entity}</Td><Td className="max-w-md truncate font-mono text-[11px] text-muted">{l.meta ? JSON.stringify(l.meta) : ""}</Td></tr>)}
        </tbody></Table>
      )}
    </Card>
  );
}
