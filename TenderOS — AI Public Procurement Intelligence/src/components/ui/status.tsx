import type { ComplianceStatus, CriterionStatus, Recommendation, TenderStatus } from "@/lib/types";
import { Badge, type Tone } from "./primitives";

export const COMPLIANCE_LABEL: Record<ComplianceStatus, [string, Tone]> = {
  not_started: ["Not started", "neutral"],
  available: ["Available", "info"],
  needs_update: ["Needs update", "warn"],
  missing: ["Missing", "bad"],
  under_review: ["Under review", "warn"],
  verified: ["Verified", "ok"],
};
export function ComplianceBadge({ status }: { status: ComplianceStatus }) {
  const [l, t] = COMPLIANCE_LABEL[status];
  return <Badge tone={t}>{l}</Badge>;
}

export const CRITERION_LABEL: Record<CriterionStatus, [string, Tone]> = {
  met: ["Met", "ok"], partial: ["Partial", "warn"], missing: ["Gap", "bad"], unknown: ["Unverified", "neutral"],
};
export function CriterionBadge({ status }: { status: CriterionStatus }) {
  const [l, t] = CRITERION_LABEL[status];
  return <Badge tone={t}>{l}</Badge>;
}

export const REC_LABEL: Record<Recommendation, [string, Tone]> = {
  go: ["Go", "ok"], no_go: ["No-Go", "bad"], investigate: ["Investigate further", "warn"],
};
export function RecBadge({ rec }: { rec: Recommendation }) {
  const [l, t] = REC_LABEL[rec];
  return <Badge tone={t}>{l}</Badge>;
}

export function TenderStatusBadge({ status }: { status: TenderStatus }) {
  const map: Record<TenderStatus, Tone> = { open: "ok", closed: "neutral", awarded: "info", cancelled: "bad" };
  return <Badge tone={map[status]}>{status}</Badge>;
}

export function BandBadge({ band }: { band: "strong" | "moderate" | "weak" }) {
  return <Badge tone={band === "strong" ? "ok" : band === "moderate" ? "warn" : "neutral"}>{band} fit</Badge>;
}
