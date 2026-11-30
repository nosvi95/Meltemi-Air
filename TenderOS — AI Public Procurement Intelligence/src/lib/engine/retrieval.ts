import type { DocumentChunk, PageText } from "@/lib/types";
import { tokenize } from "@/lib/text";

const CHUNK_CHARS = 1200;
const OVERLAP = 200;

/** Page-preserving chunking: chunks never cross page boundaries, so citations stay exact. */
export function chunkPages(pages: PageText[], sections: { title: string; page: number }[]) {
  const out: { page: number; section?: string; text: string }[] = [];
  for (const p of pages) {
    const text = p.text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const section = [...sections].reverse().find((s) => s.page <= p.page)?.title;
    for (let i = 0; i < text.length; i += CHUNK_CHARS - OVERLAP) {
      out.push({ page: p.page, section, text: text.slice(i, i + CHUNK_CHARS) });
      if (i + CHUNK_CHARS >= text.length) break;
    }
  }
  return out;
}

export interface ScoredChunk { chunk: DocumentChunk; score: number }

/** Okapi BM25 over the (already org- and tender-scoped) chunk set. */
export function bm25(query: string, chunks: DocumentChunk[], k = 6): ScoredChunk[] {
  const q = [...new Set(tokenize(query))];
  if (!q.length || !chunks.length) return [];
  const docs = chunks.map((c) => tokenize(c.text));
  const avg = docs.reduce((a, d) => a + d.length, 0) / docs.length;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length, k1 = 1.4, b = 0.75;
  const scored = docs.map((d, i) => {
    const tf = new Map<string, number>();
    for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
    let s = 0;
    for (const t of q) {
      const f = tf.get(t);
      if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avg)));
    }
    // Fraction of query terms matched, used to judge whether evidence is sufficient.
    const matched = q.filter((t) => tf.has(t)).length / q.length;
    return { chunk: chunks[i], score: s, matched };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, k)
    .map(({ chunk, score, matched }) => ({ chunk, score: Number((score * (0.5 + matched / 2)).toFixed(3)) }));
}

export function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/** Hybrid: reciprocal-rank fusion of BM25 and vector similarity when embeddings exist. */
export function hybrid(query: string, qEmb: number[] | null, chunks: DocumentChunk[], k = 6): ScoredChunk[] {
  const lex = bm25(query, chunks, 20);
  if (!qEmb) return lex.slice(0, k);
  const vec = chunks
    .filter((c) => c.embedding)
    .map((c) => ({ chunk: c, score: cosine(qEmb, c.embedding!) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  const fused = new Map<string, ScoredChunk>();
  const add = (list: ScoredChunk[]) => list.forEach((s, rank) => {
    const prev = fused.get(s.chunk.id);
    fused.set(s.chunk.id, { chunk: s.chunk, score: (prev?.score ?? 0) + 1 / (60 + rank) });
  });
  add(lex); add(vec);
  return [...fused.values()].sort((a, b) => b.score - a.score).slice(0, k);
}

/** Minimum lexical evidence for an extractive answer to count as "found in documents". */
export const EVIDENCE_THRESHOLD = 2.5;
