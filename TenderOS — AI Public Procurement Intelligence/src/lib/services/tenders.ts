import "server-only";
import { z } from "zod";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import type { ContractType, SavedTenderState, Tender, TenderStatus } from "@/lib/types";
import { SOURCES } from "@/lib/sources/registry";
import { athensLocalToIso, normalize, tokenize } from "@/lib/text";
import { cpvDigits } from "@/lib/reference/cpv";
import { forOrg, getVisibleTender, visibleTenders } from "./scope";

export const SearchSchema = z.object({
  q: z.string().max(200).optional(),
  cpv: z.string().max(20).optional(),
  region: z.string().max(40).optional(),
  country: z.string().max(2).optional(),
  contractType: z.enum(["works", "supplies", "services"]).optional(),
  status: z.enum(["open", "closed", "awarded", "cancelled"]).optional(),
  source: z.string().max(20).optional(),
  authority: z.string().max(120).optional(),
  minValue: z.coerce.number().optional(),
  maxValue: z.coerce.number().optional(),
  publishedFrom: z.string().optional(),
  deadlineFrom: z.string().optional(),
  deadlineTo: z.string().optional(),
  minDuration: z.coerce.number().optional(),
  maxDuration: z.coerce.number().optional(),
  includeSamples: z.enum(["1", "0"]).optional(),
  sort: z.enum(["deadline", "published", "value", "match"]).optional(),
  page: z.coerce.number().int().min(1).optional(),
});
export type SearchParams = z.infer<typeof SearchSchema>;

export const PAGE_SIZE = 20;

export function searchTenders(orgId: string, p: SearchParams) {
  const d = db();
  const matches = new Map(forOrg(d.matches, orgId).map((m) => [m.tenderId, m]));
  const pipeline = new Map(forOrg(d.pipeline, orgId).map((x) => [x.tenderId, x]));
  const qTokens = p.q ? tokenize(p.q) : [];
  let rows = visibleTenders(orgId).filter((t) => {
    if (p.includeSamples === "0" && t.isSample) return false;
    if (pipeline.get(t.id)?.pipeline === "dismissed") return false;
    if (qTokens.length) {
      const hay = new Set(tokenize(`${t.title} ${t.description} ${t.authority} ${t.externalId}`));
      if (!qTokens.every((q) => hay.has(q) || [...hay].some((h) => h.startsWith(q)))) return false;
    }
    if (p.cpv) {
      const prefix = cpvDigits(p.cpv).replace(/0+$/, "");
      if (!t.cpvCodes.some((c) => cpvDigits(c).startsWith(prefix))) return false;
    }
    if (p.region && t.region !== p.region) return false;
    if (p.country && t.country !== p.country) return false;
    if (p.contractType && t.contractType !== p.contractType) return false;
    if (p.status && t.status !== p.status) return false;
    if (p.source && t.sourceKey !== p.source) return false;
    if (p.authority && !normalize(t.authority).includes(normalize(p.authority))) return false;
    if (p.minValue !== undefined && (t.estimatedValue ?? 0) < p.minValue) return false;
    if (p.maxValue !== undefined && (t.estimatedValue ?? Infinity) > p.maxValue) return false;
    if (p.publishedFrom && t.publishedAt < p.publishedFrom) return false;
    if (p.deadlineFrom && (!t.deadlineAt || t.deadlineAt < p.deadlineFrom)) return false;
    if (p.deadlineTo && (!t.deadlineAt || t.deadlineAt > `${p.deadlineTo}T23:59:59`)) return false;
    if (p.minDuration !== undefined && (t.durationMonths ?? 0) < p.minDuration) return false;
    if (p.maxDuration !== undefined && (t.durationMonths ?? Infinity) > p.maxDuration) return false;
    return true;
  });
  const sort = p.sort ?? "deadline";
  rows = rows.sort((a, b) => {
    if (sort === "published") return b.publishedAt.localeCompare(a.publishedAt);
    if (sort === "value") return (b.estimatedValue ?? 0) - (a.estimatedValue ?? 0);
    if (sort === "match") return (matches.get(b.id)?.score ?? -1) - (matches.get(a.id)?.score ?? -1);
    return (a.deadlineAt ?? "9999").localeCompare(b.deadlineAt ?? "9999");
  });
  const page = p.page ?? 1;
  return {
    total: rows.length,
    page,
    pages: Math.max(1, Math.ceil(rows.length / PAGE_SIZE)),
    rows: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((t) => ({ tender: t, match: matches.get(t.id), pipeline: pipeline.get(t.id)?.pipeline })),
  };
}

export const ManualTenderSchema = z.object({
  sourceKey: z.enum(["khmdhs", "esidis", "manual"]),
  externalId: z.string().trim().min(1).max(80),
  sourceUrl: z.string().trim().url().optional().or(z.literal("")),
  title: z.string().trim().min(5).max(400),
  description: z.string().trim().max(5000).optional().default(""),
  authority: z.string().trim().min(2).max(200),
  region: z.string().max(40).optional(),
  city: z.string().max(80).optional(),
  cpvCodes: z.string().max(400).optional().default(""),
  estimatedValue: z.coerce.number().positive().optional(),
  contractType: z.enum(["works", "supplies", "services"]),
  procedureType: z.string().max(80).optional(),
  durationMonths: z.coerce.number().int().positive().max(240).optional(),
  publishedAt: z.string().min(8),
  deadlineAt: z.string().optional(),
});

export function importManualTender(orgId: string, input: z.infer<typeof ManualTenderSchema>): Tender {
  const d = db();
  const dup = d.tenders.find((t) => t.ownerOrgId === orgId && t.sourceKey === input.sourceKey && t.externalId === input.externalId);
  if (dup) throw new Error(`A tender with reference ${input.externalId} has already been imported.`);
  const t: Tender = {
    id: newId(),
    sourceKey: input.sourceKey,
    externalId: input.externalId,
    sourceUrl: input.sourceUrl || undefined,
    isSample: false,
    ownerOrgId: orgId,
    title: input.title,
    description: input.description ?? "",
    authority: input.authority,
    country: "GR",
    region: input.region || undefined,
    city: input.city || undefined,
    cpvCodes: (input.cpvCodes ?? "").split(/[,;\s]+/).map((c) => c.trim()).filter((c) => /^\d{8}(-\d)?$/.test(c)),
    estimatedValue: input.estimatedValue,
    currency: "EUR",
    procedureType: input.procedureType || undefined,
    contractType: input.contractType as ContractType,
    durationMonths: input.durationMonths,
    publishedAt: new Date(input.publishedAt).toISOString(),
    deadlineAt: input.deadlineAt ? athensLocalToIso(input.deadlineAt) : undefined,
    status: "open" as TenderStatus,
    language: "el",
    ingestedAt: nowIso(),
  };
  d.tenders.push(t);
  persist();
  return t;
}

export function setPipeline(orgId: string, tenderId: string, pipeline: SavedTenderState["pipeline"] | null) {
  getVisibleTender(orgId, tenderId);
  const d = db();
  d.pipeline = d.pipeline.filter((p) => !(p.orgId === orgId && p.tenderId === tenderId));
  if (pipeline) d.pipeline.push({ id: newId(), orgId, tenderId, pipeline, updatedAt: nowIso() });
  persist();
}

/** Pull from every source with a live adapter enabled. Never fabricates on failure. */
export async function syncSources() {
  const d = db();
  const results: { source: string; status: string; message: string }[] = [];
  for (const s of SOURCES) {
    if (!s.fetchLatest) continue;
    const run = { id: newId(), sourceKey: s.key, startedAt: nowIso(), status: "skipped" as "success" | "failed" | "skipped", fetched: 0, upserted: 0, message: "" };
    if (!s.liveEnabled()) {
      run.message = "Live access disabled (set the source's *_LIVE_ENABLED flag).";
    } else {
      try {
        const since = new Date(Date.now() - 14 * 86_400_000);
        const notices = await s.fetchLatest({ since, limit: 100 });
        run.fetched = notices.length;
        for (const n of notices) {
          const existing = d.tenders.find((t) => t.sourceKey === n.sourceKey && t.externalId === n.externalId && t.ownerOrgId === null);
          if (existing) Object.assign(existing, n);
          else d.tenders.push({ ...n, id: newId(), isSample: false, ownerOrgId: null, ingestedAt: nowIso() });
          run.upserted++;
        }
        run.status = "success";
        run.message = `Fetched ${notices.length} notices.`;
      } catch (e) {
        run.status = "failed";
        run.message = e instanceof Error ? e.message : String(e);
      }
    }
    d.syncRuns.push({ ...run, finishedAt: nowIso() });
    results.push({ source: s.name, status: run.status, message: run.message });
  }
  persist();
  return results;
}
