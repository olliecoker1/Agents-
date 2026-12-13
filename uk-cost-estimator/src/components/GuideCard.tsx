import Link from "next/link";
import { formatUnitRange } from "@/lib/pricing";
import type { GuideSummary } from "@/lib/schemas";

export function GuideCard({ guide }: { guide: GuideSummary }) {
  return (
    <Link
      href={`/costs/${guide.slug}`}
      className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 transition hover:border-emerald-400 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
    >
      <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{guide.category}</span>
      <span className="mt-1 font-semibold text-slate-900 group-hover:text-emerald-700">{guide.title}</span>
      <span className="mt-auto pt-3 text-sm tabular-nums text-slate-600">
        {formatUnitRange(guide.base_cost_min, guide.base_cost_max, guide.unit_type)}
        <span className="text-slate-400"> + VAT</span>
      </span>
    </Link>
  );
}
