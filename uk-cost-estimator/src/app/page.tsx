import { GuideCard } from "@/components/GuideCard";
import { GuideDirectory } from "@/components/GuideDirectory";
import { getAllGuideSummaries, pickPopular } from "@/lib/guides";

// Re-generated at most every 10 minutes; the builder cron also revalidates on publish.
export const revalidate = 600;

export default async function HomePage() {
  const guides = await getAllGuideSummaries();
  const popular = pickPopular(guides);

  return (
    <>
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            How much will your home project really cost?
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-slate-600">
            Free UK cost calculators with itemised breakdowns of materials, labour, waste disposal and VAT, adjusted
            for your region and the quality of finish you want.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-14 px-4 py-10">
        {guides.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
            The first calculators are being prepared. Please check back soon.
          </p>
        ) : (
          <>
            <section aria-labelledby="popular-heading">
              <h2 id="popular-heading" className="text-2xl font-bold text-slate-900">
                Popular calculators
              </h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {popular.map((g) => (
                  <li key={g.slug}>
                    <GuideCard guide={g} />
                  </li>
                ))}
              </ul>
            </section>
            <GuideDirectory guides={guides} />
          </>
        )}
      </div>
    </>
  );
}
