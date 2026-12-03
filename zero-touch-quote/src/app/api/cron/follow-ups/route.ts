import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { cronSecret } from "@/lib/env";
import { errorMessage } from "@/lib/http";
import { processDueFollowUps } from "@/lib/follow-up-processor";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorised(request: Request): boolean {
  const secret = cronSecret();
  if (!secret) {
    // Fail closed in production; allow unauthenticated runs in local dev.
    return process.env.NODE_ENV !== "production";
  }
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/**
 * Sends every follow-up that is due (sent_at IS NULL AND scheduled_for <= now()).
 * Vercel Cron calls this with GET; POST is accepted for other schedulers
 * (Supabase pg_cron + pg_net, GitHub Actions, etc.).
 */
async function handle(request: Request) {
  if (!isAuthorised(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorised" }, { status: 401 });
  }

  const limitParam = Number(new URL(request.url).searchParams.get("limit") ?? "50");
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 200) : 50;

  try {
    const summary = await processDueFollowUps(supabaseAdmin(), limit);
    console.info("[cron] follow-ups processed", summary);
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error(`[cron] follow-up run failed: ${errorMessage(error)}`);
    return NextResponse.json({ ok: false, error: "Follow-up run failed" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
