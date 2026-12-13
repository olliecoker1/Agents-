import "server-only";
import { GENERATION_MODEL, generateStructured } from "../anthropic";
import { builderAllowance, getDailyUsage, MAX_DAILY_PAGES, MAX_DAILY_TOKENS } from "../guardrails";
import { logRun } from "../logs";
import { BUILDER_SYSTEM_PROMPT, builderUserPrompt } from "../prompts";
import { GeneratedGuideSchema, GeneratedGuideWireSchema, type GeneratedGuide } from "../schemas";
import { getSupabaseAdmin } from "../supabase";

interface QueueTopic {
  id: string;
  slug: string;
  project_title: string;
  category: string;
  retry_count: number;
}

export interface TopicOutcome {
  slug: string;
  status: "published" | "retry" | "failed";
  tokensUsed: number;
  error?: string;
}

export type BuilderResult =
  | { status: "success"; outcomes: TopicOutcome[]; tokensUsed: number }
  | { status: "skipped"; reason: string };

function toRow(topic: QueueTopic, guide: GeneratedGuide) {
  return {
    slug: topic.slug,
    title: guide.title,
    meta_description: guide.meta_description,
    category: topic.category,
    base_cost_min: guide.base_cost_min,
    base_cost_max: guide.base_cost_max,
    unit_type: guide.unit_type,
    intro: guide.intro,
    breakdown_json: guide.breakdown,
    regional_multipliers_json: guide.regional_multipliers,
    checklist_json: guide.checklist,
    faqs_json: guide.faqs,
    model: GENERATION_MODEL,
    published_at: new Date().toISOString(),
  };
}

async function markFailed(topic: QueueTopic, error: string, tokensUsed: number): Promise<TopicOutcome> {
  const supabase = getSupabaseAdmin();
  const { data, error: rpcError } = await supabase.rpc("fail_topic", { p_id: topic.id, p_error: error });
  if (rpcError) console.error(`[builder] fail_topic(${topic.slug}) failed:`, rpcError.message);
  const finalStatus = (data as { status?: string } | null)?.status === "failed" ? "failed" : "retry";
  await logRun({ worker: "builder", status: "failure", tokensUsed, topicSlug: topic.slug, error });
  return { slug: topic.slug, status: finalStatus, tokensUsed, error };
}

async function buildOne(topic: QueueTopic, now: Date): Promise<TopicOutcome> {
  const supabase = getSupabaseAdmin();

  const result = await generateStructured({
    system: BUILDER_SYSTEM_PROMPT,
    user: builderUserPrompt(topic, now),
    wireSchema: GeneratedGuideWireSchema,
    strictSchema: GeneratedGuideSchema,
    maxTokens: 16_000,
    effort: "medium",
  });
  if (!result.ok) return markFailed(topic, result.error, result.tokensUsed);

  const insert = await supabase.from("cost_guides").insert(toRow(topic, result.data));
  if (insert.error) {
    return markFailed(topic, `Database insert failed: ${insert.error.message}`, result.tokensUsed);
  }

  const update = await supabase
    .from("topic_queue")
    .update({ status: "published", locked_at: null, last_error: null })
    .eq("id", topic.id);
  if (update.error) console.error(`[builder] could not mark ${topic.slug} published:`, update.error.message);

  await logRun({ worker: "builder", status: "success", tokensUsed: result.tokensUsed, topicSlug: topic.slug });
  return { slug: topic.slug, status: "published", tokensUsed: result.tokensUsed };
}

/**
 * One bounded builder pass: claims at most min(3, remaining daily allowance) topics,
 * generates them concurrently, and returns. It never re-invokes itself.
 */
export async function runBuilder(now: Date = new Date()): Promise<BuilderResult> {
  const usage = await getDailyUsage(now);
  const allowance = builderAllowance(usage);
  if (allowance === 0) {
    const reason =
      usage.tokensUsed >= MAX_DAILY_TOKENS
        ? `Daily token budget reached (${usage.tokensUsed}/${MAX_DAILY_TOKENS})`
        : `Daily page cap reached (${usage.pagesPublished}/${MAX_DAILY_PAGES})`;
    await logRun({ worker: "builder", status: "skipped", error: reason });
    return { status: "skipped", reason };
  }

  const { data, error } = await getSupabaseAdmin().rpc("claim_pending_topics", { p_limit: allowance });
  if (error) throw new Error(`claim_pending_topics failed: ${error.message}`);
  const topics = ((data ?? []) as QueueTopic[]).slice(0, allowance);

  if (topics.length === 0) {
    await logRun({ worker: "builder", status: "skipped", error: "No pending topics" });
    return { status: "skipped", reason: "No pending topics" };
  }

  const settled = await Promise.allSettled(topics.map((topic) => buildOne(topic, now)));
  const outcomes: TopicOutcome[] = [];
  for (const [index, entry] of settled.entries()) {
    if (entry.status === "fulfilled") {
      outcomes.push(entry.value);
    } else {
      const message = entry.reason instanceof Error ? entry.reason.message : String(entry.reason);
      outcomes.push(await markFailed(topics[index], `Unexpected error: ${message}`, 0));
    }
  }

  return {
    status: "success",
    outcomes,
    tokensUsed: outcomes.reduce((sum, o) => sum + o.tokensUsed, 0),
  };
}
