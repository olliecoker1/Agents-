import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LeadsTable, type LeadWithActivity } from "@/components/dashboard/leads-table";
import { RealtimeRefresh } from "@/components/dashboard/realtime-refresh";
import { StatCard } from "@/components/dashboard/stat-card";
import { appUrl } from "@/lib/env";
import { supabaseServer } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const RECENT_LEADS = 50;

export default async function BusinessDashboard({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  if (!uuidSchema.safeParse(businessId).success) notFound();

  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/dashboard/${businessId}`);

  // RLS returns nothing for businesses this user doesn't own.
  const { data: business, error: businessError } = await supabase
    .from("businesses")
    .select("id, name, cal_booking_url, cal_webhook_secret, twilio_from_number")
    .eq("id", businessId)
    .maybeSingle();
  if (businessError) throw new Error(businessError.message);
  if (!business) notFound();

  const [statsResult, leadsResult] = await Promise.all([
    supabase.rpc("dashboard_stats", { p_business_id: businessId }).single(),
    supabase
      .from("leads")
      .select(
        "*, messages(id, direction, channel, body, delivery_status, created_at), follow_ups(id, step_number, scheduled_for, status)",
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .order("created_at", { referencedTable: "messages", ascending: true })
      .limit(RECENT_LEADS),
  ]);
  if (statsResult.error) throw new Error(statsResult.error.message);
  if (leadsResult.error) throw new Error(leadsResult.error.message);

  const stats = statsResult.data;
  const leads: LeadWithActivity[] = leadsResult.data;
  const base = appUrl();
  const snippet = `<div id="ztq-quote-form"></div>\n<script src="${base}/widget.js" data-business-id="${business.id}" data-target="#ztq-quote-form" async></script>`;

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/dashboard" className="text-sm text-slate-500 hover:underline">
            Dashboard
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight">{business.name}</h1>
        </div>
        <RealtimeRefresh businessId={business.id} />
      </header>

      <section aria-label="Key numbers" className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total leads" value={Number(stats.total_leads)} />
        <StatCard label="Booked calls" value={Number(stats.booked_calls)} hint="Confirmed through Cal.com" />
        <StatCard label="Follow-ups queued" value={Number(stats.follow_ups_queued)} hint="Day 2, 5 and 10 nudges" />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent leads</h2>
        <LeadsTable leads={leads} />
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 rounded-xl bg-white p-5 ring-1 ring-slate-200">
          <h2 className="font-semibold">Website widget</h2>
          <p className="text-sm text-slate-600">
            Paste this where you want the quote form on WordPress (Custom HTML block), Wix (Embed HTML) or any HTML
            page.
          </p>
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
            <code>{snippet}</code>
          </pre>
        </div>
        <div className="space-y-2 rounded-xl bg-white p-5 ring-1 ring-slate-200 text-sm">
          <h2 className="font-semibold">Integrations</h2>
          <dl className="space-y-2">
            <div>
              <dt className="text-slate-500">Booking link</dt>
              <dd className="break-all">{business.cal_booking_url}</dd>
            </div>
            <div>
              <dt className="text-slate-500">SMS sender</dt>
              <dd>{business.twilio_from_number ?? "Shared default number"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Cal.com webhook URL</dt>
              <dd className="break-all font-mono text-xs">{`${base}/api/webhooks/cal/${business.id}`}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Cal.com webhook secret</dt>
              <dd>
                <details>
                  <summary className="cursor-pointer text-slate-700">Show secret</summary>
                  <code className="break-all text-xs">{business.cal_webhook_secret}</code>
                </details>
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
