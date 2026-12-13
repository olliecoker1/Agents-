import { COMPONENT_LABELS, formatRange, type Estimate } from "@/lib/pricing";

const COMPONENT_STYLES: Record<string, string> = {
  materials: "bg-sky-50 text-sky-800 ring-sky-200",
  labour: "bg-amber-50 text-amber-800 ring-amber-200",
  waste_disposal: "bg-stone-100 text-stone-700 ring-stone-300",
  other: "bg-violet-50 text-violet-800 ring-violet-200",
};

export function BreakdownTable({ estimate, caption }: { estimate: Estimate; caption: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[520px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">Item</th>
            <th scope="col" className="px-4 py-3 font-semibold">Type</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Estimated cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {estimate.lines.map((line, index) => (
            <tr key={`${line.component}-${index}`} className="align-top">
              <td className="px-4 py-3">
                <div className="font-medium text-slate-900">{line.label}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-slate-500">{line.description}</div>
              </td>
              <td className="px-4 py-3">
                <span
                  className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${COMPONENT_STYLES[line.component]}`}
                >
                  {COMPONENT_LABELS[line.component]}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-900">{formatRange(line)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-slate-200 text-sm">
          <tr>
            <th scope="row" colSpan={2} className="px-4 pt-3 text-left font-medium text-slate-600">
              Subtotal (ex VAT)
            </th>
            <td className="whitespace-nowrap px-4 pt-3 text-right tabular-nums text-slate-900">{formatRange(estimate.subtotal)}</td>
          </tr>
          <tr>
            <th scope="row" colSpan={2} className="px-4 py-1 text-left font-medium text-slate-600">
              VAT ({estimate.vatRatePercent}%)
            </th>
            <td className="whitespace-nowrap px-4 py-1 text-right tabular-nums text-slate-900">{formatRange(estimate.vat)}</td>
          </tr>
          <tr className="bg-emerald-50">
            <th scope="row" colSpan={2} className="px-4 py-3 text-left font-semibold text-emerald-900">
              Total including VAT
            </th>
            <td className="whitespace-nowrap px-4 py-3 text-right text-base font-semibold tabular-nums text-emerald-900">
              {formatRange(estimate.total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
