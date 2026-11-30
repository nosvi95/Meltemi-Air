import type { PlanKey } from "@/lib/types";

export interface PlanLimits {
  members: number;
  aiAnalysesPerMonth: number;
  tenderSearchesPerMonth: number;
  documentsPerMonth: number;
  features: {
    advancedMatching: boolean;
    documentIntelligence: boolean;
    compliance: boolean;
    bidWorkspace: boolean;
    advancedAnalytics: boolean;
    customSources: boolean;
    multiEntity: boolean;
  };
}

export interface PlanConfig {
  key: PlanKey;
  name: string;
  tagline: string;
  /** null = price not yet validated; shown as "Pricing in validation". */
  monthlyPriceEur: number | null;
  limits: PlanLimits;
}

/**
 * Plan definitions. Prices are intentionally NOT hard-coded: they are null by
 * default and can be set via PLANS_CONFIG_JSON (e.g. '{"starter":{"monthlyPriceEur":49}}')
 * while willingness-to-pay is being validated with customers.
 */
const BASE: PlanConfig[] = [
  {
    key: "starter", name: "Starter", tagline: "Discover relevant tenders", monthlyPriceEur: null,
    limits: { members: 2, aiAnalysesPerMonth: 10, tenderSearchesPerMonth: 300, documentsPerMonth: 20,
      features: { advancedMatching: false, documentIntelligence: true, compliance: false, bidWorkspace: false, advancedAnalytics: false, customSources: false, multiEntity: false } },
  },
  {
    key: "professional", name: "Professional", tagline: "Analyse, qualify and prepare", monthlyPriceEur: null,
    limits: { members: 5, aiAnalysesPerMonth: 100, tenderSearchesPerMonth: 3000, documentsPerMonth: 200,
      features: { advancedMatching: true, documentIntelligence: true, compliance: true, bidWorkspace: true, advancedAnalytics: false, customSources: false, multiEntity: false } },
  },
  {
    key: "business", name: "Business", tagline: "Collaborate across the bid team", monthlyPriceEur: null,
    limits: { members: 20, aiAnalysesPerMonth: 500, tenderSearchesPerMonth: 20000, documentsPerMonth: 1000,
      features: { advancedMatching: true, documentIntelligence: true, compliance: true, bidWorkspace: true, advancedAnalytics: true, customSources: false, multiEntity: false } },
  },
  {
    key: "enterprise", name: "Enterprise", tagline: "Custom sources, entities and controls", monthlyPriceEur: null,
    limits: { members: 1000, aiAnalysesPerMonth: 100000, tenderSearchesPerMonth: 1000000, documentsPerMonth: 100000,
      features: { advancedMatching: true, documentIntelligence: true, compliance: true, bidWorkspace: true, advancedAnalytics: true, customSources: true, multiEntity: true } },
  },
];

export function plans(): PlanConfig[] {
  let overrides: Partial<Record<PlanKey, Partial<PlanConfig> & { limits?: Partial<PlanLimits> }>> = {};
  try { overrides = process.env.PLANS_CONFIG_JSON ? JSON.parse(process.env.PLANS_CONFIG_JSON) : {}; } catch { /* ignore malformed */ }
  return BASE.map((p) => {
    const o = overrides[p.key];
    if (!o) return p;
    return { ...p, ...o, limits: { ...p.limits, ...(o.limits ?? {}), features: { ...p.limits.features, ...(o.limits?.features ?? {}) } } };
  });
}

export function plan(key: PlanKey): PlanConfig {
  return plans().find((p) => p.key === key)!;
}
