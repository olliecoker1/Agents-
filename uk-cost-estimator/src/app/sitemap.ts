import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/lib/guides";
import { getSiteUrl } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const guides = await getSitemapEntries();
  const newest = guides.reduce<string | undefined>((max, g) => (!max || g.updated_at > max ? g.updated_at : max), undefined);

  return [
    { url: `${base}/`, lastModified: newest ? new Date(newest) : new Date(), changeFrequency: "daily", priority: 1 },
    ...guides.map((g) => ({
      url: `${base}/costs/${g.slug}`,
      lastModified: new Date(g.updated_at),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
