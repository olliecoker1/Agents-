import type { FollowUp, Lead, LeadStatus, Message } from "@/lib/database.types";

export type LeadWithActivity = Lead & {
  messages: Pick<Message, "id" | "direction" | "channel" | "body" | "delivery_status" | "created_at">[];
  follow_ups: Pick<FollowUp, "id" | "step_number" | "scheduled_for" | "status">[];
};

const STATUS_STYLES: Record<LeadStatus, { label: string; icon: string; className: string }> = {
  new: { label: "New", icon: "●", className: "bg-sky-50 text-sky-800 ring-sky-200" },
  contacted: { label: "Contacted", icon: "→", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  replied: { label: "Replied", icon: "↩", className: "bg-amber-50 text-amber-900 ring-amber-200" },
  booked: { label: "Booked", icon: "✓", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  lost: { label: "Lost", icon: "×", className: "bg-slate-50 text-slate-500 ring-slate-200" },
  opted_out: { label: "Opted out", icon: "⊘", className: "bg-red-50 text-red-800 ring-red-200" },
};

const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function StatusBadge({ status }: { status: LeadStatus }) {
  const style = STATUS_STYLES[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${style.className}`}>
      <span aria-hidden>{style.icon}</span>
      {style.label}
    </span>
  );
}

function nextFollowUp(lead: LeadWithActivity): string {
  const pending = lead.follow_ups
    .filter((f) => f.status === "pending" || f.status === "processing")
    .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for))[0];
  return pending ? `#${pending.step_number} · ${dateTime.format(new Date(pending.scheduled_for))}` : "—";
}

function Conversation({ messages }: { messages: LeadWithActivity["messages"] }) {
  if (messages.length === 0) return <p className="text-sm text-slate-500">No messages yet.</p>;
  return (
    <ol className="space-y-2">
      {messages.map((m) => {
        const inbound = m.direction === "inbound";
        return (
          <li key={m.id} className={`flex ${inbound ? "justify-start" : "justify-end"}`}>
            <div
              className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                inbound ? "bg-white ring-1 ring-slate-200" : "bg-slate-900 text-white"
              }`}
            >
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={`mt-1 text-[11px] ${inbound ? "text-slate-500" : "text-slate-300"}`}>
                {inbound ? (m.channel === "web" ? "Website enquiry" : "Customer") : "You (auto)"} ·{" "}
                {dateTime.format(new Date(m.created_at))}
                {!inbound && m.delivery_status !== "sent" ? ` · ${m.delivery_status}` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function LeadsTable({ leads }: { leads: LeadWithActivity[] }) {
  if (leads.length === 0) {
    return (
      <div className="rounded-xl bg-white p-10 text-center text-slate-500 ring-1 ring-slate-200">
        No leads yet. Add the widget to your website and they&apos;ll appear here instantly.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
      <div className="hidden grid-cols-[1.4fr_0.8fr_2fr_0.9fr_1fr_1fr] gap-4 border-b border-slate-200 px-5 py-3 text-xs font-medium uppercase tracking-wide text-slate-500 md:grid">
        <span>Customer</span>
        <span>Postcode</span>
        <span>Job</span>
        <span>Status</span>
        <span>Next follow-up</span>
        <span>Received</span>
      </div>
      <ul className="divide-y divide-slate-200">
        {leads.map((lead) => (
          <li key={lead.id}>
            <details className="group">
              <summary className="grid cursor-pointer list-none gap-1 px-5 py-4 hover:bg-slate-50 md:grid-cols-[1.4fr_0.8fr_2fr_0.9fr_1fr_1fr] md:items-center md:gap-4">
                <span>
                  <span className="block font-medium">{lead.full_name}</span>
                  <a href={`tel:${lead.phone}`} className="text-sm text-slate-500 hover:underline">
                    {lead.phone}
                  </a>
                </span>
                <span className="text-sm">{lead.postcode}</span>
                <span className="line-clamp-2 text-sm text-slate-700">{lead.job_description}</span>
                <span>
                  <StatusBadge status={lead.status} />
                </span>
                <span className="text-sm text-slate-600">{nextFollowUp(lead)}</span>
                <span className="text-sm text-slate-600">{dateTime.format(new Date(lead.created_at))}</span>
              </summary>
              <div className="grid gap-6 bg-slate-50 px-5 py-5 md:grid-cols-[1fr_2fr]">
                <div className="space-y-3 text-sm">
                  <div>
                    <h3 className="font-medium">Qualification summary</h3>
                    <p className="mt-1 text-slate-700">
                      {lead.qualification_summary ?? "Waiting for the customer to reply."}
                    </p>
                  </div>
                  <div>
                    <h3 className="font-medium">Full enquiry</h3>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700">{lead.job_description}</p>
                  </div>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-medium">Conversation</h3>
                  <Conversation messages={lead.messages} />
                </div>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
