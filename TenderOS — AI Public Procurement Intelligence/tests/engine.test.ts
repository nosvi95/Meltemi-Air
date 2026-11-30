import { describe, expect, it } from "vitest";
import { extractRequirementsHeuristic } from "@/lib/engine/extract";
import { detectSections } from "@/lib/engine/sections";
import { SAMPLE_DOC_PAGES } from "@/lib/seed/sample-document";
import { parseAmounts, parseDates, parseYears, normalize } from "@/lib/text";
import { cpvSimilarity } from "@/lib/reference/cpv";
import { bm25 } from "@/lib/engine/retrieval";
import { computeMatch } from "@/lib/engine/matching";
import { computeDecision, DEFAULT_ASSUMPTIONS } from "@/lib/engine/decision";
import { generateChecklist, assessEligibility } from "@/lib/engine/compliance";
import { unsupportedClaims } from "@/lib/engine/proposal";
import { can } from "@/lib/auth/permissions";
import type { CompanyProfile, Tender, TenderRequirement } from "@/lib/types";

const pages = SAMPLE_DOC_PAGES.map((text, i) => ({ page: i + 1, text }));
const sections = detectSections(pages);
const { requirements, issues } = extractRequirementsHeuristic(pages, sections, { id: "doc1", filename: "sample.pdf" });

const reqs: TenderRequirement[] = requirements.map((r, i) => ({ ...r, id: `r${i}`, orgId: "o", tenderId: "t", createdAt: "", verification: "unverified", extractedBy: "heuristic" }));

describe("text utilities", () => {
  it("parses Greek and English amounts", () => {
    expect(parseAmounts("τουλάχιστον 500.000,00 €")).toEqual([500000]);
    expect(parseAmounts("EUR 1,200,000.50")).toEqual([1200000.5]);
  });
  it("parses Greek dates with time", () => {
    const d = parseDates("15/01/2027 και ώρα 15:00");
    expect(d[0].iso).toBe("2027-01-15T13:00:00.000Z");
  });
  it("parses year spans", () => {
    expect(parseYears("των τελευταίων τριών (3) ετών")).toBe(3);
    expect(parseYears("in the last three financial years")).toBe(3);
  });
  it("normalises accents and final sigma", () => {
    expect(normalize("Ενημερότητας")).toBe("ενημεροτητασ");
  });
});

describe("requirement extraction (heuristic)", () => {
  it("extracts the turnover threshold with page evidence", () => {
    const t = requirements.find((r) => r.threshold?.kind === "turnover");
    expect(t?.threshold?.value).toBe(500000);
    expect(t?.evidence.page).toBe(2);
    expect(t?.category).toBe("financial");
  });
  it("extracts certifications, guarantee and experience", () => {
    expect(requirements.filter((r) => r.category === "certification").length).toBeGreaterThanOrEqual(2);
    expect(requirements.find((r) => r.category === "guarantee" && r.threshold?.value === 2)).toBeTruthy();
    expect(requirements.find((r) => r.threshold?.kind === "project_value")?.threshold?.value).toBe(150000);
  });
  it("every requirement carries a verbatim excerpt from its page", () => {
    for (const r of requirements) {
      const page = pages.find((p) => p.page === r.evidence.page)!;
      const probe = r.evidence.excerpt.replace(/…$/, "").slice(0, 40);
      expect(page.text.replace(/\s+/g, " ")).toContain(probe);
    }
  });
  it("detects the contradictory submission deadlines", () => {
    expect(issues.some((i) => i.description.includes("submission deadlines"))).toBe(true);
  });
});

describe("CPV similarity", () => {
  it("scores hierarchy", () => {
    expect(cpvSimilarity("72212000-4", "72212000-4")).toBe(1);
    expect(cpvSimilarity("72000000-5", "72212000-4")).toBe(0.85);
    expect(cpvSimilarity("72212000-4", "72267000-4")).toBe(0.6);
    expect(cpvSimilarity("45233140-2", "72212000-4")).toBe(0);
  });
});

describe("retrieval", () => {
  it("finds the guarantee clause", () => {
    const chunks = pages.map((p) => ({ id: `c${p.page}`, orgId: "o", tenderId: "t", documentId: "d", filename: "f", page: p.page, text: p.text }));
    const hits = bm25("εγγυητική επιστολή συμμετοχής ποσοστό", chunks, 2);
    expect(hits[0].chunk.page).toBe(4);
  });
});

const tender: Tender = { id: "t", sourceKey: "demo_sample", externalId: "x", isSample: true, ownerOrgId: null, title: "Development of a citizen digital services platform", description: "web platform software", authority: "A", country: "GR", region: "attica", cpvCodes: ["72212000-4"], estimatedValue: 420000, currency: "EUR", contractType: "services", publishedAt: "2026-11-01T00:00:00Z", deadlineAt: "2027-01-15T13:00:00Z", status: "open", language: "el", ingestedAt: "" };
const profile: CompanyProfile = { orgId: "o", description: "software development", services: ["software development", "web platform"], cpvCodes: ["72212000-4"], operatingRegions: ["ALL_GR"], annualTurnover: 400000, turnoverHistory: [], resources: [], preferences: { contractTypes: ["services"], excludeKeywords: [], minDaysToDeadline: 10, minBudget: 50000, maxBudget: 1000000 }, version: 1, updatedAt: "" };

describe("matching", () => {
  const m = computeMatch({ tender, profile, capabilities: [], requirements: reqs, now: new Date("2026-11-30") });
  it("flags turnover below threshold as a critical gap and caps the score", () => {
    const fin = m.criteria.find((c) => c.key === "financial")!;
    expect(fin.status).toBe("missing");
    expect(fin.critical).toBe(true);
    expect(m.score).toBeLessThanOrEqual(45);
  });
  it("gives full CPV relevance on exact match", () => {
    expect(m.criteria.find((c) => c.key === "cpv")!.score).toBe(1);
  });
  it("never claims eligibility in its summary", () => {
    expect(m.summary.toLowerCase()).not.toContain("eligible");
  });
  it("Go/No-Go returns no_go with a blocking critical gap", () => {
    const d = computeDecision(tender, { ...m, id: "m", orgId: "o", computedAt: "" }, [], DEFAULT_ASSUMPTIONS, new Date("2026-11-30"));
    expect(d.recommendation).toBe("no_go");
  });
});

describe("compliance", () => {
  it("never auto-verifies; available docs are 'available' at most", () => {
    const items = generateChecklist(reqs, [{ id: "cd", orgId: "o", category: "tax_clearance", title: "Tax", filename: "t.pdf", mime: "", size: 1, storageKey: "", sha256: "", uploadedBy: "", uploadedAt: "", pages: [], extractionStatus: "done" }]);
    expect(items.some((i) => i.status === "verified")).toBe(false);
    expect(items.find((i) => i.title.startsWith("Tax clearance"))?.status).toBe("available");
  });
  it("eligibility items never say eligible", () => {
    const e = assessEligibility(reqs, [], 600000);
    expect(e.find((x) => x.reason.includes("500,000"))?.status).toBe("likely_met");
  });
});

describe("hallucination guard", () => {
  it("flags figures not present in grounding", () => {
    expect(unsupportedClaims("We delivered 12 projects worth €950,000", "projects 210,000")).toContain("950,000");
    expect(unsupportedClaims("value €210,000 [[INPUT REQUIRED: 999]]", "value 210,000")).toEqual([]);
  });
});

describe("permissions", () => {
  it("enforces role matrix", () => {
    expect(can("viewer", "bid.edit")).toBe(false);
    expect(can("bid_specialist", "compliance.verify")).toBe(false);
    expect(can("procurement_manager", "decision.override")).toBe(true);
    expect(can("admin", "billing.manage")).toBe(false);
  });
});

describe("PDF line-wrap handling", () => {
  it("joins wrapped lines so thresholds split across lines are still extracted", () => {
    const wrapped = [{ page: 1, text: "2.3 Οικονομική επάρκεια\nΟι οικονομικοί φορείς απαιτείται να διαθέτουν μέσο ετήσιο γενικό κύκλο\nεργασιών των τελευταίων τριών (3) ετών τουλάχιστον\n500.000,00 €.\n2.4 Επόμενο άρθρο" }];
    const r = extractRequirementsHeuristic(wrapped, detectSections(wrapped), { filename: "w.pdf" });
    expect(r.requirements.find((x) => x.threshold?.kind === "turnover")?.threshold?.value).toBe(500000);
  });
});
