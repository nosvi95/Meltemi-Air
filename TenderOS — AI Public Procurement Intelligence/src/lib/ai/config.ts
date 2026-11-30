import "server-only";

/**
 * AI configuration. All keys are read server-side only; nothing here is
 * importable from client components ("server-only").
 */
export type ProviderName = "anthropic" | "openai";

export interface AiConfig {
  anthropicKey?: string;
  openaiKey?: string;
  primary: ProviderName;
  anthropicModel: string;
  openaiModel: string;
  embeddingProvider: "openai" | "none";
  embeddingModel: string;
}

export function aiConfig(): AiConfig {
  return {
    anthropicKey: process.env.ANTHROPIC_API_KEY || undefined,
    openaiKey: process.env.OPENAI_API_KEY || undefined,
    primary: (process.env.AI_PRIMARY_PROVIDER as ProviderName) === "openai" ? "openai" : "anthropic",
    anthropicModel: process.env.AI_ANTHROPIC_MODEL || "claude-opus-5-5",
    openaiModel: process.env.AI_OPENAI_MODEL || "gpt-4.1-mini",
    embeddingProvider: process.env.OPENAI_API_KEY && process.env.AI_EMBEDDING_PROVIDER !== "none" ? "openai" : "none",
    embeddingModel: process.env.AI_EMBEDDING_MODEL || "text-embedding-3-small",
  };
}

/** Provider order for a call: primary first, then the other one if configured. */
export function providerChain(): ProviderName[] {
  const c = aiConfig();
  const available: ProviderName[] = [];
  if (c.anthropicKey) available.push("anthropic");
  if (c.openaiKey) available.push("openai");
  return available.sort((a) => (a === c.primary ? -1 : 1));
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
