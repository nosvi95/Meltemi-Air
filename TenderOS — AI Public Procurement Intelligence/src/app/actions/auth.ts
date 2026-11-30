"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { clearSession, setActiveOrg, setSession } from "@/lib/auth/session";
import { getAuth } from "@/lib/auth/context";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { audit } from "@/lib/security/audit";
import { run, type ActionResult } from "@/lib/actions/result";
import { DEMO_EMAIL, DEMO_PASSWORD, ensureSeeded } from "@/lib/seed/seed";
import { track } from "@/lib/analytics/server";

async function ip() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

const SignupSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(10, "Use at least 10 characters").max(200),
  consent: z.literal("on", { message: "You must accept the terms and privacy notice" }),
});

export async function signupAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    enforceRateLimit(`signup:${await ip()}`, 5, 60 * 60_000);
    const input = SignupSchema.parse(Object.fromEntries(fd));
    const d = db();
    if (d.users.some((u) => u.email === input.email)) return { ok: false, error: "An account with this email already exists. Sign in instead." };
    const user = { id: newId(), email: input.email, name: input.name, passwordHash: hashPassword(input.password), createdAt: nowIso() };
    d.users.push(user);
    persist();
    await setSession(user.id);
    audit({ user }, "auth.signup", "user", user.id);
    track(user.id, "signup_completed");
    return { ok: true, redirect: "/onboarding" };
  });
}

const LoginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

export async function loginAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const input = LoginSchema.parse(Object.fromEntries(fd));
    enforceRateLimit(`login:${await ip()}:${input.email}`, 8, 15 * 60_000);
    await ensureSeeded();
    const user = db().users.find((u) => u.email === input.email);
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      audit({}, "auth.login_failed", "user", undefined, { email: input.email });
      return { ok: false, error: "Incorrect email or password." };
    }
    user.lastLoginAt = nowIso();
    persist();
    await setSession(user.id);
    audit({ user }, "auth.login", "user", user.id);
    return { ok: true, redirect: "/app" };
  });
}

export async function demoLoginAction(): Promise<void> {
  if (process.env.TENDEROS_DEMO_LOGIN === "false") throw new Error("Demo login is disabled.");
  await ensureSeeded();
  const user = db().users.find((u) => u.email === DEMO_EMAIL);
  if (!user || !verifyPassword(DEMO_PASSWORD, user.passwordHash)) throw new Error("Demo workspace unavailable.");
  await setSession(user.id);
  redirect("/app");
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}

export async function switchOrgAction(fd: FormData) {
  const auth = await getAuth();
  const orgId = String(fd.get("orgId"));
  if (!auth?.memberships.some((m) => m.orgId === orgId)) throw new Error("Not a member of that organisation.");
  await setActiveOrg(orgId);
  redirect("/app");
}
