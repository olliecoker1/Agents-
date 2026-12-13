import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CostCalculator } from "@/components/CostCalculator";
import { GuideCard } from "@/components/GuideCard";
import { MonetizationSlot } from "@/components/MonetizationSlot";
import { categorySlug } from "@/lib/categories";
import { getGuideBySlug, getRelatedGuides } from "@/lib/guides";
import { estimate, formatGBP, formatRange, UK_AVERAGE } from "@/lib/pricing";
import { getSiteUrl } from "@/lib/site";
import { SLUG_PATTERN } from "@/lib/slug";

// Pages are rendered on first request, then cached (ISR) and refreshed hourly
// or immediately when the builder publishes/revalidates them.
export const revalidate = 3600;
export const dynamicParams = true;

export function generateStaticParams(): { slug: string }[] {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

async function loadGuide(slug: string) {
  if (!SLUG_PATTERN.test(slug)) return null;
  return getGuideBySlug(slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = await loadGuide(slug);
  if (!guide) return { title: "Cost guide not found", robots: { index: false } };

  const path = `/costs/${guide.slug}`;
  return {
    title: guide.title,
    description: guide.meta_description,
    alternates: { canonical: path },
    openGraph: {
      title: guide.title,
      description: guide.meta_description,
      url: path,
      type: "article",
      publishedTime: guide.published_at,
      modifiedTime: guide.updated_at,
    },
    twitter: { card: "summary", title: guide.title, description: guide.meta_description },
  };
}

export default async function CostGuidePage({ params }: Props) {
  const { slug } = await params;
  const guide = await loadGuide(slug);
  if (!guide) notFound();

  const related = await getRelatedGuides(guide);
  const breakdown = guide.breakdown_json;
  const typical = estimate(
    {
      base_cost_min: guide.base_cost_min,
      base_cost_max: guide.base_cost_max,
      breakdown,
      regional_multipliers: guide.regional_multipliers_json,
    },
    { quantity: breakdown.quantity.default, tier: "standard", region: UK_AVERAGE },
  );
  const projectName = guide.title.replace(/\s+cost\b.*$/i, "").trim() || guide.title;
  const isPerJob = guide.unit_type === "per job";
  const updated = new Date(guide.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const site = getSiteUrl();
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Cost calculators", item: `${site}/` },
        { "@type": "ListItem", position: 2, name: guide.category, item: `${site}/#${categorySlug(guide.category)}` },
        { "@type": "ListItem", position: 3, name: guide.title, item: `${site}/costs/${guide.slug}` },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: guide.faqs_json.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: { "@type": "Answer", text: f.answer },
      })),
    },
  ];

  return (
    <article className="mx-auto max-w-6xl px-4 py-8">
      <script
        type="application/ld+json"
        // JSON.stringify output with "<" escaped cannot break out of the script element.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/" className="hover:text-emerald-700">
              Cost calculators
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/#${categorySlug(guide.category)}`} className="hover:text-emerald-700">
              {guide.category}
            </Link>
          </li>
        </ol>
      </nav>

      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{guide.title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">{guide.intro}</p>
        <p className="mt-3 text-xs text-slate-400">Last updated {updated}</p>
      </header>

      <dl className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <dt className="text-xs uppercase tracking-wide text-slate-500">{isPerJob ? "Typical price (ex VAT)" : `Typical rate ${guide.unit_type}`}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
            {formatGBP(guide.base_cost_min)} – {formatGBP(guide.base_cost_max)}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <dt className="text-xs uppercase tracking-wide text-slate-500">
            {isPerJob ? "Typical total inc VAT" : `Typical project (${breakdown.quantity.default} ${guide.unit_type.replace(/^per\s+/, "")})`}
          </dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatRange(typical.total)}</dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <dt className="text-xs uppercase tracking-wide text-slate-500">Time on site</dt>
          <dd className="mt-1 text-lg font-semibold text-slate-900">{breakdown.typical_duration}</dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <dt className="text-xs uppercase tracking-wide text-slate-500">VAT rate</dt>
          <dd className="mt-1 text-lg font-semibold text-slate-900">{breakdown.vat_rate_percent}%</dd>
        </div>
      </dl>

      <div className="mt-8">
        <CostCalculator
          projectTitle={projectName}
          unitType={guide.unit_type}
          baseCostMin={guide.base_cost_min}
          baseCostMax={guide.base_cost_max}
          breakdown={breakdown}
          regionalMultipliers={guide.regional_multipliers_json}
        />
      </div>

      <div className="mt-8">
        <MonetizationSlot projectTitle={projectName} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="factors-heading" className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 id="factors-heading" className="text-lg font-semibold text-slate-900">
            What affects the price
          </h2>
          <ul className="mt-4 space-y-4">
            {guide.checklist_json.price_factors.map((f) => (
              <li key={f.factor} className="flex gap-3">
                <svg aria-hidden viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z"
                    clipRule="evenodd"
                  />
                </svg>
                <div>
                  <p className="font-medium text-slate-900">{f.factor}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{f.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="questions-heading" className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 id="questions-heading" className="text-lg font-semibold text-slate-900">
            Questions to ask a tradesperson
          </h2>
          <ol className="mt-4 space-y-3">
            {guide.checklist_json.questions_to_ask.map((q, i) => (
              <li key={q} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                  {i + 1}
                </span>
                <span className="text-sm leading-relaxed text-slate-700">{q}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="faq-heading" className="mt-10">
        <h2 id="faq-heading" className="text-2xl font-bold text-slate-900">
          Frequently asked questions
        </h2>
        <div className="mt-4 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {guide.faqs_json.map((f) => (
            <details key={f.question} className="group p-5">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-medium text-slate-900">
                {f.question}
                <span aria-hidden className="text-slate-400 transition group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-10">
          <h2 id="related-heading" className="text-2xl font-bold text-slate-900">
            More {guide.category.toLowerCase()} calculators
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((g) => (
              <li key={g.slug}>
                <GuideCard guide={g} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-10 text-xs leading-relaxed text-slate-400">
        Prices are indicative estimates for typical UK domestic projects, based on standard-tier materials at UK-average
        rates and adjusted by the options you choose. They are not quotes and exclude unforeseen work.
      </p>
    </article>
  );
}
