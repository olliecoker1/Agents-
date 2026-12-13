/** Trade categories. Keep in sync with public.is_valid_category() in supabase/migrations/001_init.sql. */
export const CATEGORIES = [
  "Plumbing",
  "Electrical",
  "Roofing",
  "Extensions",
  "Landscaping",
  "Heating",
  "Kitchens",
  "Bathrooms",
  "Flooring",
  "Decorating",
  "Windows & Doors",
  "Structural & Damp",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const UNIT_TYPES = [
  "per sqm",
  "per job",
  "per linear metre",
  "per room",
  "per unit",
  "per day",
] as const;

export type UnitType = (typeof UNIT_TYPES)[number];

/** UK pricing regions shown in every calculator. Multipliers are relative to the UK average (1.00). */
export const UK_REGIONS = [
  "London",
  "South East",
  "East of England",
  "South West",
  "West Midlands",
  "East Midlands",
  "Yorkshire and the Humber",
  "North West",
  "North East",
  "Wales",
  "Scotland",
  "Northern Ireland",
] as const;

export type UkRegion = (typeof UK_REGIONS)[number];

export function categorySlug(category: Category): string {
  return category
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
