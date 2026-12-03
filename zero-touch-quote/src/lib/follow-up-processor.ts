import "server-only";
import type { AdminClient } from "@/lib/supabase/admin";
import type { Business, FollowUp, Lead, LeadStatus } from "@/lib/database.types";
import { composeFollowUpMessage, composeInitialMessage } from "@/lib/ai";
import { errorMessage } from "@/lib/http";
import { composeContextFor, sendToLeadAndLog } from "@/lib/outreach";
import { isWithinSendWindow, nextSendWindow } from "@/lib/schedule";
import { TWILIO_ERROR_UNSUBSCRIBED } from "@/lib/twilio";
import { isUkMobile } from "@/lib/uk";

const MAX_ATTEMPTS = 3;
const CONCURRENCY = 5;
const HOUR_MS = 60 * 60 * 1000;

/** Leads in these states no longer get automated nudges. */
const STOP_STATUSES: ReadonlySet<LeadStatus> = new Set(["replied", "booked", "lost", "opted_out"]);

export type FollowUpOutcome = "sent" | "skipped" | "deferred" | "retry" | "failed";

export type ProcessSummary = {
  claimed: number;
  results: Record<FollowUpOutcome, number>;
};

type FollowUpUpdate = Partial<Pick<FollowUp, "status" | "sent_at" | "scheduled_for" | "claimed_at" | "last_error" | "attempts">>;

async function updateFollowUp(db: AdminClient, id: string, patch: FollowUpUpdate): Promise<void> {
  const { error } = await db.from("follow_ups").update(patch).eq("id", id);
  if (error) console.error(`[follow-ups] failed to update ${id}`, error);
}

async function loadLead(db: AdminClient, leadId: string): Promise<{ lead: Lead; business: Business } | null> {
  const { data, error } = await db.from("leads").select("*, businesses(*)").eq("id", leadId).maybeSingle();
  if (error) throw new Error(`Failed to load lead ${leadId}: ${error.message}`);
  if (!data?.businesses) return null;
  const { businesses: business, ...lead } = data;
  return { lead, business };
}

async function processOne(db: AdminClient, row: FollowUp, now: Date): Promise<FollowUpOutcome> {
  const loaded = await loadLead(db, row.lead_id);
  if (!loaded) {
    await updateFollowUp(db, row.id, { status: "skipped", last_error: "lead_not_found", claimed_at: null });
    return "skipped";
  }
  const { lead, business } = loaded;

  if (STOP_STATUSES.has(lead.status)) {
    await updateFollowUp(db, row.id, { status: "skipped", last_error: `lead_${lead.status}`, claimed_at: null });
    return "skipped";
  }
  if (!isUkMobile(lead.phone)) {
    await updateFollowUp(db, row.id, { status: "skipped", last_error: "not_a_mobile_number", claimed_at: null });
    return "skipped";
  }

  // Polite hours only. Deferral isn't a failed attempt, so give the attempt back.
  if (!isWithinSendWindow(now)) {
    await updateFollowUp(db, row.id, {
      status: "pending",
      scheduled_for: nextSendWindow(now).toISOString(),
      claimed_at: null,
      attempts: Math.max(0, row.attempts - 1),
    });
    return "deferred";
  }

  const ctx = composeContextFor(business, lead);

  // If the first-contact SMS never went out, send that instead of a "did you
  // see my text?" nudge.
  let body: string;
  if (lead.status === "new") {
    body = (await composeInitialMessage(ctx)).body;
  } else {
    const { data: history, error } = await db
      .from("messages")
      .select("direction, channel, body")
      .eq("lead_id", lead.id)
      .order("created_at", { ascending: true })
      .limit(50);
    if (error) throw new Error(`Failed to load conversation: ${error.message}`);
    body = (await composeFollowUpMessage(ctx, row.step_number, history ?? [])).body;
  }

  const result = await sendToLeadAndLog(db, business, lead, body);

  if (result.ok) {
    await updateFollowUp(db, row.id, {
      status: "sent",
      sent_at: new Date().toISOString(),
      claimed_at: null,
      last_error: null,
    });
    if (lead.status === "new") {
      await db.from("leads").update({ status: "contacted" }).eq("id", lead.id).eq("status", "new");
    }
    return "sent";
  }

  if (result.errorCode === TWILIO_ERROR_UNSUBSCRIBED) {
    // sendToLeadAndLog already marked the lead opted out and cancelled the rest.
    return "skipped";
  }

  if (result.retryable && row.attempts < MAX_ATTEMPTS) {
    await updateFollowUp(db, row.id, {
      status: "pending",
      scheduled_for: nextSendWindow(new Date(now.getTime() + row.attempts * HOUR_MS)).toISOString(),
      claimed_at: null,
      last_error: result.error,
    });
    return "retry";
  }

  await updateFollowUp(db, row.id, { status: "failed", claimed_at: null, last_error: result.error });
  return "failed";
}

/**
 * Only one nudge per lead per run: if a lead has several due steps (e.g. the
 * cron was paused), send the earliest and push the rest back a day.
 */
async function processLeadGroup(db: AdminClient, rows: FollowUp[], now: Date): Promise<FollowUpOutcome[]> {
  const [first, ...later] = [...rows].sort((a, b) => a.step_number - b.step_number);
  if (!first) return [];

  const outcomes: FollowUpOutcome[] = [];
  for (const row of later) {
    await updateFollowUp(db, row.id, {
      status: "pending",
      scheduled_for: nextSendWindow(new Date(now.getTime() + 24 * HOUR_MS)).toISOString(),
      claimed_at: null,
      attempts: Math.max(0, row.attempts - 1),
    });
    outcomes.push("deferred");
  }

  try {
    outcomes.push(await processOne(db, first, now));
  } catch (error) {
    const message = errorMessage(error);
    console.error(`[follow-ups] ${first.id} crashed: ${message}`);
    const exhausted = first.attempts >= MAX_ATTEMPTS;
    await updateFollowUp(db, first.id, {
      status: exhausted ? "failed" : "pending",
      claimed_at: null,
      last_error: message,
      ...(exhausted ? {} : { scheduled_for: nextSendWindow(new Date(now.getTime() + HOUR_MS)).toISOString() }),
    });
    outcomes.push(exhausted ? "failed" : "retry");
  }
  return outcomes;
}

async function runPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const item = items[index++] as T;
      results.push(await worker(item));
    }
  });
  await Promise.all(runners);
  return results;
}

export async function processDueFollowUps(db: AdminClient, limit = 50): Promise<ProcessSummary> {
  const now = new Date();
  const { data: claimed, error } = await db.rpc("claim_due_follow_ups", { p_limit: limit });
  if (error) throw new Error(`Failed to claim follow-ups: ${error.message}`);

  const rows = claimed ?? [];
  const byLead = new Map<string, FollowUp[]>();
  for (const row of rows) {
    const group = byLead.get(row.lead_id) ?? [];
    group.push(row);
    byLead.set(row.lead_id, group);
  }

  const outcomes = (await runPool([...byLead.values()], CONCURRENCY, (group) => processLeadGroup(db, group, now))).flat();

  const results: Record<FollowUpOutcome, number> = { sent: 0, skipped: 0, deferred: 0, retry: 0, failed: 0 };
  for (const outcome of outcomes) results[outcome] += 1;
  return { claimed: rows.length, results };
}
