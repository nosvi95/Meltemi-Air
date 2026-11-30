import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { db } from "@/lib/db/store";
import { generateReminders } from "@/lib/services/workflow";
import { applyRetention } from "@/lib/services/org";

/**
 * Background job: deadline / expiry reminders and retention enforcement for all
 * organisations. Schedule with Vercel Cron (see vercel.json) and protect with CRON_SECRET.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || auth.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(auth), Buffer.from(expected))) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  let orgs = 0, removed = 0;
  for (const o of db().organisations) {
    generateReminders(o.id);
    removed += applyRetention(o.id);
    orgs++;
  }
  return NextResponse.json({ ok: true, orgs, retentionRemoved: removed });
}
