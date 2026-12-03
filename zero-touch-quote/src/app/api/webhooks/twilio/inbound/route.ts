import { after } from "next/server";
import { summariseQualification } from "@/lib/ai";
import type { Business, Lead } from "@/lib/database.types";
import { appUrl, twilioConfig } from "@/lib/env";
import { errorMessage } from "@/lib/http";
import { cancelPendingFollowUps, composeContextFor, markOptedOut, notifyOwner } from "@/lib/outreach";
import { clip } from "@/lib/sms-text";
import { supabaseAdmin, type AdminClient } from "@/lib/supabase/admin";
import { isValidTwilioSignature } from "@/lib/twilio";
import { outwardCode } from "@/lib/uk";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const OPT_OUT_KEYWORDS = new Set(["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT", "OPTOUT"]);
const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';

function twiml(status = 200) {
  return new Response(EMPTY_TWIML, { status, headers: { "Content-Type": "text/xml" } });
}

/** Finds the most recent lead for this sender, preferring the tenant that owns the number texted. */
async function findLead(db: AdminClient, from: string, to: string): Promise<{ lead: Lead; business: Business } | null> {
  const { data: owner } = await db.from("businesses").select("id").eq("twilio_from_number", to).maybeSingle();

  let query = db.from("leads").select("*, businesses(*)").eq("phone", from);
  // Shared sender (TWILIO_DEFAULT_FROM / Messaging Service): match on phone across tenants.
  if (owner) query = query.eq("business_id", owner.id);

  const { data, error } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`Lead lookup failed: ${error.message}`);
  if (!data?.businesses) return null;
  const { businesses: business, ...lead } = data;
  return { lead, business };
}

/**
 * Twilio "A message comes in" webhook. Logs the reply, stops automated
 * nudges, handles STOP, refreshes the AI qualification summary and pings the
 * tradesperson.
 */
export async function POST(request: Request) {
  const config = twilioConfig();
  if (!config) return twiml(503);

  const form = await request.formData();
  const params: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") params[key] = value;
  }

  const url = `${appUrl()}${new URL(request.url).pathname}`;
  if (!isValidTwilioSignature(url, params, request.headers.get("x-twilio-signature"), config.authToken)) {
    console.warn("[twilio:inbound] invalid signature");
    return twiml(403);
  }

  const from = params.From ?? "";
  const to = params.To ?? "";
  const body = (params.Body ?? "").trim();
  const sid = params.MessageSid ?? null;
  const channel = from.startsWith("whatsapp:") ? "whatsapp" : "sms";
  const fromNumber = from.replace(/^whatsapp:/, "");
  const toNumber = to.replace(/^whatsapp:/, "");

  try {
    const db = supabaseAdmin();
    const match = await findLead(db, fromNumber, toNumber);
    if (!match) {
      console.info(`[twilio:inbound] no lead for ${fromNumber}; ignoring`);
      return twiml();
    }
    const { lead, business } = match;

    const { error: insertError } = await db.from("messages").insert({
      lead_id: lead.id,
      direction: "inbound",
      channel,
      body: body || "(empty message)",
      provider_message_id: sid,
      delivery_status: "received",
    });
    // Unique violation = Twilio retried a webhook we already processed.
    if (insertError?.code === "23505") return twiml();
    if (insertError) throw new Error(insertError.message);

    if (OPT_OUT_KEYWORDS.has(body.toUpperCase())) {
      await markOptedOut(db, lead.id);
      return twiml();
    }

    if (lead.status === "new" || lead.status === "contacted") {
      await db.from("leads").update({ status: "replied" }).eq("id", lead.id).in("status", ["new", "contacted"]);
    }
    // A human conversation has started: no more automated nudges.
    await cancelPendingFollowUps(db, lead.id, "lead_replied");

    after(async () => {
      try {
        const { data: history } = await db
          .from("messages")
          .select("direction, channel, body")
          .eq("lead_id", lead.id)
          .order("created_at", { ascending: true })
          .limit(50);
        const summary = await summariseQualification(composeContextFor(business, lead), history ?? []);
        if (summary) await db.from("leads").update({ qualification_summary: summary }).eq("id", lead.id);
      } catch (error) {
        console.error(`[twilio:inbound] summary failed for ${lead.id}: ${errorMessage(error)}`);
      }
      await notifyOwner(
        business,
        `Reply from ${clip(lead.full_name, 30)} (${outwardCode(lead.postcode)}, ${lead.phone}): "${clip(body, 160)}"`,
      );
    });

    return twiml();
  } catch (error) {
    console.error(`[twilio:inbound] failed: ${errorMessage(error)}`);
    // 500 makes Twilio retry; the unique provider_message_id keeps that idempotent.
    return twiml(500);
  }
}
