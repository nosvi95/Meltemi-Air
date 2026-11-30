/**
 * CLI: npm run eval
 * Offline evaluation of the deterministic engine on (1) the clean sample text and
 * (2) the same tender rendered to PDF and re-parsed (real layout, line wraps).
 * LLM-engine evaluation runs from Settings → AI & quality when a provider is
 * configured (it costs tokens, so it is never run implicitly).
 */
import { readFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";
import { runHeuristicEval, scoreExtraction, scoreRetrieval } from "../src/lib/eval/run";
import { extractRequirementsHeuristic } from "../src/lib/engine/extract";
import { detectSections } from "../src/lib/engine/sections";

async function main() {
  const text = runHeuristicEval();
  console.log("Dataset: sample-tender-v1 (clean text) — engine: deterministic");
  console.table(text.metrics);
  if (text.missed.length) console.log("Missed:", text.missed.join(", "));

  const pdf = await getDocumentProxy(new Uint8Array(readFileSync("samples/SAMPLE_Diakiryxi_Psifiakes_Ypiresies.pdf")));
  const { text: pageTexts } = await extractText(pdf, { mergePages: false });
  const pages = (pageTexts as string[]).map((t, i) => ({ page: i + 1, text: t }));
  const started = performance.now();
  const r = extractRequirementsHeuristic(pages, detectSections(pages), { filename: "sample.pdf" });
  const { missed, ...m } = scoreExtraction(pages, r.requirements, r.issues);
  console.log("\nDataset: sample-tender-v1 (rendered PDF) — engine: deterministic");
  console.table({ ...m, ...scoreRetrieval(pages), latency_ms: Math.round(performance.now() - started) });
  if (missed.length) console.log("Missed:", missed.join(", "));

  const failed = [text.metrics, m].some((x) => x.extraction_recall < 0.7 || x.hallucination_rate > 0) || text.metrics.retrieval_hit_at_3 < 0.8;
  if (failed) { console.error("Quality gate FAILED"); process.exit(1); }
  console.log("\nQuality gate passed (note: in-sample — see docs/AI_EVALUATION.md)");
}
main();
