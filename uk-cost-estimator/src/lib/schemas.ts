import { z } from "zod";
import { CATEGORIES, UK_REGIONS, UNIT_TYPES } from "./categories";
import { SLUG_PATTERN } from "./slug";

/*
 * Pricing conventions (shared by the AI prompt, validation and the calculator):
 *  - base_cost_min / base_cost_max are GBP per `unit_type`, EXCLUDING VAT,
 *    at the Standard material tier and the UK-average regional multiplier (1.00).
 *  - Breakdown items split that ex-VAT subtotal by percentage; VAT is added on top.
 */

const MAX_PROJECT_TOTAL_GBP = 1_500_000;

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

// ---------------------------------------------------------------------------
// Guide components
// ---------------------------------------------------------------------------

export const BreakdownComponentSchema = z.enum(["materials", "labour", "waste_disposal", "other"]);
export type BreakdownComponent = z.infer<typeof BreakdownComponentSchema>;

export const BreakdownItemSchema = z.object({
  component: BreakdownComponentSchema.describe(
    "Cost bucket. Every guide needs at least one materials, one labour and one waste_disposal item.",
  ),
  label: trimmed(3, 60).describe("Short line-item label, e.g. 'Plasterboard and skim'"),
  description: trimmed(10, 200).describe("One sentence explaining what this line covers"),
  share_percent: z
    .number()
    .min(1)
    .max(85)
    .describe("Share of the ex-VAT subtotal, as a percentage. All items must sum to 100."),
});
export type BreakdownItem = z.infer<typeof BreakdownItemSchema>;

export const TierMultipliersSchema = z.object({
  budget: z.number().min(0.5).max(0.95).describe("Multiplier vs Standard for budget materials, e.g. 0.75"),
  standard: z.literal(1).describe("Always exactly 1"),
  premium: z.number().min(1.1).max(3).describe("Multiplier vs Standard for premium materials, e.g. 1.6"),
});
export type TierMultipliers = z.infer<typeof TierMultipliersSchema>;

export const QuantityConfigSchema = z.object({
  label: trimmed(3, 50).describe("Slider label, e.g. 'Floor area (m²)' or 'Fence length (m)'"),
  min: z.number().min(1).describe("Smallest realistic project size in the unit"),
  max: z.number().min(1).max(5000).describe("Largest realistic domestic project size in the unit"),
  default: z.number().min(1).describe("Typical UK project size in the unit"),
  step: z.number().min(0.5).max(50).describe("Slider increment"),
});
export type QuantityConfig = z.infer<typeof QuantityConfigSchema>;

export const BreakdownSchema = z.object({
  items: z.array(BreakdownItemSchema).min(3).max(8),
  tier_multipliers: TierMultipliersSchema,
  quantity: QuantityConfigSchema,
  minimum_charge_gbp: z
    .number()
    .min(0)
    .max(25_000)
    .describe("Minimum ex-VAT charge a tradesperson would accept for this job (0 if none)"),
  vat_rate_percent: z
    .literal([0, 5, 20])
    .describe("UK VAT rate normally applied: 20 standard, 5 reduced, 0 zero-rated"),
  typical_duration: trimmed(3, 60).describe("Typical time on site, e.g. '2-3 days'"),
});
export type Breakdown = z.infer<typeof BreakdownSchema>;

export const RegionalMultiplierSchema = z.object({
  region: z.enum(UK_REGIONS),
  multiplier: z.number().min(0.75).max(1.5).describe("Price multiplier vs the UK average (1.00)"),
});
export type RegionalMultiplier = z.infer<typeof RegionalMultiplierSchema>;

export const RegionalMultipliersSchema = z
  .array(RegionalMultiplierSchema)
  .length(UK_REGIONS.length)
  .describe("Exactly one entry for every UK region listed in the enum");

export const PriceFactorSchema = z.object({
  factor: trimmed(3, 80),
  detail: trimmed(15, 300),
});

export const ChecklistSchema = z.object({
  price_factors: z.array(PriceFactorSchema).min(4).max(10),
  questions_to_ask: z.array(trimmed(10, 200)).min(4).max(10),
});
export type Checklist = z.infer<typeof ChecklistSchema>;

export const FaqSchema = z.object({
  question: trimmed(10, 160),
  answer: trimmed(30, 900),
});
export const FaqsSchema = z.array(FaqSchema).min(3).max(8);
export type Faq = z.infer<typeof FaqSchema>;

// ---------------------------------------------------------------------------
// The exact JSON object Claude must return for one cost guide.
// The object shape is sent as the structured-output JSON schema; the
// superRefine checks run locally, so a guide that fails them never publishes.
// ---------------------------------------------------------------------------

const GeneratedGuideShape = z.object({
  title: trimmed(15, 90).describe("H1/page title, e.g. 'Loft Conversion Cost UK (2027 Prices)'"),
  meta_description: trimmed(70, 160).describe("SEO meta description, 70-160 characters"),
  intro: trimmed(150, 900).describe("2-3 sentence plain-English summary of the typical UK cost"),
  unit_type: z.enum(UNIT_TYPES),
  base_cost_min: z.number().min(5).max(150_000).describe("Low-end GBP per unit, ex VAT, Standard tier, UK average"),
  base_cost_max: z.number().min(5).max(250_000).describe("High-end GBP per unit, ex VAT, Standard tier, UK average"),
  breakdown: BreakdownSchema,
  regional_multipliers: RegionalMultipliersSchema,
  checklist: ChecklistSchema,
  faqs: FaqsSchema,
});

export const GeneratedGuideSchema = GeneratedGuideShape.superRefine((g, ctx) => {
  if (g.base_cost_max <= g.base_cost_min) {
    ctx.addIssue({ code: "custom", path: ["base_cost_max"], message: "base_cost_max must exceed base_cost_min" });
  }
  if (g.base_cost_max > g.base_cost_min * 4) {
    ctx.addIssue({
      code: "custom",
      path: ["base_cost_max"],
      message: "Range too wide: base_cost_max must be at most 4x base_cost_min",
    });
  }

  const shareTotal = g.breakdown.items.reduce((sum, item) => sum + item.share_percent, 0);
  if (Math.abs(shareTotal - 100) > 0.5) {
    ctx.addIssue({
      code: "custom",
      path: ["breakdown", "items"],
      message: `Breakdown shares must sum to 100 (got ${shareTotal})`,
    });
  }
  for (const required of ["materials", "labour", "waste_disposal"] as const) {
    if (!g.breakdown.items.some((item) => item.component === required)) {
      ctx.addIssue({
        code: "custom",
        path: ["breakdown", "items"],
        message: `Breakdown must include a '${required}' item`,
      });
    }
  }

  const q = g.breakdown.quantity;
  if (g.unit_type === "per job") {
    if (q.min !== 1 || q.max !== 1 || q.default !== 1) {
      ctx.addIssue({
        code: "custom",
        path: ["breakdown", "quantity"],
        message: "For 'per job' pricing the quantity must be fixed at min=max=default=1",
      });
    }
  } else {
    if (!(q.min < q.max)) {
      ctx.addIssue({ code: "custom", path: ["breakdown", "quantity", "max"], message: "quantity.max must exceed quantity.min" });
    }
    if (q.default < q.min || q.default > q.max) {
      ctx.addIssue({
        code: "custom",
        path: ["breakdown", "quantity", "default"],
        message: "quantity.default must sit between quantity.min and quantity.max",
      });
    }
  }

  if (g.base_cost_max * q.max * g.breakdown.tier_multipliers.premium > MAX_PROJECT_TOTAL_GBP) {
    ctx.addIssue({
      code: "custom",
      path: ["breakdown", "quantity", "max"],
      message: `Largest premium project exceeds the £${MAX_PROJECT_TOTAL_GBP.toLocaleString("en-GB")} domestic sanity cap`,
    });
  }

  const regions = new Set(g.regional_multipliers.map((r) => r.region));
  if (regions.size !== UK_REGIONS.length) {
    ctx.addIssue({
      code: "custom",
      path: ["regional_multipliers"],
      message: "Every UK region must appear exactly once",
    });
  }
  const london = g.regional_multipliers.find((r) => r.region === "London");
  if (london && london.multiplier < 1.05) {
    ctx.addIssue({
      code: "custom",
      path: ["regional_multipliers"],
      message: "London multiplier must be at least 1.05 (London labour is above the UK average)",
    });
  }
});
export type GeneratedGuide = z.infer<typeof GeneratedGuideSchema>;

/** Schema sent to the API as the structured-output format (refinements are checked locally). */
export const GeneratedGuideWireSchema = GeneratedGuideShape;

// ---------------------------------------------------------------------------
// Scout output
// ---------------------------------------------------------------------------

export const ScoutTopicSchema = z.object({
  project_title: trimmed(8, 110).describe("Search-style title, e.g. 'Garage Conversion Cost'"),
  slug: z
    .string()
    .regex(SLUG_PATTERN)
    .min(3)
    .max(80)
    .describe("kebab-case URL slug ending in '-cost', e.g. 'garage-conversion-cost'"),
  category: z.enum(CATEGORIES),
});
export type ScoutTopic = z.infer<typeof ScoutTopicSchema>;

export const ScoutResponseSchema = z.object({
  topics: z.array(ScoutTopicSchema).min(1).max(20),
});

// ---------------------------------------------------------------------------
// Database rows (validated on read so the UI never renders malformed JSONB)
// ---------------------------------------------------------------------------

export const CostGuideRowSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  meta_description: z.string(),
  category: z.enum(CATEGORIES),
  base_cost_min: z.coerce.number(),
  base_cost_max: z.coerce.number(),
  unit_type: z.enum(UNIT_TYPES),
  intro: z.string(),
  breakdown_json: BreakdownSchema,
  regional_multipliers_json: z.array(RegionalMultiplierSchema),
  checklist_json: ChecklistSchema,
  faqs_json: FaqsSchema,
  published_at: z.string(),
  updated_at: z.string(),
});
export type CostGuide = z.infer<typeof CostGuideRowSchema>;

export const GuideSummaryRowSchema = CostGuideRowSchema.pick({
  slug: true,
  title: true,
  meta_description: true,
  category: true,
  base_cost_min: true,
  base_cost_max: true,
  unit_type: true,
  published_at: true,
});
export type GuideSummary = z.infer<typeof GuideSummaryRowSchema>;
