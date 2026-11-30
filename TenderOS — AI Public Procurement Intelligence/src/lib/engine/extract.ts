import type { Evidence, PageText, RequirementCategory, TenderRequirement } from "@/lib/types";
import { excerpt, normalize, parseAmounts, parseDates, parsePercent, parseYears } from "@/lib/text";
import { sectionAt } from "./sections";

/**
 * Deterministic requirement extractor (Greek + English).
 * Used in demo mode, as the fallback when LLM calls fail, and as the evaluation
 * baseline. Every item carries page + verbatim excerpt.
 */

type Draft = Omit<TenderRequirement, "id" | "orgId" | "tenderId" | "createdAt" | "verification" | "extractedBy">;

const RULES: { cat: RequirementCategory; patterns: RegExp[]; weight: number }[] = [
  { cat: "deadline", weight: 3, patterns: [/καταληκτικ[a-zα-ω0-9]* ημερομηνι/, /ημερομηνια (?:και ωρα )?(?:λη[ξψ]|υποβολ)/, /deadline/, /time limit for receipt/, /closing date/] },
  { cat: "guarantee", weight: 3, patterns: [/εγγυητικ[a-zα-ω0-9]* επιστολ/, /εγγυησ[a-zα-ω0-9]* (?:συμμετοχ|καλησ εκτελεσ)/, /tender guarantee/, /bid (?:bond|guarantee)/, /performance guarantee/] },
  { cat: "financial", weight: 3, patterns: [/κυκλ[a-zα-ω0-9]* εργασιων/, /οικονομικ[a-zα-ω0-9]* και χρηματοοικονομικ[a-zα-ω0-9]* επαρκει/, /ιδια κεφαλαια/, /turnover/, /economic and financial standing/, /financial statements/, /ισολογισμ/] },
  { cat: "experience", weight: 2, patterns: [/τεχνικ[a-zα-ω0-9]* και επαγγελματικ[a-zα-ω0-9]* ικανοτητ/, /παρομοι[a-zα-ω0-9]* (?:εργ|συμβασ|εργασ)/, /εμπειρι/, /similar (?:contracts|projects|services)/, /technical and professional ability/, /experience/, /references/] },
  { cat: "certification", weight: 2, patterns: [/\biso\s?\d{4,5}/, /πιστοποιητικ[a-zα-ω0-9]* (?:διαχειρισ|ποιοτητ|συμμορφ)/, /πιστοποιησ[a-zα-ω0-9]* (?:iso|ποιοτητ|διαχειρισ|συμμορφ)/, /(?<![a-zα-ω])μεεπ(?![a-zα-ω])|μητρωο εργοληπτικων/, /(?<![a-zα-ω])μητε(?![a-zα-ω])/, /certificat/, /accredit/, /ελοτ en/] },
  { cat: "eligibility", weight: 2, patterns: [/λογοι αποκλεισμου/, /φορολογικ[a-zα-ω0-9]* ενημεροτητ/, /ασφαλιστικ[a-zα-ω0-9]* ενημεροτητ/, /ποινικ[a-zα-ω0-9]* μητρω/, /(?<![a-zα-ω])(?:εεεσ|τευδ)(?![a-zα-ω])|\bespd\b/, /γ\.?ε\.?μη|επαγγελματικ[a-zα-ω0-9]* μητρω/, /exclusion grounds?/, /tax clearance/, /social security/, /criminal record/, /suitability to pursue/] },
  { cat: "submission", weight: 1, patterns: [/εσηδησ/, /ηλεκτρονικ[a-zα-ω0-9]* υποβολ/, /(?:υπο)?φακελ[a-zα-ω0-9]* (?:δικαιολογητικ|τεχνικ|οικονομικ)/, /τεχνικ[a-zα-ω0-9]* προσφορ/, /οικονομικ[a-zα-ω0-9]* προσφορ/, /submission of tenders/, /electronic(?:ally)? submi/, /envelope/, /technical (?:offer|proposal)/, /financial (?:offer|proposal)/] },
  { cat: "technical", weight: 1, patterns: [/τεχνικ[a-zα-ω0-9]* προδιαγραφ/, /technical specification/, /ελαχιστ[a-zα-ω0-9]* απαιτησ/, /minimum requirement/, /(?:θα|πρεπει να) (?:διαθετ|υποστηριζ|παρεχ)/, /shall (?:support|provide|include|comply)/, /must (?:support|provide|include|comply)/] },
];

const MANDATORY = /(πρεπει|απαιτειται|απαιτουνται|υποχρεουται|υποχρεουνται|υποχρεωτικ|οφειλ|επι ποινη αποκλεισμου|must|shall|required|mandatory|is obliged)/;
const OPTIONAL = /(προαιρετικ|δυναται|μπορει να|optional|may be|where applicable|εφοσον)/;

const ITEM_START = /^(?:\d+(?:\.\d+)*\.?\s|[-•●▪]\s|\(?[α-ωa-z]{1,2}\)\s|(?:ΑΡΘΡΟ|Άρθρο|ΚΕΦΑΛΑΙΟ|Article|ARTICLE|Section)\s)/;

/**
 * Rebuild logical lines from extracted text. PDF text wraps mid-sentence, so a
 * line that does not end a sentence is joined with the next one unless the next
 * line starts a new numbered item, bullet or heading.
 */
export function logicalLines(text: string): string[] {
  const raw = text.replace(/\r/g, "").split(/\n/).map((l) => l.replace(/\s+/g, " ").trim());
  const out: string[] = [];
  let buf = "";
  for (const l of raw) {
    if (!l) { if (buf) out.push(buf); buf = ""; continue; }
    if (!buf) { buf = l; continue; }
    const ended = /[.;:·!?»"]$/.test(buf);
    const isHeading = buf.length < 90 && /^[\d.]+\s+[Α-ΩΆ-ΏA-Z]/.test(buf) && buf === buf.toUpperCase();
    if (ended || isHeading || ITEM_START.test(l)) { out.push(buf); buf = l; }
    else buf = `${buf} ${l}`;
  }
  if (buf) out.push(buf);
  return out;
}

function sentences(text: string): string[] {
  const out: string[] = [];
  for (const l of logicalLines(text)) {
    for (const s of l.split(/(?<=[.;·])\s+(?=[Α-ΩΆ-ΏA-Z0-9(«"])/)) {
      const t = s.trim();
      if (t.length >= 25 && t.length <= 900) out.push(t);
    }
  }
  return out;
}

export function extractRequirementsHeuristic(
  pages: PageText[],
  sections: { title: string; page: number }[],
  doc: { id?: string; filename: string },
): { requirements: Draft[]; issues: { description: string; evidence: Evidence[] }[] } {
  const reqs: Draft[] = [];
  const seen = new Set<string>();

  for (const p of pages) {
    for (const s of sentences(p.text)) {
      const n = normalize(s);
      let best: { cat: RequirementCategory; score: number } | null = null;
      for (const r of RULES) {
        const hits = r.patterns.filter((re) => re.test(n)).length;
        if (hits && (!best || hits * r.weight > best.score)) best = { cat: r.cat, score: hits * r.weight };
      }
      const mandatory = MANDATORY.test(n) && !OPTIONAL.test(n);
      if (!best) {
        // Obligatory sentences with no specific category are still requirements.
        if (!mandatory) continue;
        const sec = normalize(sectionAt(sections, p.page, s, p.text) ?? "");
        best = { cat: /τεχνικ|προδιαγραφ|specification|technical/.test(sec) ? "technical" : "other", score: 1 };
      }
      // Bare headings (short, no obligation) are not requirements.
      if (!mandatory && s.length < 100 && best.cat !== "deadline") continue;
      const hasDate = best.cat === "deadline" && parseDates(s).length > 0;
      // Technical/submission sentences need obligatory language to count as a requirement.
      if ((best.cat === "technical" || best.cat === "submission" || best.cat === "experience") && !MANDATORY.test(n)) continue;
      if (best.cat === "deadline" && !hasDate) continue;
      const key = n.slice(0, 120);
      if (seen.has(key)) continue;
      seen.add(key);

      const draft: Draft = {
        documentId: doc.id,
        category: best.cat,
        text: excerpt(s, 400),
        mandatory: best.cat === "deadline" ? true : mandatory,
        evidence: { documentId: doc.id, filename: doc.filename, page: p.page, section: sectionAt(sections, p.page, s, p.text), excerpt: excerpt(s, 300) },
        confidence: Math.min(0.9, 0.45 + best.score * 0.08 + (mandatory ? 0.1 : 0)),
        aiRunId: undefined,
      };
      const threshold = thresholdFor(best.cat, s, n);
      if (threshold) draft.threshold = threshold;
      if (best.cat === "deadline") draft.dueAt = parseDates(s)[0]?.iso;
      reqs.push(draft);
    }
  }
  return { requirements: reqs, issues: detectContradictions(reqs) };
}

function thresholdFor(cat: RequirementCategory, s: string, n: string): Draft["threshold"] {
  if (cat === "financial" && /κυκλ[a-zα-ω0-9]* εργασιων|turnover/.test(n)) {
    const a = parseAmounts(s);
    if (a.length) return { kind: "turnover", value: Math.max(...a) };
  }
  if (cat === "experience") {
    const a = parseAmounts(s);
    if (a.length) return { kind: "project_value", value: Math.max(...a) };
    const y = parseYears(s);
    if (y) return { kind: "years", value: y };
  }
  if (cat === "guarantee" && /συμμετοχ|tender guarantee|bid (?:bond|guarantee)|participation/.test(n)) {
    const pct = parsePercent(s);
    if (pct !== null && pct < 20) return { kind: "guarantee_pct", value: pct };
  }
  return undefined;
}

/** Flags incompatible values for the same quantity across passages. */
export function detectContradictions(reqs: Pick<Draft, "category" | "threshold" | "dueAt" | "evidence" | "text">[]) {
  const issues: { description: string; evidence: Evidence[] }[] = [];
  const deadlines = reqs.filter((r) => r.category === "deadline" && r.dueAt && /(υποβολ|προσφορ|submission|tenders?|receipt)/.test(normalize(r.text)));
  const distinctDeadlines = [...new Map(deadlines.map((r) => [r.dueAt!.slice(0, 16), r])).values()];
  if (distinctDeadlines.length > 1) {
    issues.push({
      description: `The documents state ${distinctDeadlines.length} different submission deadlines. Confirm the binding date with the contracting authority (later clarifications or the ΕΣΗΔΗΣ system entry normally prevail).`,
      evidence: distinctDeadlines.map((r) => r.evidence),
    });
  }
  for (const kind of ["turnover", "guarantee_pct", "project_value"] as const) {
    const vals = reqs.filter((r) => r.threshold?.kind === kind);
    const distinct = [...new Map(vals.map((r) => [r.threshold!.value, r])).values()];
    if (distinct.length > 1) {
      const label = kind === "turnover" ? "minimum turnover" : kind === "guarantee_pct" ? "guarantee percentage" : "minimum similar-project value";
      issues.push({
        description: `Different values for the ${label} appear in the documents (${distinct.map((d) => d.threshold!.value.toLocaleString("en")).join(" vs ")}). They may refer to different lots — verify.`,
        evidence: distinct.map((r) => r.evidence),
      });
    }
  }
  return issues;
}
