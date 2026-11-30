import "server-only";
import type { EventName } from "./events";

/**
 * Server-side capture via PostHog's public /capture endpoint. No-op when
 * NEXT_PUBLIC_POSTHOG_KEY is unset. Never sends document contents or PII
 * beyond opaque ids.
 */
export function track(distinctId: string, event: EventName, properties: Record<string, string | number | boolean | undefined> = {}) {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";
  void fetch(`${host}/capture/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: key, event, distinct_id: distinctId, properties: { ...properties, $lib: "tenderos-server" } }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}
