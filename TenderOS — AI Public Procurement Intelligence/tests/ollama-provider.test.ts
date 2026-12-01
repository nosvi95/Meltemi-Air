import { it, expect } from "vitest";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Zero-cost local AI: Ollama native API (/api/chat + /api/embed), mocked.
 * Verifies num_ctx and the JSON schema are sent, batches fit the context window,
 * local embeddings are stored, ungrounded items are dropped, and a context
 * overflow is reported instead of silently truncating the document.
 */
it("Ollama native provider: context-aware batching, local embeddings, overflow detection", async () => {
  const chats: { numCtx: number; hasSchema: boolean; userChars: number }[] = [];
  let embedCalls = 0;
  let overflow = false;
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body);
      res.setHeader("content-type", "application/json");
      if (req.url === "/api/embed") {
        embedCalls++;
        return res.end(JSON.stringify({ embeddings: j.input.map((_: string, i: number) => [1, i, 0.5]) }));
      }
      if (req.url === "/api/chat") {
        const user = j.messages.find((m: { role: string }) => m.role === "user").content as string;
        chats.push({ numCtx: j.options.num_ctx, hasSchema: typeof j.format === "object", userChars: user.length });
        const pages = [...user.matchAll(/<page number="(\d+)">/g)].map((m) => Number(m[1]));
        const requirements = pages.includes(2)
          ? [
              { category: "financial", text: "Κύκλος εργασιών ≥ 500.000 €", mandatory: true, page: 2, excerpt: "μέσο ετήσιο γενικό κύκλο εργασιών των τελευταίων τριών (3) ετών τουλάχιστον 500.000,00 €", threshold_kind: "turnover", threshold_value: 500000, due_date: "", confidence: 0.9 },
              { category: "certification", text: "ISO 50001 required", mandatory: true, page: 2, excerpt: "Απαιτείται πιστοποίηση ISO 50001 ενεργειακής διαχείρισης", threshold_kind: "none", threshold_value: 0, due_date: "", confidence: 0.7 },
            ]
          : [];
        return res.end(JSON.stringify({
          model: j.model, done: true, done_reason: "stop",
          message: { role: "assistant", content: JSON.stringify({ requirements }) },
          prompt_eval_count: overflow ? j.options.num_ctx : 1200, eval_count: 150,
        }));
      }
      res.statusCode = 404;
      res.end("{}");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;

  process.env.TENDEROS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "tos-"));
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_EXTRACTION_BATCH_CHARS;
  process.env.AI_PRIMARY_PROVIDER = "compatible";
  process.env.AI_COMPAT_BASE_URL = `http://127.0.0.1:${port}/v1`;
  process.env.AI_COMPAT_KIND = "ollama";
  process.env.AI_COMPAT_MODEL = "qwen2.5:7b";
  process.env.AI_OLLAMA_NUM_CTX = "6144";
  process.env.AI_OLLAMA_EMBED_MODEL = "bge-m3";

  const { db, nowIso, persist } = await import("@/lib/db/store");
  const { SAMPLE_DOC_PAGES } = await import("@/lib/seed/sample-document");
  const { detectSections } = await import("@/lib/engine/sections");
  const { analyseTenderDocument } = await import("@/lib/services/analysis");
  const { activeModelLabel, aiConfig } = await import("@/lib/ai/config");
  const d = db();
  const orgId = "org1";
  d.subscriptions.push({ orgId, plan: "professional", status: "active", periodStart: nowIso(), periodEnd: nowIso() });
  const pages = SAMPLE_DOC_PAGES.map((text, i) => ({ page: i + 1, text }));
  const addDoc = (id: string) => {
    d.tenderDocuments.push({ id, orgId, tenderId: "t1", filename: `${id}.txt`, mime: "text/plain", size: 1, storageKey: "", sha256: id, uploadedBy: "u", uploadedAt: nowIso(), pages, sections: detectSections(pages), status: "processing" });
    persist();
  };

  try {
    expect(aiConfig().compat?.kind).toBe("ollama");
    expect(activeModelLabel()).toBe("Ollama (local) · qwen2.5:7b");

    addDoc("doc1");
    const r = await analyseTenderDocument({ orgId, userId: "u" }, "doc1");
    expect(r.engine).toBe("llm");
    expect(r.ungrounded).toBe(1); // fabricated ISO 50001 dropped
    const reqs = db().requirements.filter((x) => x.documentId === "doc1");
    expect(reqs).toHaveLength(1);
    expect(reqs[0].threshold).toEqual({ kind: "turnover", value: 500000 });
    // Every request carries the explicit context size and a JSON schema,
    // and batches are sized to fit a 6k window: max(2000, (6144-5000)*1.5) = 2000 chars.
    expect(chats.length).toBeGreaterThan(1);
    for (const c of chats) {
      expect(c.numCtx).toBe(6144);
      expect(c.hasSchema).toBe(true);
      expect(c.userChars).toBeLessThan(2000 + 1500);
    }
    // Local embeddings were stored with the chunks.
    expect(embedCalls).toBeGreaterThan(0);
    expect(db().chunks.filter((c) => c.documentId === "doc1").every((c) => Array.isArray(c.embedding))).toBe(true);

    // Context overflow: reported, and the deterministic engine takes over.
    overflow = true;
    addDoc("doc2");
    const r2 = await analyseTenderDocument({ orgId, userId: "u" }, "doc2");
    expect(r2.engine).toBe("heuristic");
    expect(r2.note).toContain("context window");
    expect(r2.requirements).toBeGreaterThan(15);
  } finally {
    server.close();
  }
}, 60000);
