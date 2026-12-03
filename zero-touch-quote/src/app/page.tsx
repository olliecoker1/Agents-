import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6">
      <h1 className="text-4xl font-bold tracking-tight">Zero-Touch Quote</h1>
      <p className="text-lg text-slate-600">
        Every website enquiry gets a friendly qualifying text within seconds, a booking link, and polite
        follow-ups on day 2, 5 and 10, so you can get on with the job.
      </p>
      <div>
        <Link
          href="/dashboard"
          className="inline-flex rounded-lg bg-slate-900 px-5 py-3 font-medium text-white hover:bg-slate-700"
        >
          Go to your dashboard
        </Link>
      </div>
    </main>
  );
}
