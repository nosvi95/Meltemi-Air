import { NextResponse } from "next/server";
import { llmAvailable } from "@/lib/ai/config";

export async function GET() {
  return NextResponse.json({
    ok: true,
    mode: process.env.NEXT_PUBLIC_SUPABASE_URL ? "supabase-configured" : "demo-local-store",
    ai: llmAvailable() ? "provider" : "deterministic",
    time: new Date().toISOString(),
  });
}
