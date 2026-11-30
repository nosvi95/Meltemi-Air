import "server-only";
import { db, persist } from "@/lib/db/store";
import type { UsageCounter } from "@/lib/types";
import { plan, type PlanLimits } from "./plans";

export class LimitError extends Error {}

const LIMIT_KEY: Record<UsageCounter["metric"], keyof PlanLimits> = {
  ai_analyses: "aiAnalysesPerMonth",
  tender_searches: "tenderSearchesPerMonth",
  documents_uploaded: "documentsPerMonth",
};

const period = () => new Date().toISOString().slice(0, 7);

export function subscriptionFor(orgId: string) {
  return db().subscriptions.find((s) => s.orgId === orgId);
}

export function usage(orgId: string, metric: UsageCounter["metric"]) {
  return db().usage.find((u) => u.orgId === orgId && u.metric === metric && u.period === period())?.count ?? 0;
}

export function limitFor(orgId: string, metric: UsageCounter["metric"]) {
  const sub = subscriptionFor(orgId);
  return plan(sub?.plan ?? "starter").limits[LIMIT_KEY[metric]] as number;
}

/** Checks and increments a metered counter. Throws LimitError when the plan limit is reached. */
export function consume(orgId: string, metric: UsageCounter["metric"], n = 1) {
  const limit = limitFor(orgId, metric);
  const d = db();
  let row = d.usage.find((u) => u.orgId === orgId && u.metric === metric && u.period === period());
  if (!row) { row = { orgId, metric, period: period(), count: 0 }; d.usage.push(row); }
  if (row.count + n > limit) {
    throw new LimitError(`Your plan's monthly limit for ${metric.replace("_", " ")} (${limit}) has been reached. Upgrade in Settings → Subscription.`);
  }
  row.count += n;
  persist();
}

export function hasFeature(orgId: string, feature: keyof PlanLimits["features"]) {
  const sub = subscriptionFor(orgId);
  return plan(sub?.plan ?? "starter").limits.features[feature];
}

export function requireFeature(orgId: string, feature: keyof PlanLimits["features"]) {
  if (!hasFeature(orgId, feature)) throw new LimitError(`This feature is not included in your current plan. Upgrade in Settings → Subscription.`);
}
