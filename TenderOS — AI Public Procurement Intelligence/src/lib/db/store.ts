import "server-only";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type * as T from "@/lib/types";

/**
 * Demo-mode persistence: a single JSON document on local disk (.data/db.json).
 * Writes are atomic (temp file + rename). This backend is intended for local
 * evaluation and single-instance demos; production uses Supabase Postgres
 * with the RLS policies in supabase/migrations.
 */
export interface DbShape {
  users: T.User[];
  organisations: T.Organisation[];
  members: T.OrganisationMember[];
  profiles: T.CompanyProfile[];
  capabilities: T.CompanyCapability[];
  companyDocuments: T.CompanyDocument[];
  tenders: T.Tender[];
  syncRuns: T.SourceSyncRun[];
  tenderDocuments: T.TenderDocument[];
  chunks: T.DocumentChunk[];
  requirements: T.TenderRequirement[];
  issues: T.TenderIssue[];
  matches: T.TenderMatch[];
  eligibility: T.EligibilityAssessment[];
  compliance: T.ComplianceItem[];
  decisions: T.BidDecision[];
  bids: T.BidProject[];
  bidSections: T.BidSection[];
  bidVersions: T.BidVersion[];
  bidComments: T.BidComment[];
  bidApprovals: T.BidApproval[];
  timeEntries: T.TimeEntry[];
  outcomes: T.TenderOutcome[];
  tasks: T.Task[];
  notifications: T.Notification[];
  notificationPrefs: T.NotificationPreferences[];
  pipeline: T.SavedTenderState[];
  auditLogs: T.AuditLog[];
  subscriptions: T.Subscription[];
  usage: T.UsageCounter[];
  aiRuns: T.AiRun[];
  aiEvaluations: T.AiEvaluation[];
}

const EMPTY: DbShape = {
  users: [], organisations: [], members: [], profiles: [], capabilities: [],
  companyDocuments: [], tenders: [], syncRuns: [], tenderDocuments: [], chunks: [],
  requirements: [], issues: [], matches: [], eligibility: [], compliance: [],
  decisions: [], bids: [], bidSections: [], bidVersions: [], bidComments: [],
  bidApprovals: [], timeEntries: [], outcomes: [], tasks: [], notifications: [],
  notificationPrefs: [], pipeline: [], auditLogs: [], subscriptions: [], usage: [],
  aiRuns: [], aiEvaluations: [],
};

export const DATA_DIR = process.env.TENDEROS_DATA_DIR ?? path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");

type G = typeof globalThis & { __tenderosDb?: DbShape };
const g = globalThis as G;

function load(): DbShape {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) return structuredClone(EMPTY);
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Partial<DbShape>;
  return { ...structuredClone(EMPTY), ...parsed };
}

export function db(): DbShape {
  if (!g.__tenderosDb) {
    g.__tenderosDb = load();
  }
  return g.__tenderosDb;
}

export function persist(): void {
  const data = db();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, DB_FILE);
}

/** Run a mutation and persist atomically. */
export function mutate<R>(fn: (d: DbShape) => R): R {
  const result = fn(db());
  persist();
  return result;
}

export function resetDb(): void {
  g.__tenderosDb = structuredClone(EMPTY);
  persist();
}

export const newId = (prefix = ""): string => `${prefix}${crypto.randomUUID()}`;
export const nowIso = (): string => new Date().toISOString();
