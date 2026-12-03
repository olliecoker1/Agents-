import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Sends owners straight to their business, or lists them if they run several. */
export default async function DashboardIndex() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard");

  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id, name")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  if (businesses.length === 1 && businesses[0]) redirect(`/dashboard/${businesses[0].id}`);

  return (
    <main className="mx-auto max-w-xl space-y-4 px-6 py-16">
      <h1 className="text-2xl font-semibold">Your businesses</h1>
      {businesses.length === 0 ? (
        <p className="text-slate-600">
          No business is linked to <strong>{user.email}</strong> yet. Ask your administrator to set your account up
          (see the README&apos;s Supabase setup step).
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl bg-white ring-1 ring-slate-200">
          {businesses.map((b) => (
            <li key={b.id}>
              <Link href={`/dashboard/${b.id}`} className="block px-5 py-4 hover:bg-slate-50">
                {b.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
