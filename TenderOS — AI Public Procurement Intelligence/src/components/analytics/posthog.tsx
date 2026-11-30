"use client";

import { useEffect } from "react";
import posthog from "posthog-js";

/** Client analytics. Only initialises when a PostHog key is configured; no autocapture of inputs. */
export function PostHogInit({ userId, orgId }: { userId?: string; orgId?: string }) {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) return;
    if (!posthog.__loaded) {
      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com",
        capture_pageview: true,
        autocapture: { dom_event_allowlist: ["click"], element_allowlist: ["a", "button"] },
        mask_all_text: true,
        persistence: "localStorage+cookie",
      });
    }
    if (userId) posthog.identify(userId);
    if (orgId) posthog.group("organisation", orgId);
  }, [userId, orgId]);
  return null;
}
