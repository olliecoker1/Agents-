import "server-only";
import { cache } from "react";
import { CostGuideRowSchema, GuideSummaryRowSchema, type CostGuide, type GuideSummary } from "./schemas";
import { getSupabaseAdmin } from "./supabase";

const SUMMARY_COLUMNS = "slug, title, meta_description, category, base_cost_min, base_cost_max, unit_type, published_at";
const FULL_COLUMNS =
  "id, slug, title, meta_description, category, base_cost_min, base_cost_max, unit_type, intro, breakdown_json, regional_multipliers_json, checklist_json, faqs_json, published_at, updated_at";

/** Validates rows one by one: a single malformed row is skipped (and reported) instead of breaking a page. */
function parseRows<T>(rows: unknown[], parse: (row: unknown) => { success: true; data: T } | { success: false; error: unknown }): T[] {
  const out: T[] = [];
  for (const row of rows) {
    const result = parse(row);
    if (result.success) out.push(result.data);
    else console.error("[guides] skipping malformed row", (row as { slug?: string }).slug, result.error);
  }
  return out;
}

export const getAllGuideSummaries = cache(async (): Promise<GuideSummary[]> => {
  const { data, error } = await getSupabaseAdmin()
    .from("cost_guides")
    .select(SUMMARY_COLUMNS)
    .order("title", { ascending: true });
  if (error) throw new Error(`Failed to load guides: ${error.message}`);
  return parseRows(data ?? [], (row) => GuideSummaryRowSchema.safeParse(row));
});

export const getGuideBySlug = cache(async (slug: string): Promise<CostGuide | null> => {
  const { data, error } = await getSupabaseAdmin()
    .from("cost_guides")
    .select(FULL_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`Failed to load guide '${slug}': ${error.message}`);
  if (!data) return null;
  const parsed = CostGuideRowSchema.safeParse(data);
  if (!parsed.success) {
    console.error(`[guides] guide '${slug}' failed validation`, parsed.error);
    return null;
  }
  return parsed.data;
});

export async function getRelatedGuides(guide: CostGuide, limit = 4): Promise<GuideSummary[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("cost_guides")
    .select(SUMMARY_COLUMNS)
    .eq("category", guide.category)
    .neq("slug", guide.slug)
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load related guides: ${error.message}`);
  return parseRows(data ?? [], (row) => GuideSummaryRowSchema.safeParse(row));
}

export async function getSitemapEntries(): Promise<{ slug: string; updated_at: string }[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("cost_guides")
    .select("slug, updated_at")
    .order("published_at", { ascending: false });
  if (error) throw new Error(`Failed to load sitemap entries: ${error.message}`);
  return (data ?? []) as { slug: string; updated_at: string }[];
}

/** High-intent calculators featured on the homepage when they exist; topped up with the newest guides. */
const POPULAR_SLUGS = [
  "boiler-replacement-cost",
  "bathroom-refit-cost",
  "kitchen-fitting-cost",
  "loft-conversion-cost",
  "single-storey-extension-cost",
  "roof-replacement-cost",
];

export function pickPopular(guides: GuideSummary[], count = 6): GuideSummary[] {
  const bySlug = new Map(guides.map((g) => [g.slug, g]));
  const popular = POPULAR_SLUGS.map((s) => bySlug.get(s)).filter((g): g is GuideSummary => Boolean(g));
  const newest = [...guides]
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .filter((g) => !popular.includes(g));
  return [...popular, ...newest].slice(0, count);
}
