import { NextResponse } from "next/server";
import { rejectUnauthorisedCron } from "@/lib/cron-auth";
import { runScout } from "@/lib/workers/scout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Weekly (vercel.json). Proposes up to 10 new non-duplicate topics and queues them as 'pending'. */
export async function GET(request: Request) {
  const unauthorised = rejectUnauthorisedCron(request);
  if (unauthorised) return unauthorised;

  try {
    const result = await runScout();
    const status = result.status === "failure" ? 502 : 200;
    return NextResponse.json(result, { status });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[cron/scout]", message);
    return NextResponse.json({ status: "failure", error: message }, { status: 500 });
  }
}
