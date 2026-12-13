import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold text-slate-900">Calculator not found</h1>
      <p className="mt-2 text-slate-600">We don&apos;t have a cost guide at this address yet.</p>
      <Link href="/" className="mt-6 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
        Browse all calculators
      </Link>
    </div>
  );
}
