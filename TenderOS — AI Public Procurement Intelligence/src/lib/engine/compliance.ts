import type { CompanyCapability, CompanyDocCategory, CompanyDocument, ComplianceItem, ComplianceStatus, EligibilityItem, RequirementCategory, TenderRequirement } from "@/lib/types";
import { normalize, tokenize } from "@/lib/text";

/**
 * Baseline documents typically requested in Greek public procurement under Law 4412/2016.
 * These are TEMPLATE items: they are labelled as such and must be confirmed against
 * the specific tender documents (the declaration "source" says so explicitly).
 */
export const GREEK_BASELINE: { key: string; title: string; description: string; category: ComplianceItem["category"]; docCategory?: CompanyDocCategory; match: RegExp }[] = [
  { key: "espd", title: "ΕΕΕΣ / ΤΕΥΔ (European Single Procurement Document)", description: "Completed and digitally signed ESPD declaring absence of exclusion grounds and fulfilment of selection criteria.", category: "declaration", match: /εεεσ|τευδ|espd/ },
  { key: "gemi", title: "Company registration certificate (ΓΕΜΗ)", description: "Certificate of registration / good standing from the General Commercial Registry or relevant professional register.", category: "eligibility", docCategory: "registration", match: /γ\.?ε\.?μη|μητρω|registr/ },
  { key: "tax", title: "Tax clearance certificate (Φορολογική ενημερότητα)", description: "Valid tax clearance certificate at the time of submission / award.", category: "eligibility", docCategory: "tax_clearance", match: /φορολογικ|tax clearance/ },
  { key: "ss", title: "Social security clearance (Ασφαλιστική ενημερότητα)", description: "Valid social security clearance (e-ΕΦΚΑ) for the company.", category: "eligibility", docCategory: "social_security", match: /ασφαλιστικ|social security/ },
  { key: "criminal", title: "Criminal record extracts of legal representatives", description: "Usually requested from the provisional contractor at award stage.", category: "eligibility", match: /ποινικ|criminal record/ },
  { key: "fin", title: "Financial statements", description: "Published balance sheets / financial statements for the reference period stated in the tender.", category: "financial", docCategory: "financial", match: /ισολογισμ|financial statement|οικονομικ[a-zα-ω0-9]* καταστασ/ },
  { key: "guarantee", title: "Participation guarantee (Εγγυητική επιστολή συμμετοχής)", description: "Bank letter of guarantee, if required, typically up to 2% of estimated value excl. VAT.", category: "guarantee", match: /εγγυητικ|guarantee/ },
  { key: "tech", title: "Technical proposal", description: "Technical offer responding to every specification and award criterion.", category: "proposal", match: /τεχνικ[a-zα-ω0-9]* προσφορ|technical (?:offer|proposal)/ },
  { key: "price", title: "Financial proposal", description: "Financial offer in the form required by the tender (normally via the ΕΣΗΔΗΣ system).", category: "proposal", match: /οικονομικ[a-zα-ω0-9]* προσφορ|financial (?:offer|proposal)/ },
];

const CAT_TO_DOC: Partial<Record<RequirementCategory, CompanyDocCategory[]>> = {
  financial: ["financial"],
  certification: ["certification"],
  experience: ["contract"],
  eligibility: ["registration", "tax_clearance", "social_security"],
  technical: ["technical", "company_profile"],
};

export interface GeneratedItem {
  requirementId?: string;
  title: string;
  description: string;
  category: ComplianceItem["category"];
  mandatory: boolean;
  source?: ComplianceItem["source"];
  companyDocumentId?: string;
  status: ComplianceStatus;
  dueAt?: string;
}

function docSuggestion(docs: CompanyDocument[], categories: CompanyDocCategory[] | undefined, text: string, deadline?: string) {
  const pool = categories ? docs.filter((d) => categories.includes(d.category)) : docs;
  if (!pool.length) return { status: "missing" as ComplianceStatus };
  const toks = new Set(tokenize(text));
  const ranked = pool
    .map((d) => ({ d, s: tokenize(`${d.title} ${d.filename}`).filter((t) => toks.has(t)).length }))
    .sort((a, b) => b.s - a.s);
  const doc = ranked[0].d;
  const ref = deadline ? new Date(deadline) : new Date();
  const expired = doc.expiresAt && new Date(doc.expiresAt) < ref;
  // "available" means a candidate document exists. It is NOT verification:
  // only a human reviewer can set "verified".
  return { status: (expired ? "needs_update" : "available") as ComplianceStatus, companyDocumentId: doc.id };
}

export function generateChecklist(requirements: TenderRequirement[], docs: CompanyDocument[], deadline?: string): GeneratedItem[] {
  const items: GeneratedItem[] = [];
  const reqs = requirements.filter((r) => r.verification !== "rejected" && r.category !== "deadline");
  const covered = new Set<string>();

  for (const r of reqs) {
    if (!["eligibility", "financial", "experience", "certification", "guarantee", "submission"].includes(r.category)) continue;
    const baseline = GREEK_BASELINE.find((b) => b.match.test(normalize(r.text)));
    if (baseline) covered.add(baseline.key);
    const sug = docSuggestion(docs, baseline?.docCategory ? [baseline.docCategory] : CAT_TO_DOC[r.category], r.text, deadline);
    items.push({
      requirementId: r.id,
      title: baseline?.title ?? summarise(r),
      description: r.text,
      category: r.category,
      mandatory: r.mandatory,
      source: r.evidence,
      companyDocumentId: sug.companyDocumentId,
      status: r.category === "submission" ? "not_started" : sug.status,
      dueAt: deadline,
    });
  }
  for (const b of GREEK_BASELINE) {
    if (covered.has(b.key)) continue;
    const sug = b.docCategory ? docSuggestion(docs, [b.docCategory], b.title, deadline) : { status: "not_started" as ComplianceStatus };
    items.push({
      title: b.title,
      description: `${b.description} (Standard item under Law 4412/2016 — not yet located in the uploaded tender documents; confirm whether it applies.)`,
      category: b.category,
      mandatory: true,
      companyDocumentId: "companyDocumentId" in sug ? sug.companyDocumentId : undefined,
      status: b.category === "proposal" || b.category === "declaration" ? "not_started" : sug.status,
      dueAt: deadline,
    });
  }
  return items;
}

function summarise(r: TenderRequirement) {
  const label: Record<string, string> = {
    eligibility: "Eligibility", financial: "Financial standing", experience: "Experience evidence",
    certification: "Certification", guarantee: "Guarantee", submission: "Submission requirement",
  };
  const words = r.text.split(" ").slice(0, 10).join(" ");
  return `${label[r.category] ?? "Requirement"}: ${words}${r.text.split(" ").length > 10 ? "…" : ""}`;
}

/** Per-requirement eligibility indication. Never outputs "eligible" — only likely met / not met / unknown. */
export function assessEligibility(requirements: TenderRequirement[], caps: CompanyCapability[], turnover?: number): EligibilityItem[] {
  const approved = caps.filter((c) => c.status === "approved");
  return requirements
    .filter((r) => ["eligibility", "financial", "experience", "certification", "guarantee"].includes(r.category) && r.verification !== "rejected")
    .map((r) => {
      if (r.threshold?.kind === "turnover") {
        if (turnover === undefined) return { requirementId: r.id, status: "unknown", reason: "No approved turnover figure in the company profile." };
        return turnover >= r.threshold.value
          ? { requirementId: r.id, status: "likely_met", reason: `Profile turnover €${turnover.toLocaleString("en")} ≥ €${r.threshold.value.toLocaleString("en")}.`, companyEvidence: "Company profile — annual turnover" }
          : { requirementId: r.id, status: "likely_not_met", reason: `Profile turnover €${turnover.toLocaleString("en")} < €${r.threshold.value.toLocaleString("en")}.` };
      }
      if (r.threshold?.kind === "project_value") {
        const p = approved.filter((c) => c.kind === "project" && (c.value ?? 0) >= r.threshold!.value);
        return p.length
          ? { requirementId: r.id, status: "likely_met", reason: `${p.length} approved project(s) at or above the threshold.`, companyEvidence: p.map((x) => x.label).join("; ") }
          : { requirementId: r.id, status: "likely_not_met", reason: "No approved project reaches the threshold value." };
      }
      if (r.category === "certification") {
        const n = normalize(r.text);
        const iso = n.match(/iso\s?(\d{4,5})/)?.[1];
        const c = approved.find((x) => (x.kind === "certification" || x.kind === "registration") && (iso ? normalize(x.label).includes(iso) : tokenize(x.label).some((t) => t.length > 3 && n.includes(t))));
        return c
          ? { requirementId: r.id, status: "likely_met", reason: `Matching approved record: ${c.label}${c.validUntil ? ` (valid until ${c.validUntil.slice(0, 10)})` : ""}.`, companyEvidence: c.label }
          : { requirementId: r.id, status: "unknown", reason: "No matching certification found in the approved profile." };
      }
      return { requirementId: r.id, status: "unknown", reason: "Requires document-level verification by a person." };
    });
}
