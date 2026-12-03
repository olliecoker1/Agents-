import "server-only";
import type { AdminClient } from "@/lib/supabase/admin";
import type { Business, Lead } from "@/lib/database.types";
import { composeInitialMessage, type ComposeContext } from "@/lib/ai";
import { notifyOwnerBySms } from "@/lib/env";
import { followUpSchedule } from "@/lib/schedule";
import { clip, toGsm7 } from "@/lib/sms-text";
import { TWILIO_ERROR_UNSUBSCRIBED, sendSms, type SendSmsResult } from "@/lib/twilio";
import { isUkMobile, outwardCode } from "@/lib/uk";

/**
 * Booking link with the lead id attached as Cal.com booking metadata, so the
 * Cal.com webhook can match the booking back to this lead.
 */
export function bookingLinkFor(business: Pick<Business, "cal_booking_url">, leadId: string): string {
  const url = new URL(business.cal_booking_url);
  url.searchParams.set("metadata[leadId]", leadId);
  return url.toString();
}

export function composeContextFor(business: Business, lead: Lead): ComposeContext {
  return {
    businessName: business.name,
    ownerName: business.owner_name,
    bookingUrl: bookingLinkFor(business, lead.id),
    leadFullName: lead.full_name,
    postcode: lead.postcode,
    jobDescription: lead.job_description,
  };
}

/** Sends an SMS to a lead and records it in `messages`, whatever the outcome. */
export async function sendToLeadAndLog(
  db: AdminClient,
  business: Business,
  lead: Lead,
  body: string,
): Promise<SendSmsResult> {
  const result = await sendSms({ to: lead.phone, from: business.twilio_from_number, body });

  const { error } = await db.from("messages").insert({
    lead_id: lead.id,
    direction: "outbound",
    channel: "sms",
    body,
    provider_message_id: result.ok ? result.sid : null,
    delivery_status: result.ok ? result.status : "failed",
  });
  if (error) console.error(`[outreach] failed to log message for lead ${lead.id}`, error);

  if (!result.ok && result.errorCode === TWILIO_ERROR_UNSUBSCRIBED) {
    await markOptedOut(db, lead.id);
  }
  return result;
}

export async function scheduleFollowUps(db: AdminClient, leadId: string, from: Date): Promise<void> {
  const rows = followUpSchedule(from).map(({ stepNumber, scheduledFor }) => ({
    lead_id: leadId,
    step_number: stepNumber,
    scheduled_for: scheduledFor.toISOString(),
    status: "pending" as const,
  }));
  const { error } = await db
    .from("follow_ups")
    .upsert(rows, { onConflict: "lead_id,step_number", ignoreDuplicates: true });
  if (error) throw new Error(`Failed to schedule follow-ups: ${error.message}`);
}

export async function cancelPendingFollowUps(db: AdminClient, leadId: string, reason: string): Promise<void> {
  const { error } = await db
    .from("follow_ups")
    .update({ status: "skipped", last_error: reason, claimed_at: null })
    .eq("lead_id", leadId)
    .is("sent_at", null)
    .in("status", ["pending", "processing"]);
  if (error) console.error(`[outreach] failed to cancel follow-ups for lead ${leadId}`, error);
}

export async function markOptedOut(db: AdminClient, leadId: string): Promise<void> {
  await db.from("leads").update({ status: "opted_out" }).eq("id", leadId);
  await cancelPendingFollowUps(db, leadId, "opted_out");
}

/**
 * First contact for a new lead: AI-written qualifying SMS with the booking
 * link. Idempotent: does nothing unless the lead is still `new`.
 */
export async function runInitialOutreach(db: AdminClient, leadId: string): Promise<void> {
  const { data: lead, error } = await db
    .from("leads")
    .select("*, businesses(*)")
    .eq("id", leadId)
    .single();
  if (error || !lead) throw new Error(`Lead ${leadId} not found: ${error?.message ?? "no row"}`);

  const { businesses: business, ...leadRow } = lead;
  if (!business) throw new Error(`Lead ${leadId} has no business`);
  if (leadRow.status !== "new") return;

  if (!isUkMobile(leadRow.phone)) {
    console.warn(`[outreach] lead ${leadId} gave a non-mobile number; skipping SMS`);
    await cancelPendingFollowUps(db, leadId, "not_a_mobile_number");
    return;
  }

  const composed = await composeInitialMessage(composeContextFor(business, leadRow));
  const result = await sendToLeadAndLog(db, business, leadRow, composed.body);

  if (result.ok) {
    await db.from("leads").update({ status: "contacted" }).eq("id", leadId).eq("status", "new");
  } else {
    // Lead stays `new`; the day-2 follow-up retries the first contact.
    console.error(`[outreach] initial SMS failed for lead ${leadId}: ${result.error}`);
  }
}

/** Optional heads-up text to the tradesperson's own phone. Never throws. */
export async function notifyOwner(business: Business, text: string): Promise<void> {
  if (!notifyOwnerBySms() || !isUkMobile(business.phone)) return;
  try {
    const result = await sendSms({ to: business.phone, from: business.twilio_from_number, body: toGsm7(text) });
    if (!result.ok) console.warn(`[outreach] owner notification failed: ${result.error}`);
  } catch (error) {
    console.warn("[outreach] owner notification failed", error);
  }
}

export function newLeadOwnerAlert(lead: Pick<Lead, "full_name" | "postcode" | "job_description">): string {
  return `New lead: ${clip(lead.full_name, 40)} (${outwardCode(lead.postcode)}) - "${clip(lead.job_description, 120)}". We've texted them your booking link.`;
}
