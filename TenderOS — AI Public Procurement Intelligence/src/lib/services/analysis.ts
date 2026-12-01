import "server-only";
import { z } from "zod";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import type { Evidence, QaAnswer, TenderRequirement } from "@/lib/types";
import { embed, generateJson, NoProviderError } from "@/lib/ai/providers";
import { aiConfig, llmAvailable, providerChain } from "@/lib/ai/config";
import { PROMPTS } from "@/lib/ai/prompts";
import { hashInput, heuristicRun, recordAiRun } from "@/lib/ai/runs";
import { detectContradictions, extractRequirementsHeuristic } from "@/lib/engine/extract";
import { chunkPages, EVIDENCE_THRESHOLD, hybrid } from "@/lib/engine/retrieval";
import { excerpt, normalize } from "@/lib/text";
import { consume } from "@/lib/billing/usage";
import { forOrg, getOwned, getVisibleTender } from "./scope";

interface Actor { orgId: string; userId: string }

const CATEGORIES = ["eligibility", "financial", "technical", "experience", "certification", "guarantee", "submission", "deadline", "other"] as const;

const ExtractionSchema = z.object({
  requirements: z.array(z.object({
    category: z.enum(CATEGORIES),
    text: z.string(),
    mandatory: z.boolean(),
    page: z.number().int(),
    excerpt: z.string(),
    threshold_kind: z.enum(["turnover", "project_value", "years", "guarantee_pct", "count", "none"]),
    threshold_value: z.number(),
    due_date: z.string(),
    confidence: z.number(),
  })),
});

const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["requirements"],
  properties: {
    requirements: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["category", "text", "mandatory", "page", "excerpt", "threshold_kind", "threshold_value", "due_date", "confidence"],
        properties: {
          category: { type: "string", enum: [...CATEGORIES] },
          text: { type: "string", description: "Requirement restated concisely in the document language" },
          mandatory: { type: "boolean" },
          page: { type: "integer" },
          excerpt: { type: "string", description: "Verbatim quote from the page, max 300 chars" },
          threshold_kind: { type: "string", enum: ["turnover", "project_value", "years", "guarantee_pct", "count", "none"] },
          threshold_value: { type: "number", description: "0 when threshold_kind is none" },
          due_date: { type: "string", description: "ISO 8601 date-time for deadlines, else empty string" },
          confidence: { type: "number", description: "0..1" },
        },
      },
    },
  },
};

const squash = (s: string) => normalize(s).replace(/[^a-z0-9α-ω]/g, "");

/** Groundedness check: the quoted excerpt must actually occur on the cited page. */
export function isGrounded(excerptText: string, pageText: string): boolean {
  const e = squash(excerptText.replace(/…$/, ""));
  if (e.length < 12) return false;
  const p = squash(pageText);
  return p.includes(e) || p.includes(e.slice(0, Math.max(12, Math.floor(e.length * 0.6))));
}

type Draft = Omit<TenderRequirement, "id" | "orgId" | "tenderId" | "createdAt" | "verification">;

/**
 * Characters of document text per extraction call. Free tiers have low
 * tokens-per-minute limits and local models small context windows, so the
 * OpenAI-compatible provider defaults to smaller batches. Override with
 * AI_EXTRACTION_BATCH_CHARS.
 */
function extractionBatchChars() {
  const env = Number(process.env.AI_EXTRACTION_BATCH_CHARS);
  if (Number.isFinite(env) && env >= 2000) return env;
  if (providerChain()[0] !== "compatible") return 40_000;
  const c = aiConfig().compat!;
  // Ollama: fit the batch inside the context window. Greek text can take ~1 token
  // per 1.5 characters; reserve ~5k tokens for instructions, schema and output.
  if (c.kind === "ollama") return Math.max(2000, Math.min(12_000, Math.floor((c.numCtx - 5000) * 1.5)));
  return 12_000;
}

export async function llmExtract(actor: Actor, pages: { page: number; text: string }[], doc: { id: string; filename: string }) {
  const batches: { page: number; text: string }[][] = [];
  let cur: typeof pages = [], size = 0;
  for (const p of pages) {
    if (size + p.text.length > extractionBatchChars() && cur.length) { batches.push(cur); cur = []; size = 0; }
    cur.push(p); size += p.text.length;
  }
  if (cur.length) batches.push(cur);

  const drafts: Draft[] = [];
  let ungrounded = 0;
  for (const batch of batches) {
    const user = batch.map((p) => `<page number="${p.page}">\n${p.text}\n</page>`).join("\n\n");
    const r = await generateJson({ system: PROMPTS.document_extraction.system, user: `Document: ${doc.filename}\n\n${user}`, schema: EXTRACTION_JSON_SCHEMA, schemaName: "tender_requirements" });
    const parsed = ExtractionSchema.parse(r.data);
    const run = recordAiRun({
      orgId: actor.orgId, userId: actor.userId, service: "document_extraction", promptVersion: PROMPTS.document_extraction.version,
      provider: r.provider, model: r.model, inputHash: hashInput(user), outputSummary: `${parsed.requirements.length} items`,
      latencyMs: r.latencyMs, tokensIn: r.tokensIn, tokensOut: r.tokensOut, costUsd: r.costUsd, status: r.attempts.length ? "fallback" : "success",
    });
    for (const it of parsed.requirements) {
      const page = batch.find((p) => p.page === it.page);
      if (!page || !isGrounded(it.excerpt, page.text)) { ungrounded++; continue; }
      drafts.push({
        documentId: doc.id,
        category: it.category,
        text: it.text,
        mandatory: it.mandatory,
        threshold: it.threshold_kind !== "none" && it.threshold_value > 0 ? { kind: it.threshold_kind, value: it.threshold_value } : undefined,
        dueAt: it.due_date && !Number.isNaN(Date.parse(it.due_date)) ? new Date(it.due_date).toISOString() : undefined,
        evidence: { documentId: doc.id, filename: doc.filename, page: it.page, excerpt: excerpt(it.excerpt) },
        confidence: Math.max(0, Math.min(1, it.confidence)),
        extractedBy: "llm",
        aiRunId: run.id,
      });
    }
  }
  return { drafts, ungrounded };
}

export interface AnalysisResult { requirements: number; issues: number; engine: "heuristic" | "llm"; ungrounded: number; note?: string }

export async function analyseTenderDocument(actor: Actor, documentId: string): Promise<AnalysisResult> {
  const d = db();
  const doc = getOwned(d.tenderDocuments, actor.orgId, documentId, "Document");
  consume(actor.orgId, "ai_analyses");

  // 1. Chunks for retrieval (page-preserving)
  d.chunks = d.chunks.filter((c) => !(c.orgId === actor.orgId && c.documentId === doc.id));
  const pieces = chunkPages(doc.pages, doc.sections);
  let embeddings: number[][] | null = null;
  try { embeddings = await embed(pieces.map((p) => p.text)); } catch { embeddings = null; }
  pieces.forEach((p, i) => d.chunks.push({ id: newId(), orgId: actor.orgId, tenderId: doc.tenderId, documentId: doc.id, filename: doc.filename, page: p.page, section: p.section, text: p.text, embedding: embeddings?.[i] }));

  // 2. Requirements: LLM with grounding check, falling back to the deterministic extractor.
  const started = Date.now();
  let drafts: Draft[] = [];
  let engine: "heuristic" | "llm" = "heuristic";
  let ungrounded = 0;
  let note: string | undefined;
  if (llmAvailable()) {
    try {
      const r = await llmExtract(actor, doc.pages, doc);
      drafts = r.drafts; ungrounded = r.ungrounded; engine = "llm";
    } catch (e) {
      note = e instanceof NoProviderError ? undefined : `AI extraction failed (${e instanceof Error ? e.message.slice(0, 160) : "error"}); used the deterministic extractor instead.`;
    }
  }
  if (engine === "heuristic") {
    const h = extractRequirementsHeuristic(doc.pages, doc.sections, doc);
    drafts = h.requirements.map((r) => ({ ...r, extractedBy: "heuristic" as const }));
    heuristicRun(actor.orgId, actor.userId, "document_extraction", doc.sha256, `${drafts.length} items`, Date.now() - started, note ? "fallback" : "success", note);
  }

  // Replace previous unreviewed auto-extracted requirements for this document; keep human-reviewed ones.
  d.requirements = d.requirements.filter((r) => !(r.orgId === actor.orgId && r.documentId === doc.id && r.verification === "unverified" && r.extractedBy !== "manual"));
  const kept = forOrg(d.requirements, actor.orgId).filter((r) => r.documentId === doc.id);
  for (const dr of drafts) {
    if (kept.some((k) => normalize(k.text) === normalize(dr.text))) continue;
    d.requirements.push({ ...dr, id: newId(), orgId: actor.orgId, tenderId: doc.tenderId, verification: "unverified", createdAt: nowIso() });
  }

  // 3. Contradictions across all documents of this tender
  const tenderReqs = forOrg(d.requirements, actor.orgId).filter((r) => r.tenderId === doc.tenderId && r.verification !== "rejected");
  d.issues = d.issues.filter((i) => !(i.orgId === actor.orgId && i.tenderId === doc.tenderId));
  const issues = detectContradictions(tenderReqs);
  for (const i of issues) d.issues.push({ id: newId(), orgId: actor.orgId, tenderId: doc.tenderId, kind: "contradiction", description: i.description, evidence: i.evidence, createdAt: nowIso() });

  doc.status = "ready";
  doc.analysedAt = nowIso();
  doc.analysisEngine = engine;
  persist();
  return { requirements: drafts.length, issues: issues.length, engine, ungrounded, note };
}

const QaSchema = z.object({ answer: z.string(), verified: z.boolean(), citations: z.array(z.number().int()) });
const QA_JSON_SCHEMA = {
  type: "object", additionalProperties: false, required: ["answer", "verified", "citations"],
  properties: { answer: { type: "string" }, verified: { type: "boolean" }, citations: { type: "array", items: { type: "integer" } } },
};

/** Document-grounded Q&A. Retrieval is strictly limited to this organisation's chunks for this tender. */
export async function answerQuestion(actor: Actor, tenderId: string, question: string): Promise<QaAnswer> {
  getVisibleTender(actor.orgId, tenderId);
  const chunks = forOrg(db().chunks, actor.orgId).filter((c) => c.tenderId === tenderId);
  if (!chunks.length) return { answer: "No analysed documents for this tender yet. Upload the tender documents and run the analysis first.", verified: false, citations: [], engine: "heuristic" };

  let qEmb: number[] | null = null;
  try { qEmb = (await embed([question]))?.[0] ?? null; } catch { qEmb = null; }
  const hits = hybrid(question, qEmb, chunks, 6);
  const toEvidence = (c: (typeof chunks)[number]): Evidence => ({ documentId: c.documentId, filename: c.filename, page: c.page, section: c.section, excerpt: excerpt(c.text, 280) });

  if (llmAvailable() && hits.length) {
    try {
      consume(actor.orgId, "ai_analyses");
      const context = hits.map((h, i) => `[${i + 1}] (${h.chunk.filename}, p.${h.chunk.page})\n${h.chunk.text}`).join("\n\n");
      const r = await generateJson({ system: PROMPTS.question_answering.system, user: `Context passages:\n${context}\n\nQuestion: ${question}`, schema: QA_JSON_SCHEMA, schemaName: "qa_answer", maxTokens: 4000 });
      const parsed = QaSchema.parse(r.data);
      const cites = [...new Set(parsed.citations)].filter((n) => n >= 1 && n <= hits.length).map((n) => toEvidence(hits[n - 1].chunk));
      recordAiRun({ orgId: actor.orgId, userId: actor.userId, service: "question_answering", promptVersion: PROMPTS.question_answering.version, provider: r.provider, model: r.model, inputHash: hashInput(question), outputSummary: parsed.answer.slice(0, 200), latencyMs: r.latencyMs, tokensIn: r.tokensIn, tokensOut: r.tokensOut, costUsd: r.costUsd, status: "success" });
      return { answer: parsed.answer, verified: parsed.verified && cites.length > 0, citations: cites, engine: "llm" };
    } catch { /* fall through to extractive answer */ }
  }

  const started = Date.now();
  const strong = hits.filter((h) => h.score >= EVIDENCE_THRESHOLD).slice(0, 3);
  heuristicRun(actor.orgId, actor.userId, "question_answering", question, `${strong.length} passages`, Date.now() - started);
  if (!strong.length) {
    return { answer: "This could not be verified in the uploaded documents. No passage sufficiently matches the question — check the documents manually or rephrase.", verified: false, citations: hits.slice(0, 2).map((h) => toEvidence(h.chunk)), engine: "heuristic" };
  }
  return {
    answer: `The most relevant passages are quoted below (extractive answer — no AI provider is configured, so the passages are not summarised). Read them in full before relying on them.`,
    verified: true,
    citations: strong.map((h) => toEvidence(h.chunk)),
    engine: "heuristic",
  };
}
