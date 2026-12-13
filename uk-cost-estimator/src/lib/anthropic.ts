import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { getWorkerEnv } from "./env";

/**
 * Claude Haiku 5.5: the current Haiku model (Claude 3.5 Haiku was retired on 2026-02-19
 * and now returns 404). Cheapest current model with structured outputs.
 */
export const GENERATION_MODEL = "claude-haiku-5-5";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (client) return client;
  const env = getWorkerEnv();
  client = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    // Bounded: one SDK retry, 100s per attempt. Worst case fits inside the route's maxDuration.
    maxRetries: 1,
    timeout: 100_000,
  });
  return client;
}

export type GenerationResult<T> =
  | { ok: true; data: T; tokensUsed: number }
  | { ok: false; error: string; tokensUsed: number };

export interface GenerateOptions<Wire extends z.ZodType, Strict extends z.ZodType> {
  /** Stable instructions (cached across calls within a run). */
  system: string;
  /** Per-call request. */
  user: string;
  /** Object schema sent to the API as the structured-output format. */
  wireSchema: Wire;
  /** Full local validation (may include cross-field refinements the API schema cannot express). */
  strictSchema: Strict;
  maxTokens: number;
  effort: "low" | "medium" | "high";
}

function totalTokens(usage: Anthropic.Usage | undefined): number {
  if (!usage) return 0;
  return (
    usage.input_tokens +
    usage.output_tokens +
    (usage.cache_creation_input_tokens ?? 0) +
    (usage.cache_read_input_tokens ?? 0)
  );
}

function describeApiError(error: unknown): string {
  if (error instanceof Anthropic.RateLimitError) return `Anthropic rate limit (429): ${error.message}`;
  if (error instanceof Anthropic.AuthenticationError) return `Anthropic authentication failed (401): check ANTHROPIC_API_KEY`;
  if (error instanceof Anthropic.NotFoundError) return `Anthropic model or endpoint not found (404): ${error.message}`;
  if (error instanceof Anthropic.BadRequestError) return `Anthropic rejected the request (400): ${error.message}`;
  if (error instanceof Anthropic.APIConnectionTimeoutError) return "Anthropic request timed out";
  if (error instanceof Anthropic.APIConnectionError) return `Anthropic connection error: ${error.message}`;
  if (error instanceof Anthropic.APIError) return `Anthropic API error (${error.status ?? "unknown"}): ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}

/**
 * One structured-output request. Never throws: every failure mode (API error, refusal,
 * truncation, invalid JSON, schema violation) comes back as `{ ok: false }` with the
 * tokens that were spent, so callers can log usage and consume a retry.
 */
export async function generateStructured<Wire extends z.ZodType, Strict extends z.ZodType>(
  options: GenerateOptions<Wire, Strict>,
): Promise<GenerationResult<z.infer<Strict>>> {
  let response: Anthropic.Message;
  try {
    response = await getClient().messages.create({
      model: GENERATION_MODEL,
      max_tokens: options.maxTokens,
      system: [{ type: "text", text: options.system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: options.user }],
      output_config: {
        effort: options.effort,
        format: zodOutputFormat(options.wireSchema),
      },
    });
  } catch (error) {
    return { ok: false, error: describeApiError(error), tokensUsed: 0 };
  }

  const tokensUsed = totalTokens(response.usage);

  if (response.stop_reason === "refusal") {
    const category = response.stop_details?.category ?? "unspecified";
    return { ok: false, error: `Model declined the request (refusal, category: ${category})`, tokensUsed };
  }
  if (response.stop_reason === "max_tokens") {
    return { ok: false, error: `Output truncated at max_tokens=${options.maxTokens}`, tokensUsed };
  }

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");
  if (!text.trim()) {
    return { ok: false, error: `Empty response (stop_reason: ${response.stop_reason})`, tokensUsed };
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `Response was not valid JSON: ${(error as Error).message}`, tokensUsed };
  }

  const parsed = options.strictSchema.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 8)
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    return { ok: false, error: `Schema validation failed: ${issues}`, tokensUsed };
  }

  return { ok: true, data: parsed.data, tokensUsed };
}
