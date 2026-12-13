import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

/**
 * Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Returns a 401/500 response
 * when the request is not authorised, or null when it may proceed.
 */
export function rejectUnauthorisedCron(request: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 500 });
  }
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  const ok = expected.length === received.length && timingSafeEqual(expected, received);
  return ok ? null : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
