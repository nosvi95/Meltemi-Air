/**
 * TenderOS domain model.
 * Mirrors the normalized Postgres schema in supabase/migrations/0001_init.sql.
 * Every tenant-owned entity carries `orgId`; the data layer refuses to read
 * or write tenant data without an organisation scope (see lib/db/scoped.ts).
 */

export type ID = string;
export type ISODate = string;

// ─── Identity & tenancy ──────────────────────────────────────────────
export const ROLES = [
  "owner",
  "admin",
  "procurement_manager",
  "bid_specialist",
  "member",
  "viewer",
] as const;
export type Role = (typeof ROLES)[number];

export interface User {
  id: ID;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: ISODate;
  lastLoginAt?: ISODate;
}

export type CompanySize = "micro" | "small" | "medium" | "large";
export type PlanKey = "starter" | "professional" | "business" | "enterprise";

export interface Organisation {
  id: ID;
  name: string;
  legalName: string;
  vatNumber?: string; // ΑΦΜ
  registryNumber?: string; // ΓΕΜΗ
  legalForm?: string;
  country: string; // ISO-3166 alpha-2
  city?: string;
  region?: string;
  sector: string;
  size: CompanySize;
  onboardingStep: number; // 0..4, 4 = complete
  isDemo: boolean;
  createdAt: ISODate;
  dataRetentionDays: number;
}

export interface OrganisationMember {
  id: ID;
  orgId: ID;
  userId: ID;
  role: Role;
  status: "active" | "invited";
  invitedEmail?: string;
  invitedBy?: ID;
  createdAt: ISODate;
}

// ─── Company knowledge profile ───────────────────────────────────────
export interface ProcurementPreferences {
  minBudget?: number;
  maxBudget?: number;
  contractTypes: ContractType[];
  excludeKeywords: string[];
  minDaysToDeadline: number;
}

export interface CompanyProfile {
  orgId: ID;
  description: string;
  services: string[];
  cpvCodes: string[];
  operatingRegions: string[]; // NUTS labels or region names; "ALL_GR" = nationwide
  employees?: number;
  annualTurnover?: number; // EUR, latest fiscal year
  turnoverHistory: { year: number; amount: number }[];
  resources: string[];
  preferences: ProcurementPreferences;
  version: number;
  updatedAt: ISODate;
}

export type CapabilityKind = "certification" | "project" | "financial" | "resource" | "service" | "registration";
export type ReviewStatus = "approved" | "pending_review" | "rejected";

export interface Evidence {
  documentId?: ID;
  filename?: string;
  page?: number;
  section?: string;
  excerpt: string;
}

export interface CompanyCapability {
  id: ID;
  orgId: ID;
  kind: CapabilityKind;
  label: string;
  description?: string;
  issuer?: string; // certifications / registrations
  client?: string; // projects
  value?: number; // EUR (projects, financial)
  year?: number;
  validUntil?: ISODate;
  cpvCodes?: string[];
  status: ReviewStatus;
  source: "manual" | "extracted";
  evidence?: Evidence;
  reviewedBy?: ID;
  reviewedAt?: ISODate;
  createdAt: ISODate;
}

export type CompanyDocCategory =
  | "company_profile"
  | "financial"
  | "certification"
  | "contract"
  | "technical"
  | "registration"
  | "tax_clearance"
  | "social_security"
  | "other";

export interface StoredFileMeta {
  filename: string;
  mime: string;
  size: number;
  storageKey: string;
  sha256: string;
}

export interface PageText {
  page: number;
  text: string;
}

export interface CompanyDocument extends StoredFileMeta {
  id: ID;
  orgId: ID;
  category: CompanyDocCategory;
  title: string;
  issuedAt?: ISODate;
  expiresAt?: ISODate;
  uploadedBy: ID;
  uploadedAt: ISODate;
  pages: PageText[];
  extractionStatus: "pending" | "done" | "failed" | "unsupported";
  extractionError?: string;
}

// ─── Tenders ─────────────────────────────────────────────────────────
export type SourceKey = "ted" | "diavgeia" | "khmdhs" | "esidis" | "manual" | "demo_sample";
export type ContractType = "works" | "supplies" | "services";
export type TenderStatus = "open" | "closed" | "awarded" | "cancelled";

export interface Tender {
  id: ID;
  sourceKey: SourceKey;
  externalId: string;
  sourceUrl?: string;
  /** True for clearly-labelled illustrative data. Never presented as a real opportunity. */
  isSample: boolean;
  /** Manual imports are private to the importing organisation. Null = public notice. */
  ownerOrgId: ID | null;
  title: string;
  description: string;
  authority: string;
  country: string;
  region?: string;
  city?: string;
  cpvCodes: string[];
  estimatedValue?: number;
  currency: string;
  procedureType?: string;
  contractType: ContractType;
  durationMonths?: number;
  publishedAt: ISODate;
  deadlineAt?: ISODate;
  status: TenderStatus;
  language: string;
  ingestedAt: ISODate;
}

export interface SourceSyncRun {
  id: ID;
  sourceKey: SourceKey;
  startedAt: ISODate;
  finishedAt?: ISODate;
  status: "success" | "failed" | "skipped";
  fetched: number;
  upserted: number;
  message?: string;
}

export interface TenderDocument extends StoredFileMeta {
  id: ID;
  orgId: ID;
  tenderId: ID;
  uploadedBy: ID;
  uploadedAt: ISODate;
  pages: PageText[];
  sections: { title: string; page: number }[];
  status: "processing" | "ready" | "failed";
  error?: string;
  analysedAt?: ISODate;
  analysisEngine?: "heuristic" | "llm";
}

export interface DocumentChunk {
  id: ID;
  orgId: ID;
  tenderId: ID;
  documentId: ID;
  filename: string;
  page: number;
  section?: string;
  text: string;
  embedding?: number[];
}

export type RequirementCategory =
  | "eligibility"
  | "financial"
  | "technical"
  | "experience"
  | "certification"
  | "guarantee"
  | "submission"
  | "deadline"
  | "other";

export interface TenderRequirement {
  id: ID;
  orgId: ID;
  tenderId: ID;
  documentId?: ID;
  category: RequirementCategory;
  text: string;
  mandatory: boolean;
  /** Parsed numeric threshold when one exists (EUR, years, count). */
  threshold?: { kind: "turnover" | "project_value" | "years" | "guarantee_pct" | "count"; value: number };
  dueAt?: ISODate;
  evidence: Evidence;
  confidence: number; // 0..1, model/heuristic self-assessed
  verification: "unverified" | "confirmed" | "rejected";
  extractedBy: "heuristic" | "llm" | "manual";
  aiRunId?: ID;
  createdAt: ISODate;
}

export interface TenderIssue {
  id: ID;
  orgId: ID;
  tenderId: ID;
  kind: "contradiction" | "ambiguity";
  description: string;
  evidence: Evidence[];
  createdAt: ISODate;
}

// ─── Matching & eligibility ──────────────────────────────────────────
export type CriterionStatus = "met" | "partial" | "missing" | "unknown";

export interface MatchCriterion {
  key: string;
  label: string;
  weight: number;
  score: number; // 0..1
  status: CriterionStatus;
  explanation: string;
  critical: boolean;
  tenderEvidence?: Evidence[];
  companyEvidence?: { capabilityId?: ID; label: string }[];
}

export interface TenderMatch {
  id: ID;
  orgId: ID;
  tenderId: ID;
  score: number; // 0..100
  band: "strong" | "moderate" | "weak";
  criteria: MatchCriterion[];
  summary: string;
  computedAt: ISODate;
  profileVersion: number;
  requirementsConsidered: number;
  engine: "rules" | "rules+llm";
  feedback?: "accepted" | "dismissed";
  feedbackAt?: ISODate;
}

export interface EligibilityItem {
  requirementId: ID;
  status: "likely_met" | "likely_not_met" | "unknown";
  reason: string;
  companyEvidence?: string;
}

export interface EligibilityAssessment {
  id: ID;
  orgId: ID;
  tenderId: ID;
  items: EligibilityItem[];
  createdAt: ISODate;
}

// ─── Compliance ──────────────────────────────────────────────────────
export const COMPLIANCE_STATUSES = [
  "not_started",
  "available",
  "needs_update",
  "missing",
  "under_review",
  "verified",
] as const;
export type ComplianceStatus = (typeof COMPLIANCE_STATUSES)[number];

export interface ComplianceComment {
  id: ID;
  userId: ID;
  text: string;
  createdAt: ISODate;
}

export interface ComplianceItem {
  id: ID;
  orgId: ID;
  tenderId: ID;
  requirementId?: ID;
  title: string;
  description: string;
  category: RequirementCategory | "declaration" | "proposal";
  mandatory: boolean;
  source?: Evidence;
  companyDocumentId?: ID;
  status: ComplianceStatus;
  assigneeId?: ID;
  dueAt?: ISODate;
  comments: ComplianceComment[];
  verifiedBy?: ID;
  verifiedAt?: ISODate;
  createdAt: ISODate;
  updatedAt: ISODate;
}

// ─── Go / No-Go ──────────────────────────────────────────────────────
export interface DecisionAssumptions {
  estimatedMarginPct: number;
  preparationHours: number;
  hourlyCost: number;
  winProbabilityPct: number;
  availableCapacityPct: number;
}

export interface DecisionFactor {
  key: string;
  label: string;
  score: number; // 0..1
  weight: number;
  explanation: string;
  blocking: boolean;
}

export type Recommendation = "go" | "no_go" | "investigate";

export interface BidDecision {
  id: ID;
  orgId: ID;
  tenderId: ID;
  recommendation: Recommendation;
  score: number;
  factors: DecisionFactor[];
  assumptions: DecisionAssumptions;
  expectedValue?: number;
  preparationCost: number;
  rationale: string;
  override?: { decision: Recommendation; reason: string; by: ID; at: ISODate };
  createdBy: ID;
  createdAt: ISODate;
}

// ─── Bid preparation ─────────────────────────────────────────────────
export type BidStatus = "draft" | "in_review" | "approved" | "submitted_externally" | "archived";
export type SectionStatus = "draft" | "in_review" | "changes_requested" | "approved";

export interface ClaimRef {
  type: "capability" | "profile" | "tender_requirement";
  id: string;
  label: string;
}

export interface BidProject {
  id: ID;
  orgId: ID;
  tenderId: ID;
  name: string;
  status: BidStatus;
  ownerId: ID;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface BidSection {
  id: ID;
  orgId: ID;
  bidId: ID;
  order: number;
  title: string;
  requirementIds: ID[];
  content: string;
  /** Sources the generated text was grounded on. */
  sources: ClaimRef[];
  /** Placeholders the AI could not fill from approved company data. */
  missingInputs: string[];
  assigneeId?: ID;
  status: SectionStatus;
  updatedAt: ISODate;
}

export interface BidVersion {
  id: ID;
  orgId: ID;
  bidId: ID;
  sectionId: ID;
  content: string;
  note: string;
  createdBy: ID;
  createdAt: ISODate;
}

export interface BidComment {
  id: ID;
  orgId: ID;
  bidId: ID;
  sectionId: ID;
  userId: ID;
  text: string;
  resolved: boolean;
  createdAt: ISODate;
}

export interface BidApproval {
  id: ID;
  orgId: ID;
  bidId: ID;
  sectionId?: ID;
  userId: ID;
  decision: "approved" | "changes_requested";
  note?: string;
  createdAt: ISODate;
}

export interface TimeEntry {
  id: ID;
  orgId: ID;
  bidId: ID;
  userId: ID;
  minutes: number;
  date: ISODate;
  note?: string;
}

export interface TenderOutcome {
  id: ID;
  orgId: ID;
  tenderId: ID;
  outcome: "won" | "lost" | "withdrawn" | "pending";
  awardedValue?: number;
  recordedBy: ID;
  recordedAt: ISODate;
}

// ─── Workflow ────────────────────────────────────────────────────────
export interface Task {
  id: ID;
  orgId: ID;
  tenderId?: ID;
  bidId?: ID;
  title: string;
  assigneeId?: ID;
  dueAt?: ISODate;
  status: "todo" | "in_progress" | "done";
  createdBy: ID;
  createdAt: ISODate;
}

export interface Notification {
  id: ID;
  orgId: ID;
  userId: ID;
  kind: "deadline" | "document_expiry" | "assignment" | "status" | "system";
  title: string;
  body: string;
  link?: string;
  dedupeKey?: string;
  readAt?: ISODate;
  createdAt: ISODate;
}

export interface NotificationPreferences {
  userId: ID;
  orgId: ID;
  emailDeadlines: boolean;
  emailAssignments: boolean;
  emailDocumentExpiry: boolean;
  deadlineReminderDays: number[];
}

export interface SavedTenderState {
  id: ID;
  orgId: ID;
  tenderId: ID;
  pipeline: "watching" | "evaluating" | "preparing" | "submitted" | "dismissed";
  updatedAt: ISODate;
}

export interface AuditLog {
  id: ID;
  orgId: ID | null;
  userId: ID | null;
  action: string;
  entity: string;
  entityId?: string;
  meta?: Record<string, unknown>;
  ip?: string;
  createdAt: ISODate;
}

export interface Subscription {
  orgId: ID;
  plan: PlanKey;
  status: "trialing" | "active" | "past_due" | "cancelled";
  periodStart: ISODate;
  periodEnd: ISODate;
  externalCustomerId?: string;
}

export interface UsageCounter {
  orgId: ID;
  period: string; // YYYY-MM
  metric: "ai_analyses" | "tender_searches" | "documents_uploaded";
  count: number;
}

// ─── AI observability ────────────────────────────────────────────────
export type AiService =
  | "tender_classification"
  | "tender_matching"
  | "document_extraction"
  | "eligibility_analysis"
  | "compliance_generation"
  | "proposal_drafting"
  | "question_answering"
  | "company_extraction";

export interface AiRun {
  id: ID;
  orgId: ID;
  userId?: ID;
  service: AiService;
  promptVersion: string;
  provider: "anthropic" | "openai" | "compatible" | "heuristic";
  model: string;
  inputHash: string;
  outputSummary: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  status: "success" | "error" | "fallback";
  error?: string;
  createdAt: ISODate;
}

export interface AiEvaluation {
  id: ID;
  dataset: string;
  service: AiService;
  engine: string;
  metrics: Record<string, number>;
  cases: number;
  createdAt: ISODate;
}

export interface QaAnswer {
  answer: string;
  verified: boolean;
  citations: Evidence[];
  engine: "heuristic" | "llm";
}
