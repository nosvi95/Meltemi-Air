import { ZodError } from "zod";
import { PermissionError } from "@/lib/auth/context";
import { LimitError } from "@/lib/billing/usage";
import { RateLimitError } from "@/lib/security/rate-limit";
import { NotFoundError } from "@/lib/services/scope";

export type ActionResult = { ok: boolean; error?: string; message?: string; redirect?: string; data?: unknown };

/** Normalises errors from services into user-facing messages; never leaks stack traces. */
export async function run(fn: () => Promise<ActionResult | void> | ActionResult | void): Promise<ActionResult> {
  try {
    return (await fn()) ?? { ok: true };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") };
    if (e instanceof PermissionError || e instanceof LimitError || e instanceof RateLimitError || e instanceof NotFoundError) return { ok: false, error: e.message };
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    if (e instanceof Error) {
      console.error("[action]", e);
      return { ok: false, error: e.message.length < 300 ? e.message : "Something went wrong. Please try again." };
    }
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
