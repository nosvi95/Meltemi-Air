import type { BidDecision, ComplianceItem, DecisionAssumptions, DecisionFactor, Recommendation, Tender, TenderMatch } from "@/lib/types";

export const DEFAULT_ASSUMPTIONS: DecisionAssumptions = {
  estimatedMarginPct: 12,
  preparationHours: 40,
  hourlyCost: 35,
  winProbabilityPct: 20,
  availableCapacityPct: 60,
};

export function computeDecision(
  tender: Tender,
  match: TenderMatch | undefined,
  compliance: ComplianceItem[],
  a: DecisionAssumptions,
  now = new Date(),
): Pick<BidDecision, "recommendation" | "score" | "factors" | "expectedValue" | "preparationCost" | "rationale"> {
  const factors: DecisionFactor[] = [];

  factors.push({
    key: "relevance", label: "Tender relevance", weight: 20,
    score: match ? match.score / 100 : 0.5,
    explanation: match ? `Match score ${match.score}/100 (${match.band}).` : "No match analysis yet — run matching first.",
    blocking: false,
  });

  const critical = match?.criteria.filter((c) => c.critical) ?? [];
  const criticalMissing = critical.filter((c) => c.status === "missing");
  const criticalUnknown = critical.filter((c) => c.status === "unknown");
  factors.push({
    key: "eligibility", label: "Eligibility indicators", weight: 25,
    score: criticalMissing.length ? 0 : criticalUnknown.length ? 0.5 : critical.length ? 1 : 0.5,
    explanation: criticalMissing.length
      ? `Critical gaps: ${criticalMissing.map((c) => c.label).join(", ")}. A consortium or subcontracting may resolve some gaps.`
      : criticalUnknown.length ? `${criticalUnknown.length} critical criteria are unverified.` : "No critical gaps identified in the analysed requirements.",
    blocking: criticalMissing.length > 0,
  });

  const prepCost = a.preparationHours * a.hourlyCost;
  const ev = tender.estimatedValue ? tender.estimatedValue * (a.estimatedMarginPct / 100) * (a.winProbabilityPct / 100) - prepCost : undefined;
  factors.push({
    key: "financial", label: "Financial viability", weight: 20,
    score: ev === undefined ? 0.5 : ev <= 0 ? 0.1 : Math.min(1, 0.5 + ev / (prepCost * 10)),
    explanation: ev === undefined
      ? "No estimated value — expected value cannot be computed."
      : `Expected value = value × margin × win probability − preparation cost = €${Math.round(ev).toLocaleString("en")} (preparation cost €${prepCost.toLocaleString("en")}).`,
    blocking: false,
  });

  factors.push({
    key: "resources", label: "Available resources", weight: 10,
    score: a.availableCapacityPct / 100,
    explanation: `Team capacity available for this bid: ${a.availableCapacityPct}%.`,
    blocking: a.availableCapacityPct < 10,
  });

  let timeScore = 0.5, timeExpl = "No deadline stated.", timeBlocking = false;
  if (tender.deadlineAt) {
    const days = (new Date(tender.deadlineAt).getTime() - now.getTime()) / 86_400_000;
    const workingDaysNeeded = a.preparationHours / (8 * Math.max(0.1, a.availableCapacityPct / 100));
    timeScore = days <= 0 ? 0 : Math.min(1, days / (workingDaysNeeded * 1.6));
    timeBlocking = days <= 0;
    timeExpl = days <= 0 ? "Deadline has passed." : `${Math.floor(days)} calendar days left; estimated effort needs ~${Math.ceil(workingDaysNeeded)} working days at current capacity.`;
  }
  factors.push({ key: "timeline", label: "Submission timeline", weight: 10, score: timeScore, explanation: timeExpl, blocking: timeBlocking });

  const ready = compliance.filter((c) => c.status === "available" || c.status === "verified").length;
  factors.push({
    key: "readiness", label: "Compliance readiness", weight: 10,
    score: compliance.length ? ready / compliance.length : 0.5,
    explanation: compliance.length ? `${ready} of ${compliance.length} checklist items have documents available or verified.` : "No compliance checklist generated yet.",
    blocking: false,
  });

  factors.push({
    key: "competition", label: "Competition indicators", weight: 5, score: 0.5,
    explanation: "No reliable competition data for this tender. Historical award data (ΚΗΜΔΗΣ / TED award notices) can be added when integrated.",
    blocking: false,
  });

  const total = factors.reduce((s, f) => s + f.weight, 0);
  const score = factors.reduce((s, f) => s + f.weight * f.score, 0) / total;
  const blocking = factors.filter((f) => f.blocking);
  const unknownCritical = criticalUnknown.length > 0 || !match;

  let recommendation: Recommendation;
  if (blocking.length) recommendation = "no_go";
  else if (score >= 0.65 && !unknownCritical) recommendation = "go";
  else if (score < 0.35) recommendation = "no_go";
  else recommendation = "investigate";

  const rationale =
    recommendation === "go" ? `Overall score ${(score * 100).toFixed(0)}/100 with no blocking factors. Proceed, subject to human verification of eligibility documents.`
    : recommendation === "no_go" ? (blocking.length ? `Blocking factor(s): ${blocking.map((b) => b.label).join(", ")}.` : `Overall score ${(score * 100).toFixed(0)}/100 is too low to justify the preparation cost.`)
    : `Overall score ${(score * 100).toFixed(0)}/100. ${unknownCritical ? "Critical criteria remain unverified — analyse the tender documents and complete the profile before deciding." : "Borderline — review assumptions."}`;

  return { recommendation, score: Math.round(score * 100), factors, expectedValue: ev, preparationCost: prepCost, rationale };
}
