import type { PageText, TenderRequirement } from "@/lib/types";
import { extractRequirementsHeuristic } from "@/lib/engine/extract";
import { detectSections } from "@/lib/engine/sections";
import { bm25 } from "@/lib/engine/retrieval";
import { normalize } from "@/lib/text";
import { SAMPLE_DOC_PAGES } from "@/lib/seed/sample-document";
import { GOLD_CONTRADICTIONS, GOLD_REQUIREMENTS, RETRIEVAL_CASES } from "./dataset";

type Extracted = Pick<TenderRequirement, "category" | "text" | "evidence" | "threshold">;

const squash = (s: string) => normalize(s).replace(/\s+/g, " ");

/** Score an extraction run against the gold set. Pure function — usable for any engine. */
export function scoreExtraction(pages: PageText[], extracted: Extracted[], issues: { description: string }[]) {
  const matchedGold = new Set<string>();
  let truePos = 0, thresholdCorrect = 0, thresholdTotal = 0, grounded = 0;
  for (const e of extracted) {
    const page = pages.find((p) => p.page === e.evidence.page);
    const excerpt = squash(e.evidence.excerpt.replace(/…$/, ""));
    if (page && squash(page.text).replace(/\s+/g, " ").includes(excerpt.slice(0, 60))) grounded++;
    const hay = squash(`${e.text} ${e.evidence.excerpt}`);
    const g = GOLD_REQUIREMENTS.find((gr) => !matchedGold.has(gr.id) && gr.page === e.evidence.page && hay.includes(gr.phrase) && (Array.isArray(gr.category) ? gr.category.includes(e.category) : gr.category === e.category));
    if (g) {
      matchedGold.add(g.id);
      truePos++;
      if (g.threshold) {
        thresholdTotal++;
        if (e.threshold?.kind === g.threshold.kind && e.threshold.value === g.threshold.value) thresholdCorrect++;
      }
    }
  }
  const precision = extracted.length ? truePos / extracted.length : 0;
  const recall = truePos / GOLD_REQUIREMENTS.length;
  const contradictionRecall = GOLD_CONTRADICTIONS.filter((c) => issues.some((i) => i.description.includes(c))).length / GOLD_CONTRADICTIONS.length;
  return {
    extraction_precision: round(precision),
    extraction_recall: round(recall),
    extraction_f1: round(precision + recall ? (2 * precision * recall) / (precision + recall) : 0),
    threshold_accuracy: round(thresholdTotal ? thresholdCorrect / GOLD_REQUIREMENTS.filter((g) => g.threshold).length : 0),
    groundedness: round(extracted.length ? grounded / extracted.length : 1),
    hallucination_rate: round(extracted.length ? 1 - grounded / extracted.length : 0),
    contradiction_recall: round(contradictionRecall),
    missed: GOLD_REQUIREMENTS.filter((g) => !matchedGold.has(g.id)).map((g) => g.id),
  };
}

export function scoreRetrieval(pages: PageText[], k = 3) {
  const chunks = pages.map((p) => ({ id: `c${p.page}`, orgId: "eval", tenderId: "eval", documentId: "eval", filename: "sample", page: p.page, text: p.text }));
  let hits = 0, rr = 0;
  for (const c of RETRIEVAL_CASES) {
    const res = bm25(c.q, chunks, k);
    const rank = res.findIndex((r) => r.chunk.page === c.page);
    if (rank >= 0) { hits++; rr += 1 / (rank + 1); }
  }
  return { retrieval_hit_at_3: round(hits / RETRIEVAL_CASES.length), retrieval_mrr: round(rr / RETRIEVAL_CASES.length) };
}

export function runHeuristicEval() {
  const pages = SAMPLE_DOC_PAGES.map((text, i) => ({ page: i + 1, text }));
  const started = performance.now();
  const r = extractRequirementsHeuristic(pages, detectSections(pages), { filename: "sample" });
  const latency = performance.now() - started;
  const ex = scoreExtraction(pages, r.requirements, r.issues);
  const rt = scoreRetrieval(pages);
  const { missed, ...metrics } = ex;
  return { engine: "heuristic", cases: pages.length, metrics: { ...metrics, ...rt, latency_ms: round(latency), cost_usd: 0 }, missed };
}

const round = (n: number) => Math.round(n * 1000) / 1000;
