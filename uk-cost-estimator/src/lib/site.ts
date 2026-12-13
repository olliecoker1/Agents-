/** Canonical site origin, used for metadata, sitemap and robots. No trailing slash. */
export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const SITE_NAME = "UK Trade & Project Cost Estimator";
export const SITE_TAGLINE = "Free, itemised UK home improvement cost calculators";
