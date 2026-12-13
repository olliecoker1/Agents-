import type { Breakdown, BreakdownComponent, RegionalMultiplier } from "./schemas";

export const MATERIAL_TIERS = ["budget", "standard", "premium"] as const;
export type MaterialTier = (typeof MATERIAL_TIERS)[number];

export const TIER_LABELS: Record<MaterialTier, string> = {
  budget: "Budget",
  standard: "Standard",
  premium: "Premium",
};

export const COMPONENT_LABELS: Record<BreakdownComponent, string> = {
  materials: "Materials",
  labour: "Labour",
  waste_disposal: "Waste disposal",
  other: "Other",
};

export const UK_AVERAGE = "UK average" as const;

export interface PricingInput {
  base_cost_min: number;
  base_cost_max: number;
  breakdown: Breakdown;
  regional_multipliers: RegionalMultiplier[];
}

export interface EstimateOptions {
  quantity: number;
  tier: MaterialTier;
  /** A region from the guide's multipliers, or "UK average". */
  region: string;
}

export interface Range {
  min: number;
  max: number;
}

export interface EstimateLine extends Range {
  component: BreakdownComponent;
  label: string;
  description: string;
}

export interface Estimate {
  lines: EstimateLine[];
  subtotal: Range;
  vat: Range;
  total: Range;
  vatRatePercent: number;
  regionMultiplier: number;
  tierMultiplier: number;
  minimumChargeApplied: boolean;
}

export function regionMultiplier(regions: RegionalMultiplier[], region: string): number {
  if (region === UK_AVERAGE) return 1;
  return regions.find((r) => r.region === region)?.multiplier ?? 1;
}

export function clampQuantity(quantity: number, breakdown: Breakdown): number {
  const { min, max } = breakdown.quantity;
  if (!Number.isFinite(quantity)) return breakdown.quantity.default;
  return Math.min(max, Math.max(min, quantity));
}

/** Pure, deterministic estimate used by both the server-rendered table and the live calculator. */
export function estimate(input: PricingInput, options: EstimateOptions): Estimate {
  const { breakdown } = input;
  const quantity = clampQuantity(options.quantity, breakdown);
  const tierMultiplier = breakdown.tier_multipliers[options.tier];
  const regionMult = regionMultiplier(input.regional_multipliers, options.region);
  const factor = quantity * tierMultiplier * regionMult;

  const minimum = breakdown.minimum_charge_gbp * regionMult;
  let subMin = input.base_cost_min * factor;
  let subMax = input.base_cost_max * factor;
  const minimumChargeApplied = subMin < minimum;
  if (minimumChargeApplied) {
    subMin = minimum;
    subMax = Math.max(subMax, minimum);
  }

  const shareTotal = breakdown.items.reduce((sum, item) => sum + item.share_percent, 0) || 100;
  const lines: EstimateLine[] = breakdown.items.map((item) => {
    const share = item.share_percent / shareTotal;
    return {
      component: item.component,
      label: item.label,
      description: item.description,
      min: roundMoney(subMin * share),
      max: roundMoney(subMax * share),
    };
  });

  const subtotal = { min: roundMoney(subMin), max: roundMoney(subMax) };
  const rate = breakdown.vat_rate_percent / 100;
  const vat = { min: roundMoney(subMin * rate), max: roundMoney(subMax * rate) };
  const total = { min: subtotal.min + vat.min, max: subtotal.max + vat.max };

  return {
    lines,
    subtotal,
    vat,
    total,
    vatRatePercent: breakdown.vat_rate_percent,
    regionMultiplier: regionMult,
    tierMultiplier,
    minimumChargeApplied,
  };
}

/** Round to a sensible precision: £1 under £100, £5 under £1,000, otherwise £10. */
export function roundMoney(value: number): number {
  if (value < 100) return Math.round(value);
  if (value < 1000) return Math.round(value / 5) * 5;
  return Math.round(value / 10) * 10;
}

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

export function formatGBP(value: number): string {
  return gbp.format(value);
}

export function formatRange(range: Range): string {
  return range.min === range.max ? formatGBP(range.min) : `${formatGBP(range.min)} – ${formatGBP(range.max)}`;
}

/** Headline "from £X to £Y per unit" string for directory cards. */
export function formatUnitRange(min: number, max: number, unitType: string): string {
  const unit = unitType === "per job" ? "" : ` ${unitType}`;
  return `${formatGBP(min)} – ${formatGBP(max)}${unit}`;
}
