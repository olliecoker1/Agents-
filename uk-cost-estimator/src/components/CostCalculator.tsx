"use client";

import { useId, useMemo, useState } from "react";
import { BreakdownTable } from "@/components/BreakdownTable";
import {
  clampQuantity,
  estimate,
  formatGBP,
  formatRange,
  MATERIAL_TIERS,
  TIER_LABELS,
  UK_AVERAGE,
  type MaterialTier,
} from "@/lib/pricing";
import type { Breakdown, RegionalMultiplier } from "@/lib/schemas";

export interface CostCalculatorProps {
  projectTitle: string;
  unitType: string;
  baseCostMin: number;
  baseCostMax: number;
  breakdown: Breakdown;
  regionalMultipliers: RegionalMultiplier[];
}

const TIER_HINTS: Record<MaterialTier, string> = {
  budget: "Entry-level materials and finishes",
  standard: "Mid-range, the most common choice",
  premium: "High-end materials and finishes",
};

export function CostCalculator(props: CostCalculatorProps) {
  const { breakdown } = props;
  const ids = { qty: useId(), region: useId() };
  const fixedQuantity = breakdown.quantity.min === breakdown.quantity.max;

  const [quantity, setQuantity] = useState<number>(breakdown.quantity.default);
  const [quantityText, setQuantityText] = useState<string>(String(breakdown.quantity.default));
  const [tier, setTier] = useState<MaterialTier>("standard");
  const [region, setRegion] = useState<string>(UK_AVERAGE);

  const regions = useMemo(
    () => [...props.regionalMultipliers].sort((a, b) => b.multiplier - a.multiplier),
    [props.regionalMultipliers],
  );

  const result = useMemo(
    () =>
      estimate(
        {
          base_cost_min: props.baseCostMin,
          base_cost_max: props.baseCostMax,
          breakdown,
          regional_multipliers: props.regionalMultipliers,
        },
        { quantity, tier, region },
      ),
    [props.baseCostMin, props.baseCostMax, breakdown, props.regionalMultipliers, quantity, tier, region],
  );

  function updateQuantity(value: number) {
    const next = clampQuantity(value, breakdown);
    setQuantity(next);
    setQuantityText(String(next));
  }

  const regionPct = Math.round((result.regionMultiplier - 1) * 100);
  const unitWord = props.unitType.replace(/^per\s+/, "");

  return (
    <section aria-labelledby="calculator-heading" className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
        <h2 id="calculator-heading" className="text-lg font-semibold text-slate-900">
          Instant cost calculator
        </h2>
        <p className="mt-1 text-sm text-slate-500">Adjust the options to see a live estimate for your project.</p>
      </div>

      <div className="grid gap-6 px-5 py-5 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
        <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
          {!fixedQuantity && (
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={ids.qty} className="text-sm font-medium text-slate-800">
                  {breakdown.quantity.label}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  aria-label={`${breakdown.quantity.label} (exact value)`}
                  className="w-24 rounded-md border border-slate-300 px-2 py-1 text-right text-sm tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  min={breakdown.quantity.min}
                  max={breakdown.quantity.max}
                  step={breakdown.quantity.step}
                  value={quantityText}
                  onChange={(e) => {
                    setQuantityText(e.target.value);
                    const parsed = Number(e.target.value);
                    if (e.target.value !== "" && Number.isFinite(parsed)) setQuantity(clampQuantity(parsed, breakdown));
                  }}
                  onBlur={() => updateQuantity(Number(quantityText))}
                />
              </div>
              <input
                id={ids.qty}
                type="range"
                className="mt-3 w-full accent-emerald-600"
                min={breakdown.quantity.min}
                max={breakdown.quantity.max}
                step={breakdown.quantity.step}
                value={quantity}
                onChange={(e) => updateQuantity(Number(e.target.value))}
              />
              <div className="mt-1 flex justify-between text-xs text-slate-400">
                <span>{breakdown.quantity.min}</span>
                <span>{breakdown.quantity.max}</span>
              </div>
            </div>
          )}

          <fieldset>
            <legend className="text-sm font-medium text-slate-800">Material tier</legend>
            <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup">
              {MATERIAL_TIERS.map((t) => {
                const active = t === tier;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTier(t)}
                    className={`rounded-lg border px-3 py-2 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                      active
                        ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                        : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    <span className="block font-medium">{TIER_LABELS[t]}</span>
                    <span className="mt-0.5 hidden text-xs text-slate-500 sm:block">{TIER_HINTS[t]}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor={ids.region} className="text-sm font-medium text-slate-800">
              Your region
            </label>
            <select
              id={ids.region}
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <option value={UK_AVERAGE}>UK average</option>
              {regions.map((r) => (
                <option key={r.region} value={r.region}>
                  {r.region} ({r.multiplier >= 1 ? "+" : "−"}
                  {Math.abs(Math.round((r.multiplier - 1) * 100))}%)
                </option>
              ))}
            </select>
          </div>
        </form>

        <div className="rounded-xl bg-slate-900 p-5 text-white" aria-live="polite">
          <p className="text-sm text-slate-300">Estimated total including VAT</p>
          <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight sm:text-4xl">{formatRange(result.total)}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-slate-400">Ex VAT</dt>
              <dd className="tabular-nums">{formatRange(result.subtotal)}</dd>
            </div>
            <div>
              <dt className="text-slate-400">VAT ({result.vatRatePercent}%)</dt>
              <dd className="tabular-nums">{formatRange(result.vat)}</dd>
            </div>
            {!fixedQuantity && (
              <div>
                <dt className="text-slate-400">Per {unitWord} (inc VAT)</dt>
                <dd className="tabular-nums">
                  {formatGBP(result.total.min / quantity)} – {formatGBP(result.total.max / quantity)}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-slate-400">Regional adjustment</dt>
              <dd className="tabular-nums">{regionPct === 0 ? "None" : `${regionPct > 0 ? "+" : "−"}${Math.abs(regionPct)}%`}</dd>
            </div>
          </dl>
          {result.minimumChargeApplied && (
            <p className="mt-4 rounded-md bg-white/10 px-3 py-2 text-xs text-slate-200">
              Small job: most tradespeople charge a minimum of about {formatGBP(breakdown.minimum_charge_gbp * result.regionMultiplier)} + VAT,
              so the low end has been raised to that.
            </p>
          )}
          <p className="mt-4 text-xs text-slate-400">Typical time on site: {breakdown.typical_duration}</p>
        </div>
      </div>

      <div className="px-5 pb-6 sm:px-6">
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Itemised cost breakdown</h2>
        <BreakdownTable estimate={result} caption={`Itemised cost breakdown for ${props.projectTitle}`} />
      </div>
    </section>
  );
}
