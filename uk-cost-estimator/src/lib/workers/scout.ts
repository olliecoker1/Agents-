import "server-only";
import { generateStructured } from "../anthropic";
import {
  getDailyUsage,
  MAX_DAILY_TOKENS,
  MAX_PENDING_BACKLOG,
  MAX_SCOUT_TOPICS,
  SCOUT_MIN_INTERVAL_HOURS,
} from "../guardrails";
import { logRun } from "../logs";
import { SCOUT_SYSTEM_PROMPT, scoutUserPrompt } from "../prompts";
import { ScoutResponseSchema, type ScoutTopic } from "../schemas";
import { toSlug } from "../slug";
import { getSupabaseAdmin } from "../supabase";

/** Ask for a few spare candidates so de-duplication can still leave MAX_SCOUT_TOPICS. */
const CANDIDATES_REQUESTED = MAX_SCOUT_TOPICS + 4;

export type ScoutResult =
  | { status: "success"; inserted: string[]; rejected: number; tokensUsed: number }
  | { status: "skipped"; reason: string }
  | { status: "failure"; error: string; tokensUsed: number };

const STOP_WORDS = new Set(["cost", "costs", "price", "prices", "uk", "a", "an", "the", "of", "and", "for", "to", "new", "install", "installation", "replacement", "replace"]);

function titleTokens(title: string): Set<string> {
  return new Set(
    toSlug(title)
      .split("-")
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w)),
  );
}

/** Jaccard similarity on meaningful words: catches "Garage Conversion Cost" vs "Cost of Converting a Garage"-style near-duplicates. */
function isNearDuplicate(candidate: Set<string>, existing: Set<string>[]): boolean {
  if (candidate.size === 0) return true;
  return existing.some((other) => {
    if (other.size === 0) return false;
    let shared = 0;
    for (const word of candidate) if (other.has(word)) shared++;
    const union = candidate.size + other.size - shared;
    return shared / union >= 0.75;
  });
}

function normaliseSlug(topic: ScoutTopic): string {
  const base = toSlug(topic.slug || topic.project_title).replace(/-(19|20)\d{2}(?=-|$)/g, "");
  return base.endsWith("-cost") ? base : `${base}-cost`.slice(0, 80);
}

export async function runScout(now: Date = new Date()): Promise<ScoutResult> {
  const supabase = getSupabaseAdmin();

  // Guardrail 1: at most one successful scout per interval, however often the endpoint is hit.
  const since = new Date(now.getTime() - SCOUT_MIN_INTERVAL_HOURS * 3_600_000).toISOString();
  const recent = await supabase
    .from("system_logs")
    .select("id", { count: "exact", head: true })
    .eq("worker_name", "scout")
    .eq("status", "success")
    .gte("created_at", since);
  if (recent.error) throw new Error(`Scout interval check failed: ${recent.error.message}`);
  if ((recent.count ?? 0) > 0) {
    return { status: "skipped", reason: `A scout run already succeeded in the last ${SCOUT_MIN_INTERVAL_HOURS}h` };
  }

  // Guardrail 2: don't grow the queue while there is still a large backlog.
  const backlog = await supabase
    .from("topic_queue")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (backlog.error) throw new Error(`Backlog check failed: ${backlog.error.message}`);
  if ((backlog.count ?? 0) >= MAX_PENDING_BACKLOG) {
    const reason = `Backlog of ${backlog.count} pending topics (limit ${MAX_PENDING_BACKLOG})`;
    await logRun({ worker: "scout", status: "skipped", error: reason });
    return { status: "skipped", reason };
  }

  // Guardrail 3: shared daily token budget.
  const usage = await getDailyUsage(now);
  if (usage.tokensUsed >= MAX_DAILY_TOKENS) {
    const reason = `Daily token budget reached (${usage.tokensUsed}/${MAX_DAILY_TOKENS})`;
    await logRun({ worker: "scout", status: "skipped", error: reason });
    return { status: "skipped", reason };
  }

  const [queueRows, guideRows] = await Promise.all([
    supabase.from("topic_queue").select("slug, project_title"),
    supabase.from("cost_guides").select("slug, title"),
  ]);
  if (queueRows.error) throw new Error(`Failed to read topic_queue: ${queueRows.error.message}`);
  if (guideRows.error) throw new Error(`Failed to read cost_guides: ${guideRows.error.message}`);

  const existingSlugs = new Set<string>([
    ...(queueRows.data ?? []).map((r) => r.slug as string),
    ...(guideRows.data ?? []).map((r) => r.slug as string),
  ]);
  const existingTitles = [
    ...(queueRows.data ?? []).map((r) => r.project_title as string),
    ...(guideRows.data ?? []).map((r) => r.title as string),
  ];
  const seenTokens = existingTitles.map(titleTokens);

  const result = await generateStructured({
    system: SCOUT_SYSTEM_PROMPT,
    user: scoutUserPrompt([...new Set(existingTitles)].sort(), CANDIDATES_REQUESTED),
    wireSchema: ScoutResponseSchema,
    strictSchema: ScoutResponseSchema,
    maxTokens: 8_000,
    effort: "low",
  });

  if (!result.ok) {
    await logRun({ worker: "scout", status: "failure", tokensUsed: result.tokensUsed, error: result.error });
    return { status: "failure", error: result.error, tokensUsed: result.tokensUsed };
  }

  const accepted: { slug: string; project_title: string; category: string }[] = [];
  let rejected = 0;
  for (const topic of result.data.topics) {
    if (accepted.length >= MAX_SCOUT_TOPICS) break;
    const slug = normaliseSlug(topic);
    const tokens = titleTokens(topic.project_title);
    if (slug.length < 3 || existingSlugs.has(slug) || isNearDuplicate(tokens, seenTokens)) {
      rejected++;
      continue;
    }
    existingSlugs.add(slug);
    seenTokens.push(tokens);
    accepted.push({ slug, project_title: topic.project_title.trim(), category: topic.category });
  }

  let inserted: string[] = [];
  if (accepted.length > 0) {
    const insert = await supabase
      .from("topic_queue")
      .upsert(accepted, { onConflict: "slug", ignoreDuplicates: true })
      .select("slug");
    if (insert.error) {
      const error = `Failed to insert topics: ${insert.error.message}`;
      await logRun({ worker: "scout", status: "failure", tokensUsed: result.tokensUsed, error });
      return { status: "failure", error, tokensUsed: result.tokensUsed };
    }
    inserted = (insert.data ?? []).map((r) => r.slug as string);
  }

  await logRun({
    worker: "scout",
    status: "success",
    tokensUsed: result.tokensUsed,
    error: inserted.length === 0 ? "No new non-duplicate topics were proposed" : undefined,
  });
  return { status: "success", inserted, rejected, tokensUsed: result.tokensUsed };
}
