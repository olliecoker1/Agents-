import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { errorMessage } from "@/lib/http";
import { cancelPendingFollowUps } from "@/lib/outreach";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { normalizeUkPhone } from "@/lib/uk";
import { uuidSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ businessId: string }> };

const BOOKED_EVENTS = new Set(["BOOKING_CREATED", "BOOKING_RESCHEDULED"]);

const calPayloadSchema = z.object({
  triggerEvent: z.string(),
  payload: z
    .object({
      uid: z.string().optional(),
      startTime: z.string().optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
      responses: z.record(z.string(), z.unknown()).optional(),
      attendees: z.array(z.object({ phoneNumber: z.string().nullish() }).loose()).optional(),
    })
    .loose(),
});

function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Pulls every phone-looking value Cal.com may have collected on the booking form. */
function phonesFrom(payload: z.infer<typeof calPayloadSchema>["payload"]): string[] {
  const candidates: unknown[] = (payload.attendees ?? []).map((a) => a.phoneNumber);
  for (const value of Object.values(payload.responses ?? {})) {
    const v = value && typeof value === "object" && "value" in value ? (value as { value: unknown }).value : value;
    if (typeof v === "string") candidates.push(v);
    if (v && typeof v === "object" && "optionValue" in v) candidates.push((v as { optionValue: unknown }).optionValue);
  }
  return [
    ...new Set(
      candidates
        .filter((c): c is string => typeof c === "string")
        .map((c) => normalizeUkPhone(c))
        .filter((c): c is string => c !== null),
    ),
  ];
}

/**
 * Cal.com booking webhook (one per business, signed with that business's
 * cal_webhook_secret). Marks the matching lead as booked and stops nudges.
 */
export async function POST(request: Request, { params }: RouteContext) {
  const { businessId } = await params;
  if (!uuidSchema.safeParse(businessId).success) {
    return NextResponse.json({ ok: false, error: "Unknown business" }, { status: 404 });
  }

  const db = supabaseAdmin();
  const { data: business } = await db
    .from("businesses")
    .select("id, cal_webhook_secret")
    .eq("id", businessId)
    .maybeSingle();
  if (!business) return NextResponse.json({ ok: false, error: "Unknown business" }, { status: 404 });

  const rawBody = await request.text();
  if (!verifySignature(rawBody, request.headers.get("x-cal-signature-256"), business.cal_webhook_secret)) {
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 401 });
  }

  let parsed: z.infer<typeof calPayloadSchema>;
  try {
    parsed = calPayloadSchema.parse(JSON.parse(rawBody));
  } catch {
    return NextResponse.json({ ok: false, error: "Unrecognised payload" }, { status: 400 });
  }

  if (!BOOKED_EVENTS.has(parsed.triggerEvent)) {
    return NextResponse.json({ ok: true, ignored: parsed.triggerEvent });
  }

  try {
    let leadId: string | null = null;

    const metaLeadId = parsed.payload.metadata?.leadId;
    if (typeof metaLeadId === "string" && uuidSchema.safeParse(metaLeadId).success) {
      const { data } = await db
        .from("leads")
        .select("id")
        .eq("id", metaLeadId)
        .eq("business_id", business.id)
        .maybeSingle();
      leadId = data?.id ?? null;
    }

    if (!leadId) {
      const phones = phonesFrom(parsed.payload);
      if (phones.length > 0) {
        const { data } = await db
          .from("leads")
          .select("id")
          .eq("business_id", business.id)
          .in("phone", phones)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        leadId = data?.id ?? null;
      }
    }

    if (!leadId) {
      console.info(`[cal] booking ${parsed.payload.uid ?? "?"} for ${business.id} did not match a lead`);
      return NextResponse.json({ ok: true, matched: false });
    }

    await db.from("leads").update({ status: "booked" }).eq("id", leadId);
    await cancelPendingFollowUps(db, leadId, "lead_booked");
    return NextResponse.json({ ok: true, matched: true, leadId });
  } catch (error) {
    console.error(`[cal] webhook failed: ${errorMessage(error)}`);
    return NextResponse.json({ ok: false, error: "Internal error" }, { status: 500 });
  }
}
