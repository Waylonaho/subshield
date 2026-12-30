import { createClient } from "@supabase/supabase-js";

/**
 * Normalize the Supabase project URL.
 * The dashboard URL is often copied as `https://<ref>.supabase.co/rest/v1/`,
 * but supabase-js expects the bare project origin `https://<ref>.supabase.co`.
 * Passing the `/rest/v1/` form makes auth/REST calls fail server-side.
 */
export function normalizeSupabaseUrl(raw?: string | null): string {
  if (!raw) return "";
  return raw.trim().replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
