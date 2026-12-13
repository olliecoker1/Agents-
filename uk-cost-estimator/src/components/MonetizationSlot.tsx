import { getMonetizationConfig } from "@/lib/monetization";

/**
 * Reserved CTA slot. Renders nothing while NEXT_PUBLIC_MONETIZATION_MODE is "disabled"
 * (or misconfigured), so pages stay clean until payouts are verified.
 */
export function MonetizationSlot({ projectTitle }: { projectTitle?: string }) {
  const config = getMonetizationConfig();
  if (config.mode === "disabled") return null;

  const isAffiliate = config.mode === "affiliate";
  return (
    <aside
      aria-label={isAffiliate ? "Sponsored" : "Paid resource"}
      className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
          {isAffiliate ? "Sponsored" : "Optional extra"}
        </p>
        <p className="mt-1 font-semibold text-emerald-950">{config.label}</p>
        {projectTitle && (
          <p className="mt-0.5 text-sm text-emerald-800">
            {isAffiliate
              ? `Use this estimate to sense-check quotes for your ${projectTitle.toLowerCase()}.`
              : `Tailored to ${projectTitle.toLowerCase()} projects.`}
          </p>
        )}
      </div>
      <a
        href={config.url}
        target="_blank"
        rel={isAffiliate ? "sponsored nofollow noopener noreferrer" : "noopener noreferrer"}
        className="inline-flex shrink-0 items-center justify-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
      >
        {isAffiliate ? "Get quotes" : "Buy now"}
      </a>
    </aside>
  );
}
