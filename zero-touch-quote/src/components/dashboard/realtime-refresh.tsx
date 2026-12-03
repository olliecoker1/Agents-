"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

/**
 * Subscribes to lead / message / follow-up changes and re-renders the server
 * component with fresh data. RLS on the realtime channel means a user only
 * receives events for their own tenant.
 */
export function RealtimeRefresh({ businessId }: { businessId: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const supabase = supabaseBrowser();
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      // Debounce bursts (a new lead writes a lead, a message and 3 follow-ups).
      timer.current = setTimeout(() => router.refresh(), 400);
    };

    const channel = supabase
      .channel(`dashboard:${businessId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "leads", filter: `business_id=eq.${businessId}` }, refresh)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "follow_ups" }, refresh)
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));

    return () => {
      if (timer.current) clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [businessId, router]);

  return (
    <span className="inline-flex items-center gap-2 text-sm text-slate-500" aria-live="polite">
      <span
        aria-hidden
        className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-500" : "bg-slate-300"}`}
      />
      {connected ? "Live" : "Connecting…"}
    </span>
  );
}
