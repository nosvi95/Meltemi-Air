import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { aiConfig, priceFor, providerChain, type ProviderName } from "./config";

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
      const r = provider === "anthropic" ? await callAnthropic(input) : await callOpenAI(input);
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

/** Embeddings via OpenAI when configured; returns null when unavailable (lexical retrieval is used instead). */
export async function embed(texts: string[]): Promise<number[][] | null> {
  const c = aiConfig();
  if (c.embeddingProvider !== "openai" || texts.length === 0) return null;
  openaiClient ??= new OpenAI({ apiKey: c.openaiKey, maxRetries: 2, timeout: 60_000 });
  const res = await openaiClient.embeddings.create({ model: c.embeddingModel, input: texts });
  return res.data.map((d) => d.embedding);
}
