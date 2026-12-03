import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { supabaseAdminEnv } from "@/lib/env";

export type AdminClient = SupabaseClient<Database>;

let cached: AdminClient | null = null;

/**
 * Service-role client. Bypasses RLS — only use in server code that has
 * already validated its input and scoped every query to a business.
 */
export function supabaseAdmin(): AdminClient {
  if (cached) return cached;
  const { url, serviceRoleKey } = supabaseAdminEnv();
  cached = createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cached;
}
