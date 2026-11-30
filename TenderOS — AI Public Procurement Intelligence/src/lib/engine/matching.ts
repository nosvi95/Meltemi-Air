import type { CompanyCapability, CompanyProfile, MatchCriterion, Tender, TenderMatch, TenderRequirement } from "@/lib/types";
import { bestCpvMatch, cpvLabel } from "@/lib/reference/cpv";
import { NATIONWIDE, regionLabel } from "@/lib/reference/regions";
import { coverage, normalize, tokenize } from "@/lib/text";

export const MATCH_DISCLAIMER =
  "The match score estimates commercial and technical fit. It is not a legal eligibility determination. Eligibility depends on the full tender documents, the European Single Procurement Document (ΕΕΕΣ/ΤΕΥΔ) and supporting evidence, and should be confirmed by your procurement or legal adviser.";

const fmtEUR = (n: number) => `€${Math.round(n).toLocaleString("en")}`;

interface MatchInput {
  tender: Tender;
  profile: CompanyProfile;
  capabilities: CompanyCapability[]; // approved only
  requirements: TenderRequirement[]; // non-rejected
  now?: Date;
}

/**
 * Deterministic, explainable matching. Each criterion produces a score in [0,1],
 * a status and a human-readable explanation with evidence on both sides.
 * Unknown criteria score 0.5 and are flagged as needing verification — the
 * engine never assumes a requirement is met without evidence.
 */
export function computeMatch(input: MatchInput): Omit<TenderMatch, "id" | "orgId" | "computedAt" | "feedback" | "feedbackAt"> {
  const { tender, profile, requirements } = input;
  const caps = input.capabilities.filter((c) => c.status === "approved");
  const now = input.now ?? new Date();
  const criteria: MatchCriterion[] = [];

  // 1. CPV / industry relevance
  const companyCpv = [...profile.cpvCodes, ...caps.flatMap((c) => c.cpvCodes ?? [])];
  const cpv = bestCpvMatch(tender.cpvCodes, companyCpv);
  criteria.push({
    key: "cpv",
    label: "Industry relevance (CPV)",
    weight: 25,
    score: cpv.score,
    status: cpv.score >= 0.8 ? "met" : cpv.score >= 0.4 ? "partial" : tender.cpvCodes.length && companyCpv.length ? "missing" : "unknown",
    critical: false,
    explanation: cpv.score > 0
      ? `Tender CPV ${cpv.tender} (${cpvLabel(cpv.tender)}) ${cpv.score === 1 ? "exactly matches" : "is related to"} your CPV ${cpv.company} (${cpvLabel(cpv.company)}).`
      : !companyCpv.length ? "Add CPV codes to your company profile to assess industry relevance." : `None of your CPV codes relate to the tender's codes (${tender.cpvCodes.join(", ") || "none listed"}).`,
    companyEvidence: cpv.company ? [{ label: `Profile CPV ${cpv.company}` }] : [],
  });

  // 2. Service / textual relevance (explicitly labelled as similarity)
  const tenderTokens = tokenize(`${tender.title} ${tender.description}`);
  const serviceTokens = tokenize([...profile.services, profile.description, ...caps.filter((c) => c.kind === "service" || c.kind === "project").map((c) => c.label)].join(" "));
  const cov = coverage(tenderTokens.slice(0, 60), serviceTokens);
  const textScore = Math.min(1, cov * 2.2);
  criteria.push({
    key: "services",
    label: "Required services (text similarity)",
    weight: 15,
    score: textScore,
    status: textScore >= 0.6 ? "met" : textScore >= 0.25 ? "partial" : "missing",
    critical: false,
    explanation: `${Math.round(cov * 100)}% of the tender's key terms appear in your services and approved project descriptions. Text similarity indicates topical relevance only.`,
  });

  // 3. Geography
  const regions = profile.operatingRegions;
  const geoOk = regions.includes(NATIONWIDE) || (tender.region ? regions.includes(tender.region) : false);
  const geoUnknown = !tender.region && !regions.includes(NATIONWIDE);
  criteria.push({
    key: "geography",
    label: "Geographic suitability",
    weight: 10,
    score: geoOk ? 1 : geoUnknown ? 0.5 : 0.2,
    status: geoOk ? "met" : geoUnknown ? "unknown" : "partial",
    critical: false,
    explanation: geoOk
      ? `Place of performance (${regionLabel(tender.region) || tender.country}) is within your operating area.`
      : geoUnknown ? "The tender's place of performance is not specified in the notice."
      : `Place of performance (${regionLabel(tender.region)}) is outside your configured operating regions.`,
  });

  // 4. Contract size fit
  const v = tender.estimatedValue;
  const { minBudget, maxBudget } = profile.preferences;
  let sizeScore = 0.5, sizeStatus: MatchCriterion["status"] = "unknown", sizeExpl = "The notice does not state an estimated value.";
  if (v) {
    const inPrefs = (minBudget === undefined || v >= minBudget) && (maxBudget === undefined || v <= maxBudget);
    const turnover = profile.annualTurnover;
    const ratio = turnover ? v / turnover : undefined;
    sizeScore = (inPrefs ? 0.6 : 0.2) + (ratio === undefined ? 0.2 : ratio <= 0.5 ? 0.4 : ratio <= 1 ? 0.3 : ratio <= 2 ? 0.1 : 0);
    sizeStatus = sizeScore >= 0.8 ? "met" : sizeScore >= 0.5 ? "partial" : "missing";
    sizeExpl = `Estimated value ${fmtEUR(v)} is ${inPrefs ? "within" : "outside"} your preferred budget range` +
      (ratio !== undefined ? ` and equals ${(ratio * 100).toFixed(0)}% of your latest annual turnover.` : ".");
  }
  criteria.push({ key: "size", label: "Contract size fit", weight: 10, score: sizeScore, status: sizeStatus, critical: false, explanation: sizeExpl });

  // 5. Financial requirements (critical)
  const finReqs = requirements.filter((r) => r.threshold?.kind === "turnover");
  if (finReqs.length) {
    const needed = Math.max(...finReqs.map((r) => r.threshold!.value));
    const t = profile.annualTurnover;
    const ok = t !== undefined && t >= needed;
    criteria.push({
      key: "financial",
      label: "Financial requirements",
      weight: 15,
      score: t === undefined ? 0.5 : ok ? 1 : 0,
      status: t === undefined ? "unknown" : ok ? "met" : "missing",
      critical: true,
      explanation: t === undefined
        ? `The tender requires minimum turnover of ${fmtEUR(needed)}; your profile has no approved turnover figure.`
        : ok ? `Your latest turnover (${fmtEUR(t)}) meets the stated minimum of ${fmtEUR(needed)}. Check the reference period (e.g. average of last 3 years).`
        : `Your latest turnover (${fmtEUR(t)}) is below the stated minimum of ${fmtEUR(needed)}. Consider a consortium or reliance on third-party capacity (art. 78 Law 4412/2016).`,
      tenderEvidence: finReqs.map((r) => r.evidence),
    });
  } else {
    criteria.push({ key: "financial", label: "Financial requirements", weight: 15, score: 0.5, status: "unknown", critical: true, explanation: "No turnover requirement has been extracted yet. Upload and analyse the tender documents to assess this." });
  }

  // 6. Experience (critical)
  const expReqs = requirements.filter((r) => r.category === "experience");
  const projects = caps.filter((c) => c.kind === "project");
  const relevantProjects = projects.filter((p) => !p.cpvCodes?.length || bestCpvMatch(tender.cpvCodes, p.cpvCodes).score >= 0.6);
  const valueReq = expReqs.find((r) => r.threshold?.kind === "project_value");
  if (expReqs.length || relevantProjects.length) {
    let score: number, status: MatchCriterion["status"], expl: string;
    if (valueReq) {
      const qualifying = relevantProjects.filter((p) => (p.value ?? 0) >= valueReq.threshold!.value);
      score = qualifying.length ? 1 : relevantProjects.length ? 0.3 : 0;
      status = qualifying.length ? "met" : relevantProjects.length ? "partial" : "missing";
      expl = qualifying.length
        ? `${qualifying.length} approved project(s) meet the minimum similar-project value of ${fmtEUR(valueReq.threshold!.value)}.`
        : `No approved project reaches the minimum similar-project value of ${fmtEUR(valueReq.threshold!.value)}.`;
    } else {
      score = relevantProjects.length >= 2 ? 0.9 : relevantProjects.length ? 0.7 : expReqs.length ? 0.2 : 0.5;
      status = relevantProjects.length ? (relevantProjects.length >= 2 ? "met" : "partial") : expReqs.length ? "missing" : "unknown";
      expl = relevantProjects.length
        ? `${relevantProjects.length} approved project(s) in a related CPV area. Confirm they satisfy the "similar contracts" definition in the documents.`
        : "No approved projects in a related area are in your profile.";
    }
    criteria.push({
      key: "experience", label: "Previous experience", weight: 10, score, status, critical: true, explanation: expl,
      tenderEvidence: expReqs.slice(0, 3).map((r) => r.evidence),
      companyEvidence: relevantProjects.slice(0, 5).map((p) => ({ capabilityId: p.id, label: `${p.label}${p.value ? ` (${fmtEUR(p.value)})` : ""}` })),
    });
  } else {
    criteria.push({ key: "experience", label: "Previous experience", weight: 10, score: 0.5, status: "unknown", critical: true, explanation: "No experience requirement extracted and no related projects recorded." });
  }

  // 7. Certifications (critical)
  const certReqs = requirements.filter((r) => r.category === "certification");
  const certs = caps.filter((c) => c.kind === "certification" || c.kind === "registration");
  const deadline = tender.deadlineAt ? new Date(tender.deadlineAt) : now;
  if (certReqs.length) {
    const results = certReqs.map((r) => {
      const n = normalize(r.text);
      const iso = n.match(/iso\s?(\d{4,5})/)?.[1];
      const match = certs.find((c) => {
        const cl = normalize(`${c.label} ${c.issuer ?? ""}`);
        return iso ? cl.includes(iso) : tokenize(c.label).some((t) => t.length > 3 && n.includes(t));
      });
      const valid = match && (!match.validUntil || new Date(match.validUntil) >= deadline);
      return { r, match, valid };
    });
    const met = results.filter((x) => x.valid).length;
    criteria.push({
      key: "certifications", label: "Certifications & registrations", weight: 10,
      score: met / results.length,
      status: met === results.length ? "met" : met ? "partial" : "missing",
      critical: true,
      explanation: results.map((x) => x.valid ? `✓ ${x.match!.label}` : x.match ? `⚠ ${x.match.label} expires before the deadline` : `✗ Not found in profile: "${x.r.text.slice(0, 90)}…"`).join(" · "),
      tenderEvidence: certReqs.slice(0, 4).map((r) => r.evidence),
      companyEvidence: results.filter((x) => x.match).map((x) => ({ capabilityId: x.match!.id, label: x.match!.label })),
    });
  } else {
    criteria.push({ key: "certifications", label: "Certifications & registrations", weight: 10, score: 0.5, status: "unknown", critical: true, explanation: "No certification requirements extracted yet." });
  }

  // 8. Deadline feasibility
  if (tender.deadlineAt) {
    const days = Math.floor((deadline.getTime() - now.getTime()) / 86_400_000);
    const min = profile.preferences.minDaysToDeadline;
    criteria.push({
      key: "deadline", label: "Submission deadline", weight: 5,
      score: days < 0 ? 0 : days >= min * 2 ? 1 : days >= min ? 0.7 : 0.2,
      status: days < 0 ? "missing" : days >= min ? "met" : "partial",
      critical: days < 0,
      explanation: days < 0 ? "The submission deadline has passed." : `${days} days remain until the deadline (your minimum preparation window is ${min} days).`,
    });
  }

  const totalW = criteria.reduce((a, c) => a + c.weight, 0);
  let score = Math.round((criteria.reduce((a, c) => a + c.weight * c.score, 0) / totalW) * 100);
  const criticalMissing = criteria.filter((c) => c.critical && c.status === "missing");
  if (criticalMissing.length) score = Math.min(score, 45);
  const band: TenderMatch["band"] = score >= 70 ? "strong" : score >= 45 ? "moderate" : "weak";
  const unknown = criteria.filter((c) => c.status === "unknown").length;

  const summary = [
    band === "strong" ? "Strong fit" : band === "moderate" ? "Moderate fit" : "Weak fit",
    criticalMissing.length ? `— ${criticalMissing.length} critical gap(s): ${criticalMissing.map((c) => c.label.toLowerCase()).join(", ")}` : "",
    unknown ? `. ${unknown} criteria could not be assessed yet and need verification.` : ".",
  ].join("");

  return {
    tenderId: tender.id,
    score,
    band,
    criteria,
    summary,
    profileVersion: profile.version,
    requirementsConsidered: requirements.length,
    engine: "rules",
  };
}
