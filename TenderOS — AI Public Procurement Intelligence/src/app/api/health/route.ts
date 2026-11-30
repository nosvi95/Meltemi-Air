import { NextResponse } from "next/server";
import { llmAvailable, providerChain } from "@/lib/ai/config";

export async function GET() {
  return NextResponse.json({
    ok: true,
    mode: process.env.NEXT_PUBLIC_SUPABASE_URL ? "supabase-configured" : "demo-local-store",
    ai: llmAvailable() ? providerChain()[0] : "deterministic",
    time: new Date().toISOString(),
  });
}
