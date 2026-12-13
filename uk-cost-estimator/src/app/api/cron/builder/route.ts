import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { rejectUnauthorisedCron } from "@/lib/cron-auth";
import { runBuilder } from "@/lib/workers/builder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily (vercel.json). Builds at most MAX_DAILY_PAGES (3) guides per UTC day, then exits. */
export async function GET(request: Request) {
  const unauthorised = rejectUnauthorisedCron(request);
  if (unauthorised) return unauthorised;

  try {
    const result = await runBuilder();
    if (result.status === "success") {
      const published = result.outcomes.filter((o) => o.status === "published");
      for (const outcome of published) revalidatePath(`/costs/${outcome.slug}`);
      if (published.length > 0) {
        revalidatePath("/");
        revalidatePath("/sitemap.xml");
      }
    }
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[cron/builder]", message);
    return NextResponse.json({ status: "failure", error: message }, { status: 500 });
  }
}
