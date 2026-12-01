import "server-only";

/**
 * AI configuration. All keys are read server-side only; nothing here is
 * importable from client components ("server-only").
 */
/**
 * "compatible" = any OpenAI-compatible endpoint, which covers the main free
 * options: Groq (free tier), Google Gemini (free quota), OpenRouter (":free"
 * models) and Ollama (local, free, data never leaves your machine).
 */
export type ProviderName = "anthropic" | "openai" | "compatible";

/**
 * Presets for OpenAI-compatible providers. Default models are starting points:
 * free model line-ups change often, so set AI_COMPAT_MODEL to a model listed in
 * your provider's console.
 */
export const COMPAT_PRESETS: Record<string, { label: string; baseUrl: string; model: string; needsKey: boolean }> = {
  groq: { label: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile", needsKey: true },
  gemini: { label: "Google Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/", model: "gemini-2.5-flash", needsKey: true },
  openrouter: { label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "", needsKey: true },
  ollama: { label: "Ollama (local)", baseUrl: "http://localhost:11434/v1", model: "qwen2.5:7b", needsKey: false },
};

export interface AiConfig {
  anthropicKey?: string;
  openaiKey?: string;
  primary: ProviderName;
  anthropicModel: string;
  openaiModel: string;
  compat?: {
    label: string; baseUrl: string; apiKey?: string; model: string;
    /** "ollama" = use Ollama's native API (explicit context size, schema-constrained output). */
    kind: "openai" | "ollama";
    numCtx: number; timeoutMs: number;
  };
  /** Local embedding model served by Ollama (e.g. bge-m3), used when OpenAI embeddings are not configured. */
  ollamaEmbedModel?: string;
  embeddingProvider: "openai" | "ollama" | "none";
  embeddingModel: string;
}

function compatConfig(): AiConfig["compat"] {
  const preset = COMPAT_PRESETS[(process.env.AI_COMPAT_PRESET || "").toLowerCase()];
  const baseUrl = process.env.AI_COMPAT_BASE_URL || preset?.baseUrl;
  const model = process.env.AI_COMPAT_MODEL || preset?.model;
  const apiKey = process.env.AI_COMPAT_API_KEY || undefined;
  if (!baseUrl || !model) return undefined;
  if (preset?.needsKey && !apiKey && !process.env.AI_COMPAT_BASE_URL) return undefined;
  const isOllama = preset === COMPAT_PRESETS.ollama || /:11434\b/.test(baseUrl) || process.env.AI_COMPAT_KIND === "ollama";
  const kind = process.env.AI_COMPAT_KIND === "openai" ? "openai" : isOllama ? "ollama" : "openai";
  const numCtx = Math.max(4096, Number(process.env.AI_OLLAMA_NUM_CTX) || 16384);
  const timeoutMs = Number(process.env.AI_COMPAT_TIMEOUT_MS) || (kind === "ollama" ? 15 * 60_000 : 180_000);
  return { label: preset?.label ?? (kind === "ollama" ? "Ollama (local)" : "OpenAI-compatible"), baseUrl, apiKey, model, kind, numCtx, timeoutMs };
}

/** Root URL of an Ollama server, from an OpenAI-style base URL such as http://localhost:11434/v1. */
export function ollamaRoot(baseUrl: string) {
  return baseUrl.replace(/\/v1\/?$/, "").replace(/\/$/, "");
}

export function aiConfig(): AiConfig {
  const p = process.env.AI_PRIMARY_PROVIDER as ProviderName;
  return {
    anthropicKey: process.env.ANTHROPIC_API_KEY || undefined,
    openaiKey: process.env.OPENAI_API_KEY || undefined,
    primary: p === "openai" || p === "compatible" ? p : "anthropic",
    anthropicModel: process.env.AI_ANTHROPIC_MODEL || "claude-opus-5-5",
    openaiModel: process.env.AI_OPENAI_MODEL || "gpt-4.1-mini",
    compat: compatConfig(),
    ollamaEmbedModel: process.env.AI_OLLAMA_EMBED_MODEL || undefined,
    embeddingProvider: process.env.AI_EMBEDDING_PROVIDER === "none" ? "none"
      : process.env.OPENAI_API_KEY ? "openai"
      : process.env.AI_OLLAMA_EMBED_MODEL ? "ollama" : "none",
    embeddingModel: process.env.AI_EMBEDDING_MODEL || "text-embedding-3-small",
  };
}

/** Provider order for a call: primary first, then the other configured providers. */
export function providerChain(): ProviderName[] {
  const c = aiConfig();
  const available: ProviderName[] = [];
  if (c.anthropicKey) available.push("anthropic");
  if (c.openaiKey) available.push("openai");
  if (c.compat) available.push("compatible");
  return [...available.filter((x) => x === c.primary), ...available.filter((x) => x !== c.primary)];
}

/** Human-readable description of the active primary model, for the UI. */
export function activeModelLabel(): string {
  const c = aiConfig();
  const first = providerChain()[0];
  if (!first) return "Deterministic engine (no AI provider)";
  if (first === "anthropic") return `Anthropic · ${c.anthropicModel}`;
  if (first === "openai") return `OpenAI · ${c.openaiModel}`;
  return `${c.compat!.label} · ${c.compat!.model}`;
}

export function llmAvailable(): boolean {
  return providerChain().length > 0;
}

/**
 * USD per 1M tokens (input, output). Configurable via AI_PRICING_JSON so that
 * cost-per-analysis reporting stays correct as prices change.
 */
const DEFAULT_PRICING: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "gpt-4.1-mini": [0.4, 1.6],
  "text-embedding-3-small": [0.02, 0],
};

export function priceFor(model: string): [number, number] {
  try {
    const custom = process.env.AI_PRICING_JSON ? (JSON.parse(process.env.AI_PRICING_JSON) as Record<string, [number, number]>) : {};
    return custom[model] ?? DEFAULT_PRICING[model] ?? [0, 0];
  } catch {
    return DEFAULT_PRICING[model] ?? [0, 0];
  }
}
