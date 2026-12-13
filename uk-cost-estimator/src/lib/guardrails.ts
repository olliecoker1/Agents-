import "server-only";
import { getSupabaseAdmin } from "./supabase";

/*
 * Hard safety limits. These are compile-time constants, not env vars, so a
 * misconfigured deployment cannot raise them. Every worker run is a single
 * bounded pass: no loops that wait for new work, no outbound calls to this
 * app's own URLs, and no webhooks, so one cron tick can never trigger another.
 */

/** Maximum guides published per UTC day, across all builder runs (manual curls included). */
export const MAX_DAILY_PAGES = 3;
/** Maximum topics a single builder invocation may claim. */
export const MAX_ITEMS_PER_RUN = 3;
/** Maximum Anthropic tokens (input + output, all workers) per UTC day. */
export const MAX_DAILY_TOKENS = 200_000;
/** Maximum topics inserted by one scout run. */
export const MAX_SCOUT_TOPICS = 10;
/** Minimum hours between successful scout runs (weekly cron = 168h; 144h tolerates drift). */
export const SCOUT_MIN_INTERVAL_HOURS = 144;
/** Scout is skipped while this many topics are already waiting. */
export const MAX_PENDING_BACKLOG = 40;
/** Retries per topic. Mirrors the CHECK constraint on topic_queue.retry_count. */
export const MAX_RETRIES = 2;

export function startOfUtcDay(now: Date = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

export interface DailyUsage {
  pagesPublished: number;
  tokensUsed: number;
}

export async function getDailyUsage(now: Date = new Date()): Promise<DailyUsage> {
  const supabase = getSupabaseAdmin();
  const since = startOfUtcDay(now);

  const [pages, logs] = await Promise.all([
    supabase.from("cost_guides").select("id", { count: "exact", head: true }).gte("published_at", since),
    supabase.from("system_logs").select("tokens_used").gte("created_at", since),
  ]);
  if (pages.error) throw new Error(`Usage check failed (cost_guides): ${pages.error.message}`);
  if (logs.error) throw new Error(`Usage check failed (system_logs): ${logs.error.message}`);

  const tokensUsed = (logs.data ?? []).reduce((sum, row) => sum + Number(row.tokens_used ?? 0), 0);
  return { pagesPublished: pages.count ?? 0, tokensUsed };
}

/** How many topics this builder run may process, given today's usage so far. */
export function builderAllowance(usage: DailyUsage): number {
  if (usage.tokensUsed >= MAX_DAILY_TOKENS) return 0;
  return Math.max(0, Math.min(MAX_ITEMS_PER_RUN, MAX_DAILY_PAGES - usage.pagesPublished));
}
