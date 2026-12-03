import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { corsJson, corsPreflight, errorMessage, readJsonBody } from "@/lib/http";
import { leadIntakeSchema, fieldErrors, uuidSchema } from "@/lib/validation";
import { newLeadOwnerAlert, notifyOwner, runInitialOutreach, scheduleFollowUps } from "@/lib/outreach";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** A resubmission from the same phone within this window is treated as a duplicate. */
const DUPLICATE_WINDOW_MS = 15 * 60 * 1000;

type RouteContext = { params: Promise<{ businessId: string }> };

export function OPTIONS() {
  return corsPreflight();
}

/**
 * Public lead intake for the embeddable widget.
 *
 * Responds as soon as the lead and its follow-up schedule are stored; the
 * AI-written first SMS is sent in `after()` so the visitor isn't kept waiting
 * on Claude and Twilio.
 */
export async function POST(request: Request, { params }: RouteContext) {
  const { businessId } = await params;
  if (!uuidSchema.safeParse(businessId).success) {
    return corsJson({ ok: false, error: "Unknown business" }, 404);
  }

  const body = await readJsonBody(request);
  if (!body.ok) return corsJson({ ok: false, error: body.error }, body.status);

  const parsed = leadIntakeSchema.safeParse(body.data);
  if (!parsed.success) {
    return corsJson({ ok: false, error: "Please check the highlighted fields", fields: fieldErrors(parsed.error) }, 422);
  }
  const input = parsed.data;

  // Honeypot tripped: pretend success so bots learn nothing.
  if (input.website) return corsJson({ ok: true }, 201);

  try {
    const db = supabaseAdmin();

    const { data: business, error: businessError } = await db
      .from("businesses")
      .select("*")
      .eq("id", businessId)
      .maybeSingle();
    if (businessError) throw businessError;
    if (!business) return corsJson({ ok: false, error: "Unknown business" }, 404);

    // Double-clicks and refresh-resubmits shouldn't create a second lead or SMS.
    const { data: recent, error: recentError } = await db
      .from("leads")
      .select("id")
      .eq("business_id", business.id)
      .eq("phone", input.phone)
      .gte("created_at", new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString())
      .limit(1)
      .maybeSingle();
    if (recentError) throw recentError;
    if (recent) return corsJson({ ok: true, leadId: recent.id, duplicate: true }, 200);

    const { data: lead, error: insertError } = await db
      .from("leads")
      .insert({
        business_id: business.id,
        full_name: input.fullName,
        phone: input.phone,
        postcode: input.postcode,
        job_description: input.jobDescription,
        status: "new",
      })
      .select("*")
      .single();
    if (insertError) throw insertError;

    // The enquiry itself opens the conversation history.
    const { error: messageError } = await db.from("messages").insert({
      lead_id: lead.id,
      direction: "inbound",
      channel: "web",
      body: lead.job_description,
      delivery_status: "received",
    });
    if (messageError) console.error(`[leads] failed to log enquiry for ${lead.id}`, messageError);

    await scheduleFollowUps(db, lead.id, new Date(lead.created_at));

    after(async () => {
      try {
        await runInitialOutreach(db, lead.id);
      } catch (error) {
        // The day-2 follow-up retries first contact for leads still `new`.
        console.error(`[leads] initial outreach failed for ${lead.id}: ${errorMessage(error)}`);
      }
      await notifyOwner(business, newLeadOwnerAlert(lead));
    });

    return corsJson({ ok: true, leadId: lead.id }, 201);
  } catch (error) {
    console.error(`[leads] intake failed for business ${businessId}: ${errorMessage(error)}`);
    return corsJson({ ok: false, error: "Sorry, something went wrong. Please try again or call us." }, 500);
  }
}
