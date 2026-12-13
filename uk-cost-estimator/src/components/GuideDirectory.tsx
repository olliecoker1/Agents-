"use client";

import { useMemo, useState } from "react";
import { GuideCard } from "@/components/GuideCard";
import { CATEGORIES, categorySlug, type Category } from "@/lib/categories";
import type { GuideSummary } from "@/lib/schemas";

export function GuideDirectory({ guides }: { guides: GuideSummary[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "All">("All");

  const available = useMemo(() => CATEGORIES.filter((c) => guides.some((g) => g.category === c)), [guides]);

  const grouped = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = guides.filter((g) => {
      if (category !== "All" && g.category !== category) return false;
      const haystack = `${g.title} ${g.category} ${g.meta_description}`.toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
    return available
      .map((c) => ({ category: c, guides: matches.filter((g) => g.category === c) }))
      .filter((group) => group.guides.length > 0);
  }, [guides, query, category, available]);

  const total = grouped.reduce((n, g) => n + g.guides.length, 0);

  return (
    <section aria-labelledby="directory-heading">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h2 id="directory-heading" className="text-2xl font-bold text-slate-900">
          All cost calculators
        </h2>
        <label className="relative block sm:w-80">
          <span className="sr-only">Search calculators</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search, e.g. boiler, roof, patio"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter by trade">
        {(["All", ...available] as const).map((c) => {
          const active = c === category;
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(c)}
              className={`rounded-full border px-3 py-1 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                active ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      <p className="mt-4 text-sm text-slate-500" aria-live="polite">
        {total} {total === 1 ? "calculator" : "calculators"}
      </p>

      {grouped.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500">
          No calculators match your search yet.
        </p>
      ) : (
        <div className="mt-4 space-y-10">
          {grouped.map((group) => (
            <div key={group.category} id={categorySlug(group.category)}>
              <h3 className="mb-3 text-lg font-semibold text-slate-800">{group.category}</h3>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.guides.map((g) => (
                  <li key={g.slug}>
                    <GuideCard guide={g} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
