import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { aiConfig, ollamaRoot, priceFor, providerChain, type ProviderName } from "./config";

export interface JsonCallInput {
  system: string;
  user: string;
  /** JSON Schema (draft 2020-12 subset supported by both providers' structured outputs). */
  schema: Record<string, unknown>;
  schemaName: string;
  maxTokens?: number;
}

export interface JsonCallResult {
  data: unknown;
  provider: ProviderName;
  model: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  latencyMs: number;
  attempts: { provider: ProviderName; error: string }[];
}

export class NoProviderError extends Error {
  constructor() {
    super("No AI provider is configured (set ANTHROPIC_API_KEY or OPENAI_API_KEY).");
  }
}

let anthropicClient: Anthropic | null = null;
let openaiClient: OpenAI | null = null;

async function callAnthropic(input: JsonCallInput) {
  const c = aiConfig();
  anthropicClient ??= new Anthropic({ apiKey: c.anthropicKey, maxRetries: 2, timeout: 120_000 });
  // Server-side refusal fallback is enabled so a safety decline on the primary
  // model is retried on a fallback model inside the same call.
  const res = await anthropicClient.beta.messages.create({
    model: c.anthropicModel,
    max_tokens: input.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: input.system,
    messages: [{ role: "user", content: input.user }],
    output_config: { effort: "medium", format: { type: "json_schema", schema: input.schema } },
  });
  if (res.stop_reason === "refusal") throw new Error("Model declined the request (refusal).");
  if (res.stop_reason === "max_tokens") throw new Error("Output truncated (max_tokens).");
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return {
    data: JSON.parse(text) as unknown,
    model: res.model,
    tokensIn: res.usage.input_tokens,
    tokensOut: res.usage.output_tokens,
  };
}

async function callOpenAI(input: JsonCallInput) {
  const c = aiConfig();
  openaiClient ??= new OpenAI({ apiKey: c.openaiKey, maxRetries: 2, timeout: 120_000 });
  const res = await openaiClient.chat.completions.create({
    model: c.openaiModel,
    max_tokens: input.maxTokens ?? 8000,
    messages: [
      { role: "system", content: input.system },
      { role: "user", content: input.user },
    ],
    response_format: { type: "json_schema", json_schema: { name: input.schemaName, schema: input.schema, strict: false } },
  });
  const text = res.choices[0]?.message?.content ?? "";
  return {
    data: JSON.parse(text) as unknown,
    model: res.model,
    tokensIn: res.usage?.prompt_tokens ?? 0,
    tokensOut: res.usage?.completion_tokens ?? 0,
  };
}

/** Extract a JSON object from model text (tolerates ```json fences and leading prose). */
export function parseJsonLoose(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(t); } catch { /* fall through */ }
  const start = t.indexOf("{"), end = t.lastIndexOf("}");
  if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
  throw new Error("Model did not return valid JSON.");
}

let compatClient: { key: string; client: OpenAI } | null = null;

/**
 * Any OpenAI-compatible endpoint (Groq, Gemini, OpenRouter, Ollama…).
 * Tries strict JSON-schema output first; if the endpoint or model rejects it,
 * retries in JSON mode with the schema embedded in the prompt. Either way the
 * caller validates with zod and the grounding check, so weaker free models can
 * produce fewer results but cannot inject unverifiable ones.
 */
export class ContextOverflowError extends Error {}

/**
 * Ollama native API. Unlike its OpenAI-compatible endpoint, /api/chat lets us
 * set the context window per request (num_ctx). Ollama's default window can be
 * as small as 4k tokens, and longer prompts are truncated without an error, so
 * we set it explicitly and fail loudly if the prompt still did not fit.
 */
async function callOllama(input: JsonCallInput) {
  const c = aiConfig().compat!;
  const res = await fetch(`${ollamaRoot(c.baseUrl)}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: c.model,
      stream: false,
      keep_alive: "30m",
      format: input.schema,
      options: { num_ctx: c.numCtx, temperature: 0 },
      messages: [
        { role: "system", content: `${input.system}\n\nRespond with JSON matching the provided schema.` },
        { role: "user", content: input.user },
      ],
    }),
    signal: AbortSignal.timeout(c.timeoutMs),
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    if (res.status === 404 && /not found/i.test(body)) throw new Error(`Ollama model "${c.model}" is not installed. Run: ollama pull ${c.model}`);
    throw new Error(`Ollama responded ${res.status}: ${body}`);
  }
  const j = (await res.json()) as { model?: string; message?: { content?: string }; prompt_eval_count?: number; eval_count?: number; done_reason?: string };
  const tokensIn = j.prompt_eval_count ?? 0;
  const tokensOut = j.eval_count ?? 0;
  if (tokensIn >= c.numCtx - 16) {
    throw new ContextOverflowError(`Prompt (${tokensIn} tokens) filled the ${c.numCtx}-token context window, so text may have been cut off. Lower AI_EXTRACTION_BATCH_CHARS or raise AI_OLLAMA_NUM_CTX.`);
  }
  if (j.done_reason === "length") throw new Error("Ollama output was truncated (context window full). Raise AI_OLLAMA_NUM_CTX.");
  return { data: parseJsonLoose(j.message?.content ?? ""), model: j.model || c.model, tokensIn, tokensOut };
}

async function callCompatible(input: JsonCallInput) {
  const c = aiConfig().compat!;
  if (c.kind === "ollama") return callOllama(input);
  const key = `${c.baseUrl}|${c.apiKey ?? ""}`;
  if (compatClient?.key !== key) {
    compatClient = { key, client: new OpenAI({ baseURL: c.baseUrl, apiKey: c.apiKey ?? "not-needed", maxRetries: 2, timeout: c.timeoutMs }) };
  }
  const client = compatClient.client;
  const messages = (system: string) => [
    { role: "system" as const, content: system },
    { role: "user" as const, content: input.user },
  ];
  let res;
  try {
    res = await client.chat.completions.create({
      model: c.model,
      max_tokens: input.maxTokens ?? 8000,
      temperature: 0,
      messages: messages(input.system),
      response_format: { type: "json_schema", json_schema: { name: input.schemaName, schema: input.schema, strict: true } },
    });
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status !== 400 && status !== 422) throw e;
    res = await client.chat.completions.create({
      model: c.model,
      max_tokens: input.maxTokens ?? 8000,
      temperature: 0,
      messages: messages(`${input.system}\n\nRespond with a single JSON object only, matching this JSON Schema exactly:\n${JSON.stringify(input.schema)}`),
      response_format: { type: "json_object" },
    });
  }
  const text = res.choices[0]?.message?.content ?? "";
  return {
    data: parseJsonLoose(text),
    model: res.model || c.model,
    tokensIn: res.usage?.prompt_tokens ?? 0,
    tokensOut: res.usage?.completion_tokens ?? 0,
  };
}

/**
 * Structured JSON generation with provider fallback (primary → secondary).
 * Callers validate `data` with zod and fall back to the deterministic engine
 * on failure, so the product never silently depends on a single vendor.
 */
export async function generateJson(input: JsonCallInput): Promise<JsonCallResult> {
  const chain = providerChain();
  if (chain.length === 0) throw new NoProviderError();
  const attempts: JsonCallResult["attempts"] = [];
  for (const provider of chain) {
    const started = Date.now();
    try {
      const r = provider === "anthropic" ? await callAnthropic(input) : provider === "openai" ? await callOpenAI(input) : await callCompatible(input);
      const [pin, pout] = priceFor(r.model.replace(/-\d{8}$/, ""));
      return {
        ...r,
        provider,
        costUsd: (r.tokensIn * pin + r.tokensOut * pout) / 1_000_000,
        latencyMs: Date.now() - started,
        attempts,
      };
    } catch (e) {
      attempts.push({ provider, error: e instanceof Error ? e.message : String(e) });
    }
  }
  throw new Error(`All AI providers failed: ${attempts.map((a) => `${a.provider}: ${a.error}`).join("; ")}`);
}

/**
 * Embeddings: OpenAI when configured, otherwise a local Ollama embedding model
 * (AI_OLLAMA_EMBED_MODEL, e.g. bge-m3). Returns null when neither is available;
 * retrieval then uses lexical BM25 only.
 */
export async function embed(texts: string[]): Promise<number[][] | null> {
  const c = aiConfig();
  if (texts.length === 0 || c.embeddingProvider === "none") return null;
  if (c.embeddingProvider === "openai") {
    openaiClient ??= new OpenAI({ apiKey: c.openaiKey, maxRetries: 2, timeout: 60_000 });
    const res = await openaiClient.embeddings.create({ model: c.embeddingModel, input: texts });
    return res.data.map((d) => d.embedding);
  }
  const root = c.compat?.kind === "ollama" ? ollamaRoot(c.compat.baseUrl) : (process.env.AI_OLLAMA_URL || "http://localhost:11434");
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 32) {
    const res = await fetch(`${root}/api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: c.ollamaEmbedModel, input: texts.slice(i, i + 32), keep_alive: "30m" }),
      signal: AbortSignal.timeout(5 * 60_000),
    });
    if (!res.ok) throw new Error(`Ollama embeddings responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
    out.push(...((await res.json()) as { embeddings: number[][] }).embeddings);
  }
  return out;
}
