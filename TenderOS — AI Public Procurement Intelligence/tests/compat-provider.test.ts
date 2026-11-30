import { it, expect } from "vitest";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Free / open models via an OpenAI-compatible API (Groq, Gemini, OpenRouter, Ollama).
 * A local mock server rejects json_schema (as some endpoints do), then returns fenced
 * JSON with one real and one fabricated requirement. The fabricated one must be dropped.
 */
it("OpenAI-compatible provider: schema fallback, loose JSON parsing, grounding filter", async () => {
  const seen: string[] = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body);
      seen.push(`${j.response_format?.type} auth=${req.headers.authorization}`);
      if (j.response_format?.type === "json_schema") {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: { message: "response_format json_schema not supported" } }));
      }
      const content = "```json\n" + JSON.stringify({ requirements: [
        { category: "financial", text: "Μέσος κύκλος εργασιών ≥ 500.000 €", mandatory: true, page: 2, excerpt: "μέσο ετήσιο γενικό κύκλο εργασιών των τελευταίων τριών (3) ετών τουλάχιστον 500.000,00 €", threshold_kind: "turnover", threshold_value: 500000, due_date: "", confidence: 0.9 },
        { category: "certification", text: "ISO 14001 required", mandatory: true, page: 3, excerpt: "Οι φορείς πρέπει να διαθέτουν ISO 14001 περιβαλλοντικής διαχείρισης", threshold_kind: "none", threshold_value: 0, due_date: "", confidence: 0.8 },
      ] }) + "\n```";
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "x", object: "chat.completion", created: 0, model: j.model, choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }], usage: { prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200 } }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;

  process.env.TENDEROS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "tos-"));
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  process.env.AI_COMPAT_BASE_URL = `http://127.0.0.1:${port}/v1`;
  process.env.AI_COMPAT_MODEL = "free-model";
  process.env.AI_COMPAT_API_KEY = "test-key";
  process.env.AI_PRIMARY_PROVIDER = "compatible";

  const { db, nowIso, persist } = await import("@/lib/db/store");
  const { SAMPLE_DOC_PAGES } = await import("@/lib/seed/sample-document");
  const { detectSections } = await import("@/lib/engine/sections");
  const { analyseTenderDocument } = await import("@/lib/services/analysis");
  const d = db();
  const orgId = "org1";
  d.subscriptions.push({ orgId, plan: "professional", status: "active", periodStart: nowIso(), periodEnd: nowIso() });
  const pages = SAMPLE_DOC_PAGES.map((text, i) => ({ page: i + 1, text }));
  d.tenderDocuments.push({ id: "doc1", orgId, tenderId: "t1", filename: "s.txt", mime: "text/plain", size: 1, storageKey: "", sha256: "x", uploadedBy: "u", uploadedAt: nowIso(), pages, sections: detectSections(pages), status: "processing" });
  persist();

  try {
    const r = await analyseTenderDocument({ orgId, userId: "u" }, "doc1");
    const reqs = db().requirements.filter((x) => x.tenderId === "t1");
    const run = db().aiRuns.find((x) => x.service === "document_extraction")!;
    expect(r.engine).toBe("llm");
    expect(r.ungrounded).toBe(1); // fabricated ISO 14001 quote discarded
    expect(reqs).toHaveLength(1);
    expect(reqs[0].threshold).toEqual({ kind: "turnover", value: 500000 });
    expect(run.provider).toBe("compatible");
    expect(seen[0]).toBe("json_schema auth=Bearer test-key");
    expect(seen[1]).toBe("json_object auth=Bearer test-key");
  } finally {
    server.close();
  }
}, 60000);
