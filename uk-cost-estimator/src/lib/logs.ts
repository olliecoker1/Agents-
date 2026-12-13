import "server-only";
import { getSupabaseAdmin } from "./supabase";

export type WorkerName = "scout" | "builder";
export type LogStatus = "success" | "failure" | "skipped";

export interface LogEntry {
  worker: WorkerName;
  status: LogStatus;
  tokensUsed?: number;
  topicSlug?: string;
  error?: string;
}

/** Writes one audit row. Logging failures are reported to stderr but never crash a worker run. */
export async function logRun(entry: LogEntry): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("system_logs")
    .insert({
      worker_name: entry.worker,
      status: entry.status,
      tokens_used: Math.max(0, Math.round(entry.tokensUsed ?? 0)),
      topic_slug: entry.topicSlug ?? null,
      error_message: entry.error ? entry.error.slice(0, 4000) : null,
    });
  if (error) console.error(`[system_logs] failed to write ${entry.worker} log:`, error.message);
}
